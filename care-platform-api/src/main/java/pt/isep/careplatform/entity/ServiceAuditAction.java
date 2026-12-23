package pt.isep.careplatform.entity;

public enum ServiceAuditAction {
    UPDATE,
    /** A value that existed before was cleared. */
    REMOVE,
    /** The provider saved without changing any value, which still renews the information. */
    CONFIRM
}
