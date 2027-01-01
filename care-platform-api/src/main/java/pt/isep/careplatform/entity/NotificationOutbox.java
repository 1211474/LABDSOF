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

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "notification_outbox")
public class NotificationOutbox {

    private static final long MAX_BACKOFF_MS = 3_600_000L;
    private static final String REMOVED_DESTINATION = "removed";

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    /** Set for support-request notifications; null for service-closure alerts (US32). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "support_request_id")
    private SupportRequest supportRequest;

    /** Set for service-closure alerts; null for support-request notifications. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "service_id")
    private SupportService service;

    /** Set for service-closure alerts; null for support-request notifications. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "caregiver_id")
    private Caregiver caregiver;

    @Column(name = "delivery_key", nullable = false, unique = true)
    private UUID deliveryKey;

    /** Destination address (e.g. the backup contact's phone); never logged. */
    @Column(nullable = false, length = 120)
    private String destination;

    /** Coarse, non-sensitive message content only. */
    @Column(nullable = false, length = 500)
    private String message;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private OutboxStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false, length = 30)
    private NotificationKind kind;

    @Column(nullable = false)
    private int attempts;

    @Column(name = "next_attempt_at", nullable = false)
    private Instant nextAttemptAt;

    @Column(name = "last_error", length = 500)
    private String lastError;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "delivered_at")
    private Instant deliveredAt;

    @Version
    private long version;

    protected NotificationOutbox() {
    }

    public NotificationOutbox(
            SupportRequest supportRequest,
            UUID deliveryKey,
            String destination,
            String message,
            Instant createdAt
    ) {
        this(supportRequest, deliveryKey, destination, message, createdAt, NotificationKind.REQUEST_CREATED);
    }

    public NotificationOutbox(
            SupportRequest supportRequest,
            UUID deliveryKey,
            String destination,
            String message,
            Instant createdAt,
            NotificationKind kind
    ) {
        this(supportRequest, null, null, deliveryKey, destination, message, createdAt, kind);
    }

    private NotificationOutbox(
            SupportRequest supportRequest,
            SupportService service,
            Caregiver caregiver,
            UUID deliveryKey,
            String destination,
            String message,
            Instant createdAt,
            NotificationKind kind
    ) {
        if ((supportRequest == null) == (service == null)) {
            throw new IllegalArgumentException("An outbox row belongs to a support request or a service");
        }
        if (service != null && caregiver == null) {
            throw new IllegalArgumentException("A service-closure notification requires a caregiver");
        }
        this.supportRequest = supportRequest;
        this.service = service;
        this.caregiver = caregiver;
        this.deliveryKey = deliveryKey;
        this.destination = destination;
        this.message = message;
        this.createdAt = createdAt;
        this.nextAttemptAt = createdAt;
        this.attempts = 0;
        this.status = OutboxStatus.PENDING;
        this.kind = kind;
    }

    /** Alerts a caregiver that a service they rely on has closed (US32). */
    public static NotificationOutbox serviceClosure(
            SupportService service,
            Caregiver caregiver,
            UUID deliveryKey,
            String destination,
            String message,
            Instant createdAt
    ) {
        return new NotificationOutbox(
                null, service, caregiver, deliveryKey, destination, message, createdAt,
                NotificationKind.SERVICE_CLOSURE);
    }

    public UUID getId() {
        return id;
    }

    public SupportRequest getSupportRequest() {
        return supportRequest;
    }

    public SupportService getService() {
        return service;
    }

    public Caregiver getCaregiver() {
        return caregiver;
    }

    public UUID getDeliveryKey() {
        return deliveryKey;
    }

    public String getDestination() {
        return destination;
    }

    public String getMessage() {
        return message;
    }

    public OutboxStatus getStatus() {
        return status;
    }

    public NotificationKind getKind() {
        return kind;
    }

    /** Stops a not-yet-delivered notification (e.g. a request cancelled before first delivery). */
    public void markCancelled() {
        if (status == OutboxStatus.PENDING) {
            this.status = OutboxStatus.CANCELLED;
        }
    }

    public int getAttempts() {
        return attempts;
    }

    public Instant getNextAttemptAt() {
        return nextAttemptAt;
    }

    public String getLastError() {
        return lastError;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getDeliveredAt() {
        return deliveredAt;
    }

    /**
     * Records one delivery attempt while keeping the row claimable. A crashed
     * worker therefore leaves a PENDING row that the next poll can retry; the
     * delivery ledger's unique key prevents that retry from duplicating the
     * notification.
     */
    public void startAttempt(Instant now) {
        if (status != OutboxStatus.PENDING || nextAttemptAt.isAfter(now)) {
            throw new IllegalStateException("Outbox row is not due for delivery");
        }
        this.attempts++;
    }

    public void markSent(Instant now) {
        this.status = OutboxStatus.SENT;
        this.deliveredAt = now;
        this.lastError = null;
    }

    public void markFailed(Instant now, long backoffMs, int maxAttempts, String error) {
        this.lastError = truncate(error);
        if (attempts >= maxAttempts) {
            this.status = OutboxStatus.PERMANENTLY_FAILED;
            this.nextAttemptAt = now;
            return;
        }

        int exponent = Math.min(Math.max(attempts - 1, 0), 5);
        long delay = Math.min(backoffMs << exponent, MAX_BACKOFF_MS);
        this.status = OutboxStatus.PENDING;
        this.nextAttemptAt = now.plusMillis(delay);
    }

    /**
     * Erases the address of a removed contact. A notification that was not sent yet is cancelled.
     *
     * @return whether a pending notification was cancelled
     */
    public boolean removeRecipient(Instant now) {
        this.destination = REMOVED_DESTINATION;
        if (status == OutboxStatus.SENT || status == OutboxStatus.PERMANENTLY_FAILED) {
            return false;
        }
        this.status = OutboxStatus.PERMANENTLY_FAILED;
        this.nextAttemptAt = now;
        this.lastError = "Contacto removido antes do envio";
        return true;
    }

    private String truncate(String error) {
        if (error == null || error.isBlank()) {
            return "Delivery failed without a provider error message";
        }
        return error.length() > 500 ? error.substring(0, 500) : error;
    }
}
