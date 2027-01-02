package pt.isep.careplatform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;
import java.util.UUID;

/**
 * A service a caregiver relies on (US32). The caregiver is warned when the service closes, so
 * that they can plan an alternative.
 */
@Entity
@Table(
        name = "caregiver_relied_services",
        uniqueConstraints = @UniqueConstraint(columnNames = {"caregiver_id", "service_id"})
)
public class CaregiverReliedService {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "caregiver_id", nullable = false)
    private Caregiver caregiver;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "service_id", nullable = false)
    private SupportService service;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected CaregiverReliedService() {
    }

    public CaregiverReliedService(Caregiver caregiver, SupportService service, Instant createdAt) {
        this.caregiver = caregiver;
        this.service = service;
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }

    public Caregiver getCaregiver() {
        return caregiver;
    }

    public SupportService getService() {
        return service;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
