package pt.isep.careplatform.dto;

import pt.isep.careplatform.entity.ServiceStatus;
import pt.isep.careplatform.entity.ServiceType;
import pt.isep.careplatform.entity.SupportService;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

public record ServiceResponse(
        UUID id,
        UUID organisationId,
        String name,
        ServiceType type,
        String coarseLocation,
        String operatingHours,
        ServiceStatus currentStatus,
        String contactPhone,
        String source,
        boolean verified,
        Instant lastUpdated,
        String organisationEmail,
        String organisationPhone,
        String organisationWebsite,
        String organisationCoarseLocation,
        String officialNotice,
        List<String> accessibilityTags,
        Instant validUntil,
        boolean expired,
        /* Recent, unverified warnings from caregivers (US28); never part of the official information. */
        List<CommunityReportSummary> communityReports
) {

    public static ServiceResponse from(
            SupportService service,
            Instant validUntil,
            boolean expired,
            List<CommunityReportSummary> communityReports
    ) {
        var organisation = service.getOrganisation();
        boolean verified = organisation.isVerified();

        return new ServiceResponse(
                service.getId(),
                organisation.getId(),
                service.getName(),
                service.getType(),
                service.getCoarseLocation(),
                service.getOperatingHours(),
                service.getCurrentStatus(),
                service.getContactPhone(),
                organisation.getName(),
                verified,
                service.getLastUpdated(),
                verified ? organisation.getOfficialEmail() : null,
                verified ? organisation.getOfficialPhone() : null,
                verified ? organisation.getWebsite() : null,
                verified ? organisation.getCoarseLocation() : null,
                verified ? service.getOfficialNotice() : null,
                service.getAccessibilityTags().stream()
                        .map(tag -> tag.name().toLowerCase(Locale.ROOT))
                        .sorted()
                        .toList(),
                validUntil,
                expired,
                communityReports
        );
    }
}
