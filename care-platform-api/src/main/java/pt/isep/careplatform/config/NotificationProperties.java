package pt.isep.careplatform.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "care-platform.notifications")
public record NotificationProperties(
        int maxAttempts,
        long backoffMs,
        long pollMs,
        boolean workerEnabled
) {
    public NotificationProperties {
        if (maxAttempts < 1) {
            maxAttempts = 3;
        }
        if (backoffMs < 1) {
            backoffMs = 30_000L;
        }
        if (pollMs < 1) {
            pollMs = 5_000L;
        }
    }
}
