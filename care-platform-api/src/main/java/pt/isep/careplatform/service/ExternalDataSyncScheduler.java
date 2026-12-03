package pt.isep.careplatform.service;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(
        prefix = "care-platform.external-data",
        name = "enabled",
        havingValue = "true",
        matchIfMissing = true
)
public class ExternalDataSyncScheduler {

    private final ExternalServiceSyncService syncService;

    public ExternalDataSyncScheduler(ExternalServiceSyncService syncService) {
        this.syncService = syncService;
    }

    @Scheduled(fixedDelayString = "${care-platform.external-data.poll-ms:3600000}")
    public void poll() {
        syncService.syncDue();
    }
}
