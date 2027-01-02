package pt.isep.careplatform.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import pt.isep.careplatform.entity.SupportTaskCategory;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SupportRequestBatchRequest(
        @NotEmpty @Size(min = 2) List<@NotNull UUID> recipientContactIds,
        @NotNull SupportTaskCategory taskCategory,
        @NotBlank String coarseLocation,
        @NotNull Instant neededAt
) {
}
