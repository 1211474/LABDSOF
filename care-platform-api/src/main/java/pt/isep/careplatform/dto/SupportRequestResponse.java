package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.SupportTaskCategory;

import java.time.Instant;
import java.util.UUID;

public record SupportRequestResponse(
        UUID id,
        UUID recipientContactId,
        SupportTaskCategory taskCategory,
        String coarseLocation,
        Instant neededAt,
        SupportRequestStatus status,
        NotificationStatusResponse notification,
        Instant createdAt
) {

    public static SupportRequestResponse from(SupportRequest request, NotificationOutbox outbox) {
        return new SupportRequestResponse(
                request.getId(),
                request.getRecipientContact() == null ? null : request.getRecipientContact().getId(),
                request.getTaskCategory(),
                request.getCoarseLocation(),
                request.getNeededAt(),
                request.getStatus(),
                new NotificationStatusResponse(
                        outbox.getStatus(),
                        outbox.getAttempts(),
                        outbox.getLastError(),
                        outbox.getDeliveredAt()
                ),
                request.getCreatedAt()
        );
    }
}
