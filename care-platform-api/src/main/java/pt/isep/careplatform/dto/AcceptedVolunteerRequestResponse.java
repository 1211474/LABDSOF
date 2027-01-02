package pt.isep.careplatform.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.SupportRequestStatus;
import pt.isep.careplatform.entity.VolunteerSupportType;

import java.time.Instant;
import java.util.UUID;

/**
 * A request as seen by the volunteer who accepted it (US49). The caregiver's contact and note are
 * present only while it is accepted: a cancelled request no longer needs them.
 */
public record AcceptedVolunteerRequestResponse(
        UUID id,
        VolunteerSupportType supportType,
        District district,
        String districtLabel,
        Instant neededAt,
        SupportRequestStatus status,
        Instant acceptedAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) ContactDetailsResponse caregiver,
        @JsonInclude(JsonInclude.Include.NON_NULL) String note
) {

    public static AcceptedVolunteerRequestResponse from(SupportRequest request) {
        boolean accepted = request.getStatus() == SupportRequestStatus.ACCEPTED;
        return new AcceptedVolunteerRequestResponse(
                request.getId(),
                VolunteerSupportType.valueOf(request.getTaskCategory().name()),
                request.getDistrict(),
                request.getDistrict().getDisplayName(),
                request.getNeededAt(),
                request.getStatus(),
                request.getRespondedAt(),
                accepted ? new ContactDetailsResponse(
                        request.getCaregiver().getDisplayName(),
                        request.getCaregiver().getPhoneNumber()) : null,
                accepted ? request.getNote() : null
        );
    }
}
