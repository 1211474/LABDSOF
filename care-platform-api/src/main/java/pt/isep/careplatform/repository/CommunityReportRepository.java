package pt.isep.careplatform.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pt.isep.careplatform.entity.CommunityReport;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CommunityReportRepository extends JpaRepository<CommunityReport, UUID> {

    Optional<CommunityReport> findByServiceIdAndReporterId(UUID serviceId, UUID reporterId);

    List<CommunityReport> findByServiceIdInAndReportedAtAfter(Collection<UUID> serviceIds, Instant after);
}
