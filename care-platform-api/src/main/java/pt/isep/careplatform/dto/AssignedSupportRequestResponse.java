package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.SupportTaskCategory;

import java.time.Instant;
import java.util.UUID;

/**
 * What the assigned support member sees: who asks, what, where and when. Deliberately without the
 * caregiver's phone number, email or care profile.
 */
public record AssignedSupportRequestResponse(
        UUID id,
        String caregiverName,
        SupportTaskCategory taskCategory,
        String coarseLocation,
        Instant neededAt,
        SupportRequestStatus status,
        Instant respondedAt
) {

    public static AssignedSupportRequestResponse from(SupportRequest request) {
        return new AssignedSupportRequestResponse(
                request.getId(),
                request.getCaregiver().getDisplayName(),
                request.getTaskCategory(),
                request.getCoarseLocation(),
                request.getNeededAt(),
                request.getStatus(),
                request.getRespondedAt()
        );
    }
}
