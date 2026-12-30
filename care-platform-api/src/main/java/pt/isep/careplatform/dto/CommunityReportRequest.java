package pt.isep.careplatform.dto;

import jakarta.validation.constraints.NotNull;
import pt.isep.careplatform.entity.CommunityReportCategory;

public record CommunityReportRequest(@NotNull CommunityReportCategory category) {
}
