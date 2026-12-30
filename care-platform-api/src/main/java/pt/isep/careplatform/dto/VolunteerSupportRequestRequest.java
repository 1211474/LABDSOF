package pt.isep.careplatform.dto;

import jakarta.validation.constraints.NotNull;
import pt.isep.careplatform.entity.District;
import pt.isep.careplatform.entity.VolunteerSupportType;

import java.time.Instant;

/**
 * A request for volunteer support (US46). Only coarse, closed-list values plus an optional short note;
 * the note length and the future date are checked by the service.
 */
public record VolunteerSupportRequestRequest(
        @NotNull District district,
        @NotNull VolunteerSupportType supportType,
        @NotNull Instant neededAt,
        String note
) {
}
