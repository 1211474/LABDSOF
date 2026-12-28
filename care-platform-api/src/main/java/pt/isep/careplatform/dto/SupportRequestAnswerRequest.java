package pt.isep.careplatform.dto;

import jakarta.validation.constraints.NotNull;

public record SupportRequestAnswerRequest(@NotNull SupportRequestAnswer status) {
}
