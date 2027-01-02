package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;

import java.time.Instant;
import java.util.UUID;

/** In-app view of a service-closure alert sent to a caregiver (US32). Never exposes the destination. */
public record ClosureNotificationResponse(
        UUID id,
        UUID serviceId,
        String serviceName,
        ServiceType serviceType,
        String coarseLocation,
        String message,
        NotificationStatusResponse notification,
        Instant createdAt
) {

    public static ClosureNotificationResponse from(NotificationOutbox outbox) {
        SupportService service = outbox.getService();
        return new ClosureNotificationResponse(
                outbox.getId(),
                service == null ? null : service.getId(),
                service == null ? null : service.getName(),
                service == null ? null : service.getType(),
                service == null ? null : service.getCoarseLocation(),
                outbox.getMessage(),
                new NotificationStatusResponse(
                        outbox.getStatus(),
                        outbox.getAttempts(),
                        outbox.getLastError(),
                        outbox.getDeliveredAt()
                ),
                outbox.getCreatedAt()
        );
    }
}
