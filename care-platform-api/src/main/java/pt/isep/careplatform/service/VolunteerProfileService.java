package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.VolunteerProfileRequest;
import pt.isep.careplatform.dto.VolunteerProfileResponse;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.entity.VolunteerProfile;
import pt.isep.careplatform.entity.VolunteerSupportType;
import pt.isep.careplatform.repository.UserRepository;
import pt.isep.careplatform.repository.VolunteerProfileRepository;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class VolunteerProfileService {

    private final VolunteerProfileRepository volunteerProfileRepository;
    private final UserRepository userRepository;

    public VolunteerProfileService(
            VolunteerProfileRepository volunteerProfileRepository,
            UserRepository userRepository
    ) {
        this.volunteerProfileRepository = volunteerProfileRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public VolunteerProfileResponse create(String email, VolunteerProfileRequest request) {
        User user = volunteerUser(email);
        if (volunteerProfileRepository.findByUser_EmailIgnoreCase(email).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "O perfil de voluntário já existe");
        }
        District district = VolunteerProfileFields.parseDistrict(request.district());
        Set<VolunteerSupportType> supportTypes = VolunteerProfileFields.parseSupportTypes(request.supportTypes());
        VolunteerProfile profile = new VolunteerProfile(
                user,
                district,
                supportTypes,
                request.notificationsEnabled(),
                Instant.now()
        );
        profile.updateContactDetails(request.displayName(), request.phoneNumber());
        return VolunteerProfileResponse.from(volunteerProfileRepository.save(profile));
    }

    @Transactional(readOnly = true)
    public VolunteerProfileResponse getMine(String email) {
        return volunteerProfileRepository.findByUser_EmailIgnoreCase(email)
                .map(VolunteerProfileResponse::from)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Perfil de voluntário não encontrado"));
    }

    @Transactional(readOnly = true)
    public VolunteerProfileResponse getById(String email, UUID volunteerId) {
        return VolunteerProfileResponse.from(ownedProfile(email, volunteerId));
    }

    @Transactional
    public VolunteerProfileResponse update(String email, UUID volunteerId, VolunteerProfileRequest request) {
        VolunteerProfile profile = ownedProfile(email, volunteerId);
        District district = VolunteerProfileFields.parseDistrict(request.district());
        Set<VolunteerSupportType> supportTypes = VolunteerProfileFields.parseSupportTypes(request.supportTypes());
        profile.update(district, supportTypes, request.notificationsEnabled(), Instant.now());
        profile.updateContactDetails(request.displayName(), request.phoneNumber());
        return VolunteerProfileResponse.from(profile);
    }

    @Transactional(readOnly = true)
    public List<VolunteerProfile> findEligibleForRequests(District district, VolunteerSupportType supportType) {
        return volunteerProfileRepository.findEligibleForRequests(district, supportType);
    }

    private VolunteerProfile ownedProfile(String email, UUID volunteerId) {
        VolunteerProfile profile = volunteerProfileRepository.findById(volunteerId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Perfil de voluntário não encontrado"));
        if (!profile.getUser().getEmail().equalsIgnoreCase(email)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Não pode aceder a este perfil");
        }
        return profile;
    }

    private User volunteerUser(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (user.getRole() != UserRole.VOLUNTEER) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Apenas voluntários podem criar este perfil");
        }
        return user;
    }
}
