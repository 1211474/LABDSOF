package pt.isep.careplatform.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pt.isep.careplatform.config.NotificationProperties;
import pt.isep.careplatform.entity.NotificationKind;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.OutboxStatus;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.integration.NotificationDeliveryGateway;
import pt.isep.careplatform.repository.NotificationOutboxRepository;

import java.time.Clock;
import java.time.Instant;

@Service
public class NotificationOutboxProcessor {

    private static final Logger log = LoggerFactory.getLogger(NotificationOutboxProcessor.class);

    private final NotificationOutboxRepository outboxRepository;
    private final NotificationDeliveryGateway gateway;
    private final NotificationProperties properties;
    private final Clock clock;

    public NotificationOutboxProcessor(
            NotificationOutboxRepository outboxRepository,
            NotificationDeliveryGateway gateway,
            NotificationProperties properties,
            Clock clock
    ) {
        this.outboxRepository = outboxRepository;
        this.gateway = gateway;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional
    public void processDue() {
        Instant now = clock.instant();
        for (NotificationOutbox outbox :
                outboxRepository.findByStatusAndNextAttemptAtLessThanEqual(OutboxStatus.PENDING, now)) {
            if (outbox.getStatus() != OutboxStatus.PENDING || outbox.getNextAttemptAt().isAfter(now)) {
                continue;
            }
            attemptDelivery(outbox, now);
        }
    }

    private void attemptDelivery(NotificationOutbox outbox, Instant now) {
        outbox.startAttempt(now);
        outboxRepository.save(outbox);

        boolean initialRequestNotification = outbox.getKind() == NotificationKind.REQUEST_CREATED;
        try {
            gateway.deliver(outbox.getDeliveryKey(), outbox.getDestination(), outbox.getMessage());
            outbox.markSent(now);
            if (initialRequestNotification) {
                supportRequest(outbox).markNotified();
            }
            log.info("Outbox {} delivered on attempt {}", outbox.getId(), outbox.getAttempts());
        } catch (RuntimeException exception) {
            outbox.markFailed(now, properties.backoffMs(), properties.maxAttempts(), exception.getMessage());
            if (initialRequestNotification && outbox.getStatus() == OutboxStatus.PERMANENTLY_FAILED) {
                supportRequest(outbox).markNotificationFailed();
            }
            log.warn(
                    "Outbox {} attempt {} failed; status={}",
                    outbox.getId(), outbox.getAttempts(), outbox.getStatus()
            );
        }

        outboxRepository.save(outbox);
    }

    private SupportRequest supportRequest(NotificationOutbox outbox) {
        return outbox.getSupportRequest();
    }
}
