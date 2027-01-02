package pt.isep.careplatform.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import pt.isep.careplatform.dto.CommunityReportSummary;
import pt.isep.careplatform.entity.CommunityReport;
import pt.isep.careplatform.entity.CommunityReportCategory;
import pt.isep.careplatform.repository.CommunityReportRepository;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/** Summarises the community reports that are still recent enough to warn other caregivers (US28). */
@Component
public class CommunityReportSummaries {

    private final CommunityReportRepository repository;
    private final Clock clock;
    private final Duration validity;

    public CommunityReportSummaries(
            CommunityReportRepository repository,
            Clock clock,
            @Value("${care-platform.community-reports.validity:24h}") Duration validity
    ) {
        if (validity.isNegative() || validity.isZero()) {
            throw new IllegalArgumentException("care-platform.community-reports.validity must be positive");
        }
        this.repository = repository;
        this.clock = clock;
        this.validity = validity;
    }

    /** Services without recent reports have no entry. The most recent problem comes first. */
    public Map<UUID, List<CommunityReportSummary>> forServices(Collection<UUID> serviceIds) {
        if (serviceIds.isEmpty()) {
            return Map.of();
        }
        return repository.findByServiceIdInAndReportedAtAfter(serviceIds, clock.instant().minus(validity))
                .stream()
                .collect(Collectors.groupingBy(CommunityReport::getServiceId,
                        Collectors.collectingAndThen(Collectors.toList(), CommunityReportSummaries::summarise)));
    }

    private static List<CommunityReportSummary> summarise(List<CommunityReport> reports) {
        Map<CommunityReportCategory, List<Instant>> datesByCategory = reports.stream()
                .collect(Collectors.groupingBy(CommunityReport::getCategory,
                        Collectors.mapping(CommunityReport::getReportedAt, Collectors.toList())));

        return datesByCategory.entrySet().stream()
                .map(entry -> new CommunityReportSummary(
                        entry.getKey(), entry.getValue().size(), entry.getValue().stream()
                                .max(Comparator.naturalOrder()).orElseThrow()))
                .sorted(Comparator.comparing(CommunityReportSummary::lastReportedAt).reversed()
                        .thenComparing(CommunityReportSummary::category))
                .toList();
    }
}
