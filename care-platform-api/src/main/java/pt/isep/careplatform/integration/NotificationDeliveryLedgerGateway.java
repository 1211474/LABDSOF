package pt.isep.careplatform.integration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import pt.isep.careplatform.entity.NotificationDelivery;
import pt.isep.careplatform.repository.NotificationDeliveryRepository;

import java.time.Clock;
import java.util.UUID;

/**
 * Durable, idempotent stand-in for an external SMS/email provider. The unique
 * delivery key is the deduplication key; a redelivered outbox row is a no-op.
 * No destination or message content is ever logged.
 */
@Service
public class NotificationDeliveryLedgerGateway implements NotificationDeliveryGateway {

    private static final Logger log = LoggerFactory.getLogger(NotificationDeliveryLedgerGateway.class);

    private final NotificationDeliveryRepository repository;
    private final Clock clock;

    public NotificationDeliveryLedgerGateway(NotificationDeliveryRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void deliver(UUID deliveryKey, String destination, String message) {
        if (repository.existsById(deliveryKey)) {
            log.debug("Notification {} was already delivered; skipping duplicate", deliveryKey);
            return;
        }
        repository.saveAndFlush(new NotificationDelivery(deliveryKey, clock.instant()));
        log.info("Notification {} handed off to the delivery channel", deliveryKey);
    }
}
