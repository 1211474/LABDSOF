package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.SupportRequestRequest;
import pt.isep.careplatform.dto.SupportRequestResponse;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.EmergencyContact;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class SupportRequestService {

    private final CaregiverRepository caregiverRepository;
    private final EmergencyContactRepository emergencyContactRepository;
    private final SupportRequestRepository supportRequestRepository;
    private final NotificationOutboxRepository outboxRepository;
    private final Clock clock;

    public SupportRequestService(
            CaregiverRepository caregiverRepository,
            EmergencyContactRepository emergencyContactRepository,
            SupportRequestRepository supportRequestRepository,
            NotificationOutboxRepository outboxRepository,
            Clock clock
    ) {
        this.caregiverRepository = caregiverRepository;
        this.emergencyContactRepository = emergencyContactRepository;
        this.supportRequestRepository = supportRequestRepository;
        this.outboxRepository = outboxRepository;
        this.clock = clock;
    }

    @Transactional
    public SupportRequestResponse create(String email, SupportRequestRequest request) {
        Caregiver caregiver = caregiverRepository.findByUser_EmailIgnoreCase(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Perfil de cuidador não encontrado"));

        EmergencyContact contact = emergencyContactRepository
                .findByIdAndCaregiver_Id(request.recipientContactId(), caregiver.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Contacto de apoio não encontrado"));

        Instant now = clock.instant();
        SupportRequest savedRequest = supportRequestRepository.save(new SupportRequest(
                caregiver,
                contact,
                request.taskCategory(),
                request.coarseLocation().trim(),
                request.neededAt(),
                now
        ));

        NotificationOutbox outbox = outboxRepository.save(new NotificationOutbox(
                savedRequest,
                UUID.randomUUID(),
                contact.getPhoneNumber(),
                buildMessage(request),
                now
        ));

        return SupportRequestResponse.from(savedRequest, outbox);
    }

    @Transactional(readOnly = true)
    public SupportRequestResponse get(String email, UUID id) {
        SupportRequest request = supportRequestRepository
                .findByIdAndCaregiver_User_EmailIgnoreCase(id, email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pedido de apoio não encontrado"));

        return toResponse(request);
    }

    @Transactional(readOnly = true)
    public List<SupportRequestResponse> listForCaregiver(String email) {
        Caregiver caregiver = caregiverRepository.findByUser_EmailIgnoreCase(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Perfil de cuidador não encontrado"));

        return supportRequestRepository.findByCaregiver_IdOrderByCreatedAtDesc(caregiver.getId())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    private SupportRequestResponse toResponse(SupportRequest request) {
        NotificationOutbox outbox = outboxRepository.findBySupportRequest_Id(request.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notificação do pedido não encontrada"));
        return SupportRequestResponse.from(request, outbox);
    }

    private String buildMessage(SupportRequestRequest request) {
        return "Pedido de apoio: %s em %s, para %s. Confirme a disponibilidade na plataforma."
                .formatted(
                        request.taskCategory(),
                        request.coarseLocation().trim(),
                        request.neededAt()
                );
    }
}
