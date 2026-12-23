package pt.isep.careplatform.entity;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import org.hibernate.annotations.BatchSize;

import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "support_services")
public class SupportService {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organisation_id", nullable = false)
    private Organisation organisation;

    @Column(nullable = false, length = 255)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private ServiceType type;

    @Column(name = "coarse_location", nullable = false, length = 120)
    private String coarseLocation;

    /** Null means the provider removed the hours or never indicated them (US24). */
    @Column(name = "operating_hours", length = 120)
    private String operatingHours;

    @Enumerated(EnumType.STRING)
    @Column(name = "current_status", nullable = false, length = 50)
    private ServiceStatus currentStatus;

    @Column(name = "contact_phone", nullable = false, length = 40)
    private String contactPhone;

    @Column(name = "official_notice", length = 500)
    private String officialNotice;

    @Column(name = "external_id", length = 120)
    private String externalId;

    /** Empty means the service has not declared any accessibility information. */
    @ElementCollection
    @CollectionTable(name = "support_service_accessibility_tags", joinColumns = @JoinColumn(name = "service_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "tag", nullable = false, length = 50)
    @BatchSize(size = 100)
    private Set<AccessibilityTag> accessibilityTags = new HashSet<>();

    @Column(name = "last_updated", nullable = false)
    private Instant lastUpdated;

    /** Validity period the provider set for the current update; null means the platform default applies (US23). */
    @Column(name = "valid_until")
    private Instant validUntil;

    protected SupportService() {
    }

    public SupportService(
            Organisation organisation,
            String name,
            ServiceType type,
            String coarseLocation,
            String operatingHours,
            ServiceStatus currentStatus,
            String contactPhone
    ) {
        this(organisation, name, type, coarseLocation, operatingHours, currentStatus, contactPhone, null);
    }

    /**
     * Rows ingested from an external data source (US40) carry an {@code externalId} so a later
     * sync run can find and update this exact row instead of creating a duplicate.
     */
    public SupportService(
            Organisation organisation,
            String name,
            ServiceType type,
            String coarseLocation,
            String operatingHours,
            ServiceStatus currentStatus,
            String contactPhone,
            String externalId
    ) {
        this.organisation = organisation;
        this.name = name;
        this.type = type;
        this.coarseLocation = coarseLocation;
        this.operatingHours = operatingHours;
        this.currentStatus = currentStatus;
        this.contactPhone = contactPhone;
        this.externalId = externalId;
        this.lastUpdated = Instant.now();
    }

    @PrePersist
    @PreUpdate
    void touchLastUpdated() {
        this.lastUpdated = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public Organisation getOrganisation() {
        return organisation;
    }

    public String getName() {
        return name;
    }

    public ServiceType getType() {
        return type;
    }

    public String getCoarseLocation() {
        return coarseLocation;
    }

    public String getOperatingHours() {
        return operatingHours;
    }

    public ServiceStatus getCurrentStatus() {
        return currentStatus;
    }

    public String getContactPhone() {
        return contactPhone;
    }

    public Instant getLastUpdated() {
        return lastUpdated;
    }

    public Instant getValidUntil() {
        return validUntil;
    }

    public String getOfficialNotice() {
        return officialNotice;
    }

    public String getExternalId() {
        return externalId;
    }

    public Set<AccessibilityTag> getAccessibilityTags() {
        return Set.copyOf(accessibilityTags);
    }

    public void updateAccessibilityTags(Set<AccessibilityTag> tags) {
        this.accessibilityTags.clear();
        this.accessibilityTags.addAll(tags);
        this.lastUpdated = Instant.now();
    }

    public void updateStatus(
            ServiceStatus currentStatus,
            String operatingHours,
            String officialNotice,
            Instant validUntil
    ) {
        this.currentStatus = currentStatus;
        this.operatingHours = operatingHours;
        this.officialNotice = officialNotice;
        this.validUntil = validUntil;
        this.lastUpdated = Instant.now();
    }

    public void updateContactPhone(String contactPhone) {
        this.contactPhone = contactPhone;
        this.lastUpdated = Instant.now();
    }

    /** Makes the period that already applied explicit, so that a later change does not renew it. */
    public void keepValidUntil(Instant validUntil) {
        this.validUntil = validUntil;
    }

    /**
     * Refreshes the mutable fields a re-sync from the external source (US40) can change. Never
     * touches {@code currentStatus}: the external registry is a directory, not a live
     * open/closed feed, so fabricating a status from it would violate ADR-011's "no invented
     * availability" rule.
     */
    public void applyExternalUpdate(String name, String coarseLocation, String operatingHours, String contactPhone) {
        this.name = name;
        this.coarseLocation = coarseLocation;
        this.operatingHours = operatingHours;
        this.contactPhone = contactPhone;
        // The previous period belonged to the update being replaced.
        this.validUntil = null;
        this.lastUpdated = Instant.now();
    }

    public boolean isVerified() {
        return organisation.isVerified();
    }
}
