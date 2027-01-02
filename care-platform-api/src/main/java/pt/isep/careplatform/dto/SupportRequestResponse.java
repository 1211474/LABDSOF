package pt.isep.careplatform.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.NotificationOutbox;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestAudience;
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
        Instant createdAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) UUID batchId,
        // Present only on volunteer requests (US46); contact requests keep their original fields.
        @JsonInclude(JsonInclude.Include.NON_NULL) SupportRequestAudience audience,
        @JsonInclude(JsonInclude.Include.NON_NULL) District district,
        @JsonInclude(JsonInclude.Include.NON_NULL) String note,
        // The volunteer who accepted the request (US49); gone once it is cancelled.
        @JsonInclude(JsonInclude.Include.NON_NULL) ContactDetailsResponse volunteer,
        // Included only when the caregiver creates a volunteer request (US47).
        @JsonInclude(JsonInclude.Include.NON_NULL) Integer volunteerNotificationsQueued
) {

    public static SupportRequestResponse from(SupportRequest request, NotificationOutbox outbox) {
        return from(request, outbox, null, null);
    }

    /** {@code volunteerNotificationsQueued} is set only by the volunteer-request creation flow (US47). */
    public static SupportRequestResponse from(
            SupportRequest request,
            NotificationOutbox outbox,
            ContactDetailsResponse volunteer
    ) {
        return from(request, outbox, volunteer, null);
    }

    public static SupportRequestResponse from(
            SupportRequest request,
            NotificationOutbox outbox,
            ContactDetailsResponse volunteer,
            Integer volunteerNotificationsQueued
    ) {
        return new SupportRequestResponse(
                request.getId(),
                request.getRecipientContact() == null ? null : request.getRecipientContact().getId(),
                request.getTaskCategory(),
                request.getCoarseLocation(),
                request.getNeededAt(),
                request.getStatus(),
                outbox == null ? null : new NotificationStatusResponse(
                        outbox.getStatus(),
                        outbox.getAttempts(),
                        outbox.getLastError(),
                        outbox.getDeliveredAt()
                ),
                request.getCreatedAt(),
                request.getRequestBatch() == null ? null : request.getRequestBatch().getId(),
                request.getAudience() == SupportRequestAudience.VOLUNTEERS ? request.getAudience() : null,
                request.getDistrict(),
                request.getNote(),
                volunteer,
                volunteerNotificationsQueued
        );
    }
}
