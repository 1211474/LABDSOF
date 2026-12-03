package pt.isep.careplatform.service;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(
        prefix = "care-platform.notifications",
        name = "worker-enabled",
        havingValue = "true",
        matchIfMissing = true
)
public class NotificationOutboxScheduler {

    private final NotificationOutboxProcessor processor;

    public NotificationOutboxScheduler(NotificationOutboxProcessor processor) {
        this.processor = processor;
    }

    @Scheduled(fixedDelayString = "${care-platform.notifications.poll-ms:5000}")
    public void poll() {
        processor.processDue();
    }
}
