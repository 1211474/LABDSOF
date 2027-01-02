package pt.isep.careplatform.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.Set;

/**
 * Minimal volunteer registration preferences. Vetting status is deliberately
 * absent so volunteers can never self-approve via the API.
 */
public record VolunteerProfileRequest(
        @NotBlank
        @Size(max = 60)
        String district,
        @NotEmpty
        @Size(max = 6)
        Set<String> supportTypes,
        @NotNull
        Boolean notificationsEnabled,
        // Optional, but needed to accept requests (US49). Omitted fields keep their current value.
        @Size(max = 120)
        @Pattern(regexp = ".*\\S.*")
        String displayName,
        @Size(max = 40)
        @Pattern(regexp = "^[+0-9][0-9 ()-]{6,38}$")
        String phoneNumber
) {
}
