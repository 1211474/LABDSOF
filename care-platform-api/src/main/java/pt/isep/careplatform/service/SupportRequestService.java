package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.ContactDetailsResponse;
import pt.isep.careplatform.dto.SupportRequestRequest;
import pt.isep.careplatform.dto.SupportRequestResponse;
import pt.isep.careplatform.dto.SupportRequestBatchRequest;
import pt.isep.careplatform.dto.SupportRequestBatchResponse;
import pt.isep.careplatform.dto.VolunteerSupportRequestRequest;
import pt.isep.careplatform.entity.Caregiver;
import pt.isep.careplatform.entity.EmergencyContact;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestAudience;
import pt.isep.careplatform.entity.SupportRequestBatch;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.SupportTaskCategory;
import pt.isep.careplatform.entity.VolunteerProfile;
import pt.isep.careplatform.repository.CaregiverRepository;
import pt.isep.careplatform.repository.EmergencyContactRepository;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.VolunteerProfileRepository;
import pt.isep.careplatform.repository.SupportRequestBatchRepository;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.HashSet;
import java.util.ArrayList;
import java.util.Optional;
import java.util.UUID;

@Service
public class SupportRequestService {

    private static final int MAX_OPEN_VOLUNTEER_REQUESTS = 3;
    private static final int MAX_NOTE_LENGTH = 200;

    private final CaregiverRepository caregiverRepository;
    private final EmergencyContactRepository emergencyContactRepository;
    private final SupportRequestRepository supportRequestRepository;
    private final SupportRequestBatchRepository supportRequestBatchRepository;
    private final NotificationOutboxRepository outboxRepository;
    private final VolunteerProfileRepository volunteerProfileRepository;
    private final Clock clock;

    public SupportRequestService(
            CaregiverRepository caregiverRepository,
            EmergencyContactRepository emergencyContactRepository,
            SupportRequestRepository supportRequestRepository,
            SupportRequestBatchRepository supportRequestBatchRepository,
            NotificationOutboxRepository outboxRepository,
            VolunteerProfileRepository volunteerProfileRepository,
            Clock clock
    ) {
        this.caregiverRepository = caregiverRepository;
        this.emergencyContactRepository = emergencyContactRepository;
        this.supportRequestRepository = supportRequestRepository;
        this.supportRequestBatchRepository = supportRequestBatchRepository;
        this.outboxRepository = outboxRepository;
        this.volunteerProfileRepository = volunteerProfileRepository;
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
                buildMessage(request.taskCategory(), request.coarseLocation(), request.neededAt()),
                now
        ));

        return SupportRequestResponse.from(savedRequest, outbox);
    }

    @Transactional
    public SupportRequestBatchResponse createBatch(String email, SupportRequestBatchRequest request) {
        Caregiver caregiver = caregiverRepository.findByUser_EmailIgnoreCase(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Perfil de cuidador não encontrado"));
        if (new HashSet<>(request.recipientContactIds()).size() != request.recipientContactIds().size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecione cada contacto apenas uma vez.");
        }

        List<EmergencyContact> contacts = request.recipientContactIds().stream()
                .map(contactId -> emergencyContactRepository
                        .findByIdAndCaregiver_Id(contactId, caregiver.getId())
                        .orElseThrow(() -> new ResponseStatusException(
                                HttpStatus.NOT_FOUND, "Contacto de apoio não encontrado")))
                .toList();

        Instant now = clock.instant();
        SupportRequestBatch batch = supportRequestBatchRepository.save(new SupportRequestBatch(caregiver, now));
        String coarseLocation = request.coarseLocation().trim();
        List<SupportRequestResponse> responses = new ArrayList<>(contacts.size());
        for (EmergencyContact contact : contacts) {
            SupportRequest savedRequest = supportRequestRepository.save(new SupportRequest(
                    caregiver,
                    contact,
                    request.taskCategory(),
                    coarseLocation,
                    request.neededAt(),
                    now,
                    batch
            ));
            NotificationOutbox outbox = outboxRepository.save(new NotificationOutbox(
                    savedRequest,
                    UUID.randomUUID(),
                    contact.getPhoneNumber(),
                    buildMessage(request.taskCategory(), coarseLocation, request.neededAt()),
                    now
            ));
            responses.add(SupportRequestResponse.from(savedRequest, outbox));
        }
        return new SupportRequestBatchResponse(responses);
    }

    /** Opens a volunteer request and queues one notification per eligible volunteer (US47). */
    @Transactional
    public SupportRequestResponse createForVolunteers(String email, VolunteerSupportRequestRequest request) {
        UUID caregiverId = caregiverRepository.findByUser_EmailIgnoreCase(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Perfil de cuidador não encontrado"))
                .getId();

        Instant now = clock.instant();
        if (!request.neededAt().isAfter(now)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data e hora têm de ser no futuro.");
        }
        String note = normalizeNote(request.note());

        // The lock is held until commit, so simultaneous creations are counted one after the other.
        Caregiver caregiver = caregiverRepository.findWithLockById(caregiverId).orElseThrow();
        long open = supportRequestRepository.countByCaregiver_IdAndAudienceAndStatusAndNeededAtAfter(
                caregiverId, SupportRequestAudience.VOLUNTEERS, SupportRequestStatus.OPEN, now);
        if (open >= MAX_OPEN_VOLUNTEER_REQUESTS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Já tem 3 pedidos a voluntários em aberto. Cancele um ou aguarde que expire.");
        }

        SupportRequest saved = supportRequestRepository.save(SupportRequest.forVolunteers(
                caregiver,
                SupportTaskCategory.valueOf(request.supportType().name()),
                request.district(),
                request.neededAt(),
                note,
                now
        ));
        List<VolunteerProfile> eligibleVolunteers = volunteerProfileRepository.findEligibleForRequests(
                request.district(), request.supportType());
        for (VolunteerProfile volunteer : eligibleVolunteers) {
            UUID deliveryKey = UUID.nameUUIDFromBytes(
                    ("volunteer-request:" + saved.getId() + ":" + volunteer.getId())
                            .getBytes(StandardCharsets.UTF_8));
            outboxRepository.save(new NotificationOutbox(
                    saved,
                    deliveryKey,
                    volunteer.getUser().getEmail(),
                    buildVolunteerMessage(saved),
                    now,
                    NotificationKind.VOLUNTEER_REQUEST
            ));
        }
        return SupportRequestResponse.from(saved, null, null, eligibleVolunteers.size());
    }

    private String normalizeNote(String note) {
        if (note == null || note.isBlank()) {
            return null;
        }
        String trimmed = note.strip();
        if (trimmed.length() > MAX_NOTE_LENGTH) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "A nota não pode ter mais de 200 caracteres.");
        }
        return trimmed;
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
     * a cancellation notification to its contact, or to the volunteer who accepted it (US49), in the
     * same transaction and suppresses any initial notification still waiting to be sent. Repeating a cancellation is idempotent.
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
        for (NotificationKind kind : List.of(
                NotificationKind.REQUEST_CREATED, NotificationKind.VOLUNTEER_REQUEST)) {
            for (NotificationOutbox outbox : outboxRepository.findBySupportRequest_IdAndKindAndStatus(
                    requestId, kind, OutboxStatus.PENDING)) {
                outbox.markCancelled();
            }
        }
    }

    private void enqueueCancellationNotification(SupportRequest request, boolean hadAssignedVolunteer, Instant now) {
        String destination = cancellationDestination(request, hadAssignedVolunteer);
        // Nobody to tell: a volunteer request no one accepted (US46), or one whose contact was removed.
        if (destination == null
                || outboxRepository.existsBySupportRequest_IdAndKind(request.getId(), NotificationKind.REQUEST_CANCELLED)) {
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
                destination,
                message,
                now,
                NotificationKind.REQUEST_CANCELLED
        ));
    }

    private String cancellationDestination(SupportRequest request, boolean wasAccepted) {
        if (request.getAudience() == SupportRequestAudience.VOLUNTEERS) {
            return wasAccepted
                    ? acceptingVolunteer(request).map(VolunteerProfile::getPhoneNumber).orElse(null)
                    : null;
        }
        return request.getRecipientContact() == null ? null : request.getRecipientContact().getPhoneNumber();
    }

    private Optional<VolunteerProfile> acceptingVolunteer(SupportRequest request) {
        return volunteerProfileRepository.findByUser_Id(request.getRespondedBy().getId());
    }

    private ContactDetailsResponse volunteerContact(SupportRequest request) {
        if (request.getAudience() != SupportRequestAudience.VOLUNTEERS
                || request.getStatus() != SupportRequestStatus.ACCEPTED) {
            return null;
        }
        return acceptingVolunteer(request)
                .map(profile -> new ContactDetailsResponse(profile.getDisplayName(), profile.getPhoneNumber()))
                .orElse(null);
    }

    private SupportRequestResponse toResponse(SupportRequest request) {
        NotificationOutbox outbox = outboxRepository.findBySupportRequest_IdAndKind(
                        request.getId(), NotificationKind.REQUEST_CREATED)
                .orElse(null);
        return SupportRequestResponse.from(request, outbox, volunteerContact(request));
    }

    private String buildMessage(
            SupportTaskCategory taskCategory,
            String coarseLocation,
            Instant neededAt
    ) {
        return "Pedido de apoio: %s em %s, para %s. Confirme a disponibilidade na plataforma."
                .formatted(
                        taskCategory,
                        coarseLocation.trim(),
                        neededAt
                );
    }

    private String buildVolunteerMessage(SupportRequest request) {
        return "Novo pedido de apoio a voluntários: %s em %s, para %s. Consulte a plataforma."
                .formatted(request.getTaskCategory(), request.getCoarseLocation(), request.getNeededAt());
    }
}
