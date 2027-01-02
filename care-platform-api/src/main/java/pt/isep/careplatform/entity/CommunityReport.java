package pt.isep.careplatform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;
import java.util.UUID;

/** A caregiver's current report about a service (US28). Never changes the official information. */
@Entity
@Table(name = "community_reports", uniqueConstraints = @UniqueConstraint(
        name = "uq_community_reports_service_reporter", columnNames = {"service_id", "reporter_id"}))
public class CommunityReport {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "service_id", nullable = false, updatable = false)
    private UUID serviceId;

    /** Only used to keep one report per person; never returned by the API. */
    @Column(name = "reporter_id", nullable = false, updatable = false)
    private UUID reporterId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private CommunityReportCategory category;

    @Column(name = "reported_at", nullable = false)
    private Instant reportedAt;

    protected CommunityReport() {
    }

    public CommunityReport(UUID serviceId, UUID reporterId, CommunityReportCategory category, Instant reportedAt) {
        this.serviceId = serviceId;
        this.reporterId = reporterId;
        this.category = category;
        this.reportedAt = reportedAt;
    }

    public UUID getServiceId() {
        return serviceId;
    }

    public CommunityReportCategory getCategory() {
        return category;
    }

    public Instant getReportedAt() {
        return reportedAt;
    }

    public void replaceWith(CommunityReportCategory category, Instant reportedAt) {
        this.category = category;
        this.reportedAt = reportedAt;
    }
}
