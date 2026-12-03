package pt.isep.careplatform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/**
 * Durable idempotency ledger: one row per delivery key means the notification
 * has been handed off exactly once, even if the outbox row is retried.
 */
@Entity
@Table(name = "notification_deliveries")
public class NotificationDelivery {

    @Id
    @Column(name = "delivery_key")
    private UUID deliveryKey;

    @Column(name = "delivered_at", nullable = false)
    private Instant deliveredAt;

    protected NotificationDelivery() {
    }

    public NotificationDelivery(UUID deliveryKey, Instant deliveredAt) {
        this.deliveryKey = deliveryKey;
        this.deliveredAt = deliveredAt;
    }

    public UUID getDeliveryKey() {
        return deliveryKey;
    }

    public Instant getDeliveredAt() {
        return deliveredAt;
    }
}
