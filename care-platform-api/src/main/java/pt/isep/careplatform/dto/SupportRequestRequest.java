package pt.isep.careplatform.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import pt.isep.careplatform.entity.SupportTaskCategory;

import java.time.Instant;
import java.util.UUID;

public record SupportRequestRequest(
        @NotNull UUID recipientContactId,
        @NotNull SupportTaskCategory taskCategory,
        @NotBlank String coarseLocation,
        @NotNull Instant neededAt
) {
}
