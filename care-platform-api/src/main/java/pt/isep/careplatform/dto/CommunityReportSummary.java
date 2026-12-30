package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.CommunityReportCategory;

import java.time.Instant;

/** How many caregivers currently report the same problem. Never identifies them. */
public record CommunityReportSummary(CommunityReportCategory category, long count, Instant lastReportedAt) {
}
