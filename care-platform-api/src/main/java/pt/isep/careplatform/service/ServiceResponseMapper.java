package pt.isep.careplatform.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import pt.isep.careplatform.dto.CommunityReportSummary;
import pt.isep.careplatform.dto.ServiceResponse;
import pt.isep.careplatform.entity.SupportService;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Builds service responses and decides whether the information has expired (US20): it is valid
 * until the date the provider set for the update (US23) or, when there is none, for a configured
 * period after its last update.
 */
@Component
public class ServiceResponseMapper {

    private final Clock clock;
    private final Duration validity;
    private final CommunityReportSummaries communityReports;

    public ServiceResponseMapper(
            Clock clock,
            @Value("${care-platform.service-information.validity:30d}") Duration validity,
            CommunityReportSummaries communityReports
    ) {
        if (validity.isNegative() || validity.isZero()) {
            throw new IllegalArgumentException("care-platform.service-information.validity must be positive");
        }
        this.clock = clock;
        this.validity = validity;
        this.communityReports = communityReports;
    }

    public ServiceResponse toResponse(SupportService service) {
        return toResponses(List.of(service)).get(0);
    }

    /** Loads the community reports of all the services in one query. */
    public List<ServiceResponse> toResponses(List<SupportService> services) {
        Map<UUID, List<CommunityReportSummary>> reports =
                communityReports.forServices(services.stream().map(SupportService::getId).toList());
        return services.stream()
                .map(service -> toResponse(service, reports.getOrDefault(service.getId(), List.of())))
                .toList();
    }

    private ServiceResponse toResponse(SupportService service, List<CommunityReportSummary> reports) {
        Instant validUntil = validUntil(service);
        return ServiceResponse.from(service, validUntil, clock.instant().isAfter(validUntil), reports);
    }

    /** The end of the period that applies now, whether the provider set it or it is the default. */
    public Instant validUntil(SupportService service) {
        return service.getValidUntil() != null
                ? service.getValidUntil()
                : service.getLastUpdated().plus(validity);
    }
}
