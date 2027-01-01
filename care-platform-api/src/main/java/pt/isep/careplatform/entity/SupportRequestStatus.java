package pt.isep.careplatform.entity;

public enum SupportRequestStatus {
    CREATED,
    /** A volunteer request nobody has accepted yet (US46). */
    OPEN,
    NOTIFIED,
    NOTIFICATION_FAILED,
    ACCEPTED,
    DECLINED,
    CANCELLED,
    EXPIRED
}
