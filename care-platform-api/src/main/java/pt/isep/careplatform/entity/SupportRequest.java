package pt.isep.careplatform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "support_requests")
public class SupportRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "caregiver_id", nullable = false)
    private Caregiver caregiver;

    /** Null once the caregiver removes the contact; the request itself is kept. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recipient_contact_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private EmergencyContact recipientContact;

    @Enumerated(EnumType.STRING)
    @Column(name = "task_category", nullable = false, length = 40)
    private SupportTaskCategory taskCategory;

    @Column(name = "coarse_location", nullable = false, length = 120)
    private String coarseLocation;

    @Column(name = "needed_at", nullable = false)
    private Instant neededAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private SupportRequestStatus status;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Version
    private long version;

    protected SupportRequest() {
    }

    public SupportRequest(
            Caregiver caregiver,
            EmergencyContact recipientContact,
            SupportTaskCategory taskCategory,
            String coarseLocation,
            Instant neededAt,
            Instant createdAt
    ) {
        this.caregiver = caregiver;
        this.recipientContact = recipientContact;
        this.taskCategory = taskCategory;
        this.coarseLocation = coarseLocation;
        this.neededAt = neededAt;
        this.createdAt = createdAt;
        this.status = SupportRequestStatus.CREATED;
    }

    public UUID getId() {
        return id;
    }

    public Caregiver getCaregiver() {
        return caregiver;
    }

    public EmergencyContact getRecipientContact() {
        return recipientContact;
    }

    public SupportTaskCategory getTaskCategory() {
        return taskCategory;
    }

    public String getCoarseLocation() {
        return coarseLocation;
    }

    public Instant getNeededAt() {
        return neededAt;
    }

    public SupportRequestStatus getStatus() {
        return status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void markNotified() {
        this.status = SupportRequestStatus.NOTIFIED;
    }

    public void markNotificationFailed() {
        this.status = SupportRequestStatus.NOTIFICATION_FAILED;
    }

    public void markAccepted() {
        this.status = SupportRequestStatus.ACCEPTED;
    }

    public void markDeclined() {
        this.status = SupportRequestStatus.DECLINED;
    }
}
