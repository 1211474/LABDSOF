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

    /** The support member who accepted or declined the request; null while unanswered. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "responded_by_user_id")
    private User respondedBy;

    @Column(name = "responded_at")
    private Instant respondedAt;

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

    public User getRespondedBy() {
        return respondedBy;
    }

    public Instant getRespondedAt() {
        return respondedAt;
    }

    public boolean isAnswered() {
        return status == SupportRequestStatus.ACCEPTED || status == SupportRequestStatus.DECLINED;
    }

    /** Unaccepted and still open for an answer ("OPEN" in the US50 acceptance criteria). */
    public boolean isOpen() {
        return status == SupportRequestStatus.CREATED
                || status == SupportRequestStatus.NOTIFIED
                || status == SupportRequestStatus.NOTIFICATION_FAILED;
    }

    public boolean isCancellable() {
        return isOpen() || status == SupportRequestStatus.ACCEPTED;
    }

    public void cancel() {
        if (!isCancellable() && status != SupportRequestStatus.CANCELLED) {
            throw new IllegalStateException("Request in state " + status + " cannot be cancelled");
        }
        this.status = SupportRequestStatus.CANCELLED;
    }

    public void expire() {
        if (isOpen()) {
            this.status = SupportRequestStatus.EXPIRED;
        }
    }

    public void answer(SupportRequestStatus answer, User member, Instant now) {
        this.status = answer;
        this.respondedBy = member;
        this.respondedAt = now;
    }

    /** A notification result that arrives late must not overwrite an answered or closed request. */
    public void markNotified() {
        if (isOpen()) {
            this.status = SupportRequestStatus.NOTIFIED;
        }
    }

    public void markNotificationFailed() {
        if (isOpen()) {
            this.status = SupportRequestStatus.NOTIFICATION_FAILED;
        }
    }

    public void markAccepted() {
        this.status = SupportRequestStatus.ACCEPTED;
    }

    public void markDeclined() {
        this.status = SupportRequestStatus.DECLINED;
    }
}
