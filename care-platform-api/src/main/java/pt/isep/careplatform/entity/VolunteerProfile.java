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
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "volunteer_profiles")
public class VolunteerProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private District district;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "volunteer_profile_support_types", joinColumns = @JoinColumn(name = "volunteer_profile_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "support_type", nullable = false, length = 40)
    private Set<VolunteerSupportType> supportTypes = new HashSet<>();

    @Column(name = "notifications_enabled", nullable = false)
    private boolean notificationsEnabled;

    @Enumerated(EnumType.STRING)
    @Column(name = "vetting_status", nullable = false, length = 20)
    private VolunteerVettingStatus vettingStatus;

    /** Shared only with the caregivers whose requests this volunteer accepts (US49). */
    @Column(name = "display_name", length = 120)
    private String displayName;

    @Column(name = "phone_number", length = 40)
    private String phoneNumber;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected VolunteerProfile() {
    }

    public VolunteerProfile(
            User user,
            District district,
            Set<VolunteerSupportType> supportTypes,
            boolean notificationsEnabled,
            Instant now
    ) {
        this.user = user;
        this.district = district;
        this.supportTypes = new HashSet<>(supportTypes);
        this.notificationsEnabled = notificationsEnabled;
        this.vettingStatus = VolunteerVettingStatus.PENDING;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public District getDistrict() {
        return district;
    }

    public Set<VolunteerSupportType> getSupportTypes() {
        return Set.copyOf(supportTypes);
    }

    public boolean isNotificationsEnabled() {
        return notificationsEnabled;
    }

    public VolunteerVettingStatus getVettingStatus() {
        return vettingStatus;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    public boolean hasContactDetails() {
        return displayName != null && phoneNumber != null;
    }

    public boolean isEligibleForRequests() {
        return vettingStatus == VolunteerVettingStatus.APPROVED && notificationsEnabled;
    }

    public void update(
            District district,
            Set<VolunteerSupportType> supportTypes,
            boolean notificationsEnabled,
            Instant now
    ) {
        this.district = district;
        this.supportTypes = new HashSet<>(supportTypes);
        this.notificationsEnabled = notificationsEnabled;
        this.updatedAt = now;
    }

    /** Null keeps the current value, so a volunteer can never become unreachable after accepting. */
    public void updateContactDetails(String displayName, String phoneNumber) {
        if (displayName != null) {
            this.displayName = displayName.trim();
        }
        if (phoneNumber != null) {
            this.phoneNumber = phoneNumber.trim();
        }
    }

    public void setVettingStatus(VolunteerVettingStatus vettingStatus, Instant now) {
        this.vettingStatus = vettingStatus;
        this.updatedAt = now;
    }
}
