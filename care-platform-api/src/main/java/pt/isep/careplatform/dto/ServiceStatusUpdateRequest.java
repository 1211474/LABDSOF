package pt.isep.careplatform.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import pt.isep.careplatform.entity.ServiceStatus;

import java.time.Instant;
import java.util.Set;

/** {@code validUntil} is mandatory; the service layer checks it so that ownership is verified first (US23). */
public record ServiceStatusUpdateRequest(
        @NotNull ServiceStatus status,
        @Size(max = 120) String operatingHours,
        @Size(max = 500) String officialNotice,
        @Size(max = 10) Set<String> accessibilityTags,
        Instant validUntil,
        @Pattern(regexp = "^[+0-9][0-9 ()-]{6,38}$") String contactPhone
) {
}
