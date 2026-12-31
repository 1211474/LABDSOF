package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.SupportRequestRequest;
import pt.isep.careplatform.dto.SupportRequestResponse;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.EmergencyContact;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;

import java.nio.charset.StandardCharsets;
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

    /**
     * Cancels an OPEN (unaccepted) or ACCEPTED request owned by the caregiver (US50). Also enqueues
     * a cancellation notification in the same transaction and suppresses any initial notification
     * still waiting to be sent. Repeating a cancellation is idempotent.
     */
    @Transactional
    public SupportRequestResponse cancel(String email, UUID id) {
        SupportRequest request = supportRequestRepository.findWithLockById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pedido de apoio não encontrado"));
        if (!request.getCaregiver().getUser().getEmail().equalsIgnoreCase(email)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Pedido de apoio não encontrado");
        }

        if (request.getStatus() != SupportRequestStatus.CANCELLED) {
            if (!request.isCancellable()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Este pedido já não pode ser cancelado.");
            }

            boolean hadAssignedVolunteer = request.getStatus() == SupportRequestStatus.ACCEPTED;
            request.cancel();
            suppressPendingRequestNotifications(id);
            enqueueCancellationNotification(request, hadAssignedVolunteer, clock.instant());
        }

        return toResponse(request);
    }

    private void suppressPendingRequestNotifications(UUID requestId) {
        for (NotificationOutbox outbox : outboxRepository.findBySupportRequest_IdAndKindAndStatus(
                requestId, NotificationKind.REQUEST_CREATED, OutboxStatus.PENDING)) {
            outbox.markCancelled();
        }
    }

    private void enqueueCancellationNotification(SupportRequest request, boolean hadAssignedVolunteer, Instant now) {
        if (outboxRepository.existsBySupportRequest_IdAndKind(request.getId(), NotificationKind.REQUEST_CANCELLED)) {
            return;
        }

        UUID deliveryKey = UUID.nameUUIDFromBytes(
                ("support-request-cancelled:" + request.getId()).getBytes(StandardCharsets.UTF_8));
        String message = hadAssignedVolunteer
                ? "Pedido de apoio cancelado: %s em %s, para %s. O pedido que aceitou foi cancelado; não é necessário comparecer."
                        .formatted(request.getTaskCategory(), request.getCoarseLocation(), request.getNeededAt())
                : "Pedido de apoio cancelado: %s em %s, para %s. O pedido já não é necessário."
                        .formatted(request.getTaskCategory(), request.getCoarseLocation(), request.getNeededAt());

        outboxRepository.save(new NotificationOutbox(
                request,
                deliveryKey,
                request.getRecipientContact().getPhoneNumber(),
                message,
                now,
                NotificationKind.REQUEST_CANCELLED
        ));
    }

    private SupportRequestResponse toResponse(SupportRequest request) {
        NotificationOutbox outbox = outboxRepository.findBySupportRequest_IdAndKind(
                        request.getId(), NotificationKind.REQUEST_CREATED)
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
