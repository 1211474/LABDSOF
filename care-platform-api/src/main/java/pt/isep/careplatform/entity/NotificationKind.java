package pt.isep.careplatform.entity;

/**
 * Distinguishes outbox rows that carry the initial support request from later lifecycle
 * notifications (such as cancellation), so delivering one never updates the wrong state.
 */
public enum NotificationKind {
    REQUEST_CREATED,
    REQUEST_CANCELLED
}
