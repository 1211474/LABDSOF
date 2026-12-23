package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.AccessGrantResponse;
import pt.isep.careplatform.dto.SharedCareProfileResponse;
import pt.isep.careplatform.entity.CareProfileAccessGrant;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.repository.CareProfileAccessGrantRepository;
import pt.isep.careplatform.repository.CaregiverRepository;

import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

/**
 * Decides who may open a care profile (US26): its caregiver and the family members they chose.
 * Grants are read on every request, so a revoked one stops working immediately.
 */
@Service
public class CareProfileAccessService {

    private final CaregiverRepository caregiverRepository;
    private final CareProfileAccessGrantRepository grantRepository;
    private final Clock clock;

    public CareProfileAccessService(
            CaregiverRepository caregiverRepository,
            CareProfileAccessGrantRepository grantRepository,
            Clock clock
    ) {
        this.caregiverRepository = caregiverRepository;
        this.grantRepository = grantRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<AccessGrantResponse> getGrants(String email, UUID caregiverId) {
        Caregiver caregiver = ownedCaregiver(email, caregiverId);
        return grantRepository.findByCaregiver_IdOrderByCreatedAtAscIdAsc(caregiver.getId()).stream()
                .map(AccessGrantResponse::from)
                .toList();
    }

    @Transactional
    public AccessGrantResponse grant(String email, UUID caregiverId, String familyMemberEmail) {
        Caregiver caregiver = requireOwner(caregiverRepository.findWithLockById(caregiverId), email);
        String granteeEmail = normalise(familyMemberEmail);
        if (granteeEmail.equals(normalise(email))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Indique o email de outra pessoa");
        }
        if (grantRepository.existsByCaregiver_IdAndEmail(caregiver.getId(), granteeEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Esta pessoa já tem acesso ao seu perfil");
        }
        return AccessGrantResponse.from(grantRepository.save(new CareProfileAccessGrant(
                caregiver, granteeEmail, clock.instant().truncatedTo(ChronoUnit.MICROS))));
    }

    @Transactional
    public void revoke(String email, UUID caregiverId, UUID grantId) {
        Caregiver caregiver = ownedCaregiver(email, caregiverId);
        grantRepository.delete(grantRepository.findByIdAndCaregiver_Id(grantId, caregiver.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Acesso não encontrado")));
    }

    @Transactional(readOnly = true)
    public List<SharedCareProfileResponse> getSharedWith(String email) {
        return grantRepository.findByEmailOrderByCaregiver_DisplayNameAscIdAsc(normalise(email)).stream()
                .map(CareProfileAccessGrant::getCaregiver)
                .map(SharedCareProfileResponse::from)
                .toList();
    }

    /** The profile, if the user is its caregiver or a family member with access. */
    Caregiver accessibleCaregiver(String email, UUID caregiverId) {
        Caregiver caregiver = existing(caregiverRepository.findById(caregiverId));
        if (!isOwner(caregiver, email)
                && !grantRepository.existsByCaregiver_IdAndEmail(caregiver.getId(), normalise(email))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Não pode aceder a este perfil");
        }
        return caregiver;
    }

    private Caregiver ownedCaregiver(String email, UUID caregiverId) {
        return requireOwner(caregiverRepository.findById(caregiverId), email);
    }

    private static Caregiver requireOwner(Optional<Caregiver> found, String email) {
        Caregiver caregiver = existing(found);
        if (!isOwner(caregiver, email)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Só o cuidador pode gerir os acessos ao seu perfil");
        }
        return caregiver;
    }

    private static Caregiver existing(Optional<Caregiver> found) {
        return found.orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Perfil do cuidador não encontrado"));
    }

    private static boolean isOwner(Caregiver caregiver, String email) {
        return caregiver.getUser().getEmail().equalsIgnoreCase(email);
    }

    private static String normalise(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
