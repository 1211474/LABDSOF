package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.CareRecipientRequest;
import pt.isep.careplatform.dto.CareRecipientResponse;
import pt.isep.careplatform.dto.CaregiverProfileRequest;
import pt.isep.careplatform.dto.CaregiverProfileResponse;
import pt.isep.careplatform.dto.EmergencyContactRequest;
import pt.isep.careplatform.dto.EmergencyContactResponse;
import pt.isep.careplatform.entity.CareRecipient;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.EmergencyContact;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.CareRecipientRepository;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.time.Clock;
import java.util.List;
import java.util.UUID;

@Service
public class CareProfileService {

    private final CaregiverRepository caregiverRepository;
    private final CareRecipientRepository recipientRepository;
    private final EmergencyContactRepository emergencyContactRepository;
    private final UserRepository userRepository;
    private final CareProfileAccessService accessService;
    private final NotificationOutboxRepository outboxRepository;
    private final Clock clock;

    public CareProfileService(
            CaregiverRepository caregiverRepository,
            CareRecipientRepository recipientRepository,
            EmergencyContactRepository emergencyContactRepository,
            UserRepository userRepository,
            CareProfileAccessService accessService,
            NotificationOutboxRepository outboxRepository,
            Clock clock
    ) {
        this.caregiverRepository = caregiverRepository;
        this.recipientRepository = recipientRepository;
        this.emergencyContactRepository = emergencyContactRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
        this.outboxRepository = outboxRepository;
        this.clock = clock;
    }

    @Transactional
    public CaregiverProfileResponse create(String email, CaregiverProfileRequest request) {
        User user = caregiverUser(email);
        if (caregiverRepository.findByUser_EmailIgnoreCase(email).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "O perfil do cuidador já existe");
        }

        Caregiver caregiver = caregiverRepository.save(new Caregiver(
                user,
                request.displayName().trim(),
                request.phoneNumber().trim(),
                request.coarseLocation().trim()
        ));
        return profileResponse(caregiver);
    }

    @Transactional
    public CaregiverProfileResponse update(String email, UUID caregiverId, CaregiverProfileRequest request) {
        Caregiver caregiver = accessService.accessibleCaregiver(email, caregiverId);
        caregiver.update(
                request.displayName().trim(),
                request.phoneNumber().trim(),
                request.coarseLocation().trim()
        );
        return profileResponse(caregiver);
    }

    @Transactional(readOnly = true)
    public CaregiverProfileResponse get(String email) {
        return caregiverRepository.findByUser_EmailIgnoreCase(email)
                .map(this::profileResponse)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Perfil do cuidador não encontrado"));
    }

    /** For the caregiver or a family member with access (US26). */
    @Transactional(readOnly = true)
    public CaregiverProfileResponse get(String email, UUID caregiverId) {
        return profileResponse(accessService.accessibleCaregiver(email, caregiverId));
    }

    @Transactional
    public CareRecipientResponse addRecipient(String email, UUID caregiverId, CareRecipientRequest request) {
        Caregiver caregiver = accessService.accessibleCaregiver(email, caregiverId);
        CareRecipient recipient = recipientRepository.save(
                new CareRecipient(caregiver, request.displayName().trim(), AccessibilityTags.parse(request.coarseAccessibilityTags()))
        );
        return CareRecipientResponse.from(recipient);
    }

    @Transactional
    public CareRecipientResponse updateRecipient(
            String email,
            UUID caregiverId,
            UUID recipientId,
            CareRecipientRequest request
    ) {
        Caregiver caregiver = accessService.accessibleCaregiver(email, caregiverId);
        CareRecipient recipient = ownedRecipient(caregiver, recipientId);
        recipient.update(request.displayName().trim(), AccessibilityTags.parse(request.coarseAccessibilityTags()));
        return CareRecipientResponse.from(recipient);
    }

    @Transactional
    public void removeRecipient(String email, UUID caregiverId, UUID recipientId) {
        Caregiver caregiver = accessService.accessibleCaregiver(email, caregiverId);
        recipientRepository.delete(ownedRecipient(caregiver, recipientId));
    }

    @Transactional
    public EmergencyContactResponse addEmergencyContact(String email, UUID caregiverId, EmergencyContactRequest request) {
        Caregiver caregiver = accessService.accessibleCaregiver(email, caregiverId);
        EmergencyContact contact = emergencyContactRepository.save(new EmergencyContact(
                caregiver,
                request.displayName().trim(),
                request.phoneNumber().trim(),
                trimOrNull(request.relationship()),
                trimOrNull(request.email())
        ));
        return EmergencyContactResponse.from(contact);
    }

    @Transactional
    public EmergencyContactResponse updateEmergencyContact(
            String email,
            UUID caregiverId,
            UUID contactId,
            EmergencyContactRequest request
    ) {
        Caregiver caregiver = accessService.accessibleCaregiver(email, caregiverId);
        EmergencyContact contact = ownedEmergencyContact(caregiver, contactId);
        contact.update(request.displayName().trim(), request.phoneNumber().trim(), trimOrNull(request.relationship()),
                trimOrNull(request.email()));
        return EmergencyContactResponse.from(contact);
    }

    @Transactional
    public void removeEmergencyContact(String email, UUID caregiverId, UUID contactId) {
        Caregiver caregiver = accessService.accessibleCaregiver(email, caregiverId);
        EmergencyContact contact = ownedEmergencyContact(caregiver, contactId);
        for (NotificationOutbox notification : outboxRepository.findByContactForUpdate(contact.getId())) {
            // The caregiver must see that nobody was told about a request whose contact is gone.
            if (notification.removeRecipient(clock.instant())) {
                notification.getSupportRequest().markNotificationFailed();
            }
        }
        emergencyContactRepository.delete(contact);
    }

    private User caregiverUser(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (user.getRole() != UserRole.CAREGIVER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Apenas cuidadores podem criar este perfil");
        }
        return user;
    }

    private CareRecipient ownedRecipient(Caregiver caregiver, UUID recipientId) {
        CareRecipient recipient = recipientRepository.findById(recipientId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pessoa acompanhada não encontrada"));
        if (!recipient.getCaregiver().getId().equals(caregiver.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Não pode aceder a esta pessoa acompanhada");
        }
        return recipient;
    }

    private EmergencyContact ownedEmergencyContact(Caregiver caregiver, UUID contactId) {
        EmergencyContact contact = emergencyContactRepository.findById(contactId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Contacto de emergência não encontrado"));
        if (!contact.getCaregiver().getId().equals(caregiver.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Não pode aceder a este contacto de emergência");
        }
        return contact;
    }

    private String trimOrNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private CaregiverProfileResponse profileResponse(Caregiver caregiver) {
        List<CareRecipientResponse> recipients = recipientRepository
                .findByCaregiver_IdOrderById(caregiver.getId()).stream()
                .map(CareRecipientResponse::from)
                .toList();
        List<EmergencyContactResponse> emergencyContacts = emergencyContactRepository
                .findByCaregiver_IdOrderById(caregiver.getId()).stream()
                .map(EmergencyContactResponse::from)
                .toList();
        return CaregiverProfileResponse.from(caregiver, recipients, emergencyContacts);
    }
}
