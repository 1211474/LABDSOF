package pt.isep.careplatform.service;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(
        prefix = "care-platform.requests",
        name = "expiry-worker-enabled",
        havingValue = "true",
        matchIfMissing = true
)
public class SupportRequestExpiryScheduler {

    private final SupportRequestExpiryService expiryService;

    public SupportRequestExpiryScheduler(SupportRequestExpiryService expiryService) {
        this.expiryService = expiryService;
    }

    @Scheduled(fixedDelayString = "${care-platform.requests.expiry-poll-ms:60000}")
    public void poll() {
        expiryService.expireDueRequests();
    }
}
