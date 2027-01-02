package pt.isep.careplatform.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.repository.NotificationOutboxRepository;
import pt.isep.careplatform.repository.SupportRequestRepository;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Expires OPEN (unaccepted) support requests whose requested date and time has already passed (US50).
 * ACCEPTED requests are never expired automatically, and EXPIRED/CANCELLED requests are removed from
 * support member inboxes by {@link SupportRequestAnswerService}.
 */
@Service
public class SupportRequestExpiryService {

    private static final Logger log = LoggerFactory.getLogger(SupportRequestExpiryService.class);

    private static final List<SupportRequestStatus> OPEN_STATUSES = List.of(
            SupportRequestStatus.CREATED,
            SupportRequestStatus.OPEN,
            SupportRequestStatus.NOTIFIED,
            SupportRequestStatus.NOTIFICATION_FAILED
    );

    private final SupportRequestRepository supportRequestRepository;
    private final NotificationOutboxRepository outboxRepository;
    private final Clock clock;

    public SupportRequestExpiryService(
            SupportRequestRepository supportRequestRepository,
            NotificationOutboxRepository outboxRepository,
            Clock clock
    ) {
        this.supportRequestRepository = supportRequestRepository;
        this.outboxRepository = outboxRepository;
        this.clock = clock;
    }

    @Transactional
    public int expireDueRequests() {
        Instant now = clock.instant();
        List<SupportRequest> dueRequests = supportRequestRepository
                .findByStatusInAndNeededAtLessThanEqual(OPEN_STATUSES, now);

        for (SupportRequest request : dueRequests) {
            request.expire();
            suppressPendingRequestNotifications(request.getId());
        }

        if (!dueRequests.isEmpty()) {
            log.info("Expired {} open support requests past neededAt", dueRequests.size());
        }
        return dueRequests.size();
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
}
