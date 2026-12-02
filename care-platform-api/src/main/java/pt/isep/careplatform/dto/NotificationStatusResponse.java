package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.OutboxStatus;

import java.time.Instant;

public record NotificationStatusResponse(
        OutboxStatus status,
        int attempts,
        String lastError,
        Instant deliveredAt
) {
}
