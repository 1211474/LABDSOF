package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.SupportRequest;
import pt.isep.careplatform.entity.VolunteerSupportType;

import java.time.Instant;
import java.util.UUID;

/**
 * One available volunteer request, limited to the coarse fields a volunteer needs to decide
 * whether to help (US48). It deliberately omits the caregiver's identity, contact details,
 * address and note: those are never sent to the inbox.
 */
public record VolunteerInboxItemResponse(
        UUID id,
        VolunteerSupportType supportType,
        District district,
        String districtLabel,
        Instant neededAt,
        Instant createdAt
) {

    public static VolunteerInboxItemResponse from(SupportRequest request) {
        return new VolunteerInboxItemResponse(
                request.getId(),
                VolunteerSupportType.valueOf(request.getTaskCategory().name()),
                request.getDistrict(),
                request.getDistrict().getDisplayName(),
                request.getNeededAt(),
                request.getCreatedAt()
        );
    }
}
