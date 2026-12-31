package pt.isep.careplatform.entity;

public enum OutboxStatus {
    PENDING,
    PROCESSING,
    SENT,
    PERMANENTLY_FAILED,
    CANCELLED
}
