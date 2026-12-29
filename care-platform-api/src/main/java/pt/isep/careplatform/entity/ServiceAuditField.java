package pt.isep.careplatform.entity;

public enum ServiceAuditField {
    STATUS(true),
    OPERATING_HOURS(true),
    /** Longer free text: the audit records that it changed, never what it said. */
    OFFICIAL_NOTICE(false),
    ACCESSIBILITY_TAGS(true),
    VALID_UNTIL(true),
    CONTACT_PHONE(true);

    private final boolean valueRecorded;

    ServiceAuditField(boolean valueRecorded) {
        this.valueRecorded = valueRecorded;
    }

    public boolean isValueRecorded() {
        return valueRecorded;
    }
}
