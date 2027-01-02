package pt.isep.careplatform.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import pt.isep.careplatform.dto.AssignedSupportRequestResponse;
import pt.isep.careplatform.dto.SupportRequestAnswer;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.User;
import pt.isep.careplatform.entity.UserRole;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestBatchRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;
import pt.isep.careplatform.repository.UserRepository;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Lets support members see and answer the requests assigned to them (US21). A request is assigned
 * to the support member whose account email matches the email of the contact it was sent to.
 */
@Service
public class SupportRequestAnswerService {

    private final SupportRequestRepository supportRequestRepository;
    private final SupportRequestBatchRepository supportRequestBatchRepository;
    private final NotificationOutboxRepository outboxRepository;
    private final UserRepository userRepository;
    private final Clock clock;

    public SupportRequestAnswerService(
            SupportRequestRepository supportRequestRepository,
            SupportRequestBatchRepository supportRequestBatchRepository,
            NotificationOutboxRepository outboxRepository,
            UserRepository userRepository,
            Clock clock
    ) {
        this.supportRequestRepository = supportRequestRepository;
        this.supportRequestBatchRepository = supportRequestBatchRepository;
        this.outboxRepository = outboxRepository;
        this.userRepository = userRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<AssignedSupportRequestResponse> getAssigned(String email) {
        User member = supportMember(email);
        Instant now = clock.instant();
        return supportRequestRepository
                .findByRecipientContact_EmailIgnoreCaseOrderByCreatedAtDesc(member.getEmail())
                .stream()
                .filter(request -> isVisibleInInbox(request, now))
                .map(AssignedSupportRequestResponse::from)
                .toList();
    }

    private boolean isVisibleInInbox(SupportRequest request, Instant now) {
        if (request.getStatus() == SupportRequestStatus.CANCELLED
                || request.getStatus() == SupportRequestStatus.EXPIRED) {
            return false;
        }
        // Unaccepted requests whose moment has already passed are no longer actionable, even
        // before the expiry job runs (US50).
        return !request.isOpen() || request.getNeededAt().isAfter(now);
    }

    @Transactional
    public AssignedSupportRequestResponse answer(String email, UUID id, SupportRequestAnswer answer) {
        User member = supportMember(email);
        UUID batchId = supportRequestRepository.findBatchIdById(id).orElse(null);
        List<SupportRequest> batchRequests = List.of();
        SupportRequest request;
        if (batchId == null) {
            request = supportRequestRepository.findWithLockById(id)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND, "Pedido de apoio não encontrado"));
        } else {
            supportRequestBatchRepository.findWithLockById(batchId)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND, "Pedido de apoio não encontrado"));
            List<UUID> batchRequestIds = supportRequestRepository.findIdsByRequestBatchId(batchId);
            if (!batchRequestIds.isEmpty()) {
                outboxRepository.findWithLockBySupportRequestIdsAndKind(
                        batchRequestIds, NotificationKind.REQUEST_CREATED);
            }
            batchRequests = supportRequestRepository.findWithLockByRequestBatch_IdOrderById(batchId);
            request = batchRequests.stream()
                    .filter(item -> item.getId().equals(id))
                    .findFirst()
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND, "Pedido de apoio não encontrado"));
        }
        // No contact: a volunteer request, or one whose contact was removed. Neither is assigned to anyone.
        if (request.getRecipientContact() == null
                || !member.getEmail().equalsIgnoreCase(request.getRecipientContact().getEmail())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Este pedido não lhe foi atribuído");
        }

        if (request.getStatus() == SupportRequestStatus.CANCELLED) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Este pedido foi cancelado pelo cuidador e já não pode ser respondido.");
        }
        if (request.getStatus() == SupportRequestStatus.EXPIRED
                || (request.isOpen() && !request.getNeededAt().isAfter(clock.instant()))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Este pedido expirou e já não pode ser respondido.");
        }

        SupportRequestStatus newStatus = switch (answer) {
            case ACCEPTED -> SupportRequestStatus.ACCEPTED;
            case DECLINED -> SupportRequestStatus.DECLINED;
        };
        if (!request.isAnswered()) {
            Instant answeredAt = clock.instant();
            request.answer(newStatus, member, answeredAt);
            if (newStatus == SupportRequestStatus.ACCEPTED && !batchRequests.isEmpty()) {
                cancelOpenSiblings(batchRequests, request, answeredAt);
            }
        } else if (request.getStatus() != newStatus) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Este pedido já foi respondido");
        }
        return AssignedSupportRequestResponse.from(request);
    }

    private void cancelOpenSiblings(List<SupportRequest> requests, SupportRequest accepted, Instant now) {
        for (SupportRequest sibling : requests) {
            if (sibling.getId().equals(accepted.getId()) || !sibling.isOpen()) {
                continue;
            }

            NotificationOutbox initialNotification = outboxRepository
                    .findBySupportRequest_IdAndKind(sibling.getId(), NotificationKind.REQUEST_CREATED)
                    .orElse(null);
            boolean wasDelivered = initialNotification != null
                    && initialNotification.getStatus() == OutboxStatus.SENT;
            if (initialNotification != null) {
                initialNotification.markCancelled();
            }
            sibling.cancel();
            if (wasDelivered) {
                enqueueCancellation(sibling, now);
            }
        }
    }

    private void enqueueCancellation(SupportRequest request, Instant now) {
        if (request.getRecipientContact() == null
                || outboxRepository.existsBySupportRequest_IdAndKind(
                        request.getId(), NotificationKind.REQUEST_CANCELLED)) {
            return;
        }

        UUID deliveryKey = UUID.nameUUIDFromBytes(
                ("support-request-cancelled:" + request.getId()).getBytes(StandardCharsets.UTF_8));
        String message = "Pedido de apoio cancelado: %s em %s, para %s. O pedido já não é necessário."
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

    private User supportMember(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .filter(user -> user.getRole() == UserRole.SUPPORT_MEMBER)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.FORBIDDEN, "Acesso reservado à rede de apoio"));
    }
}
