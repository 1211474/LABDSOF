package pt.isep.careplatform.dto;

/**
 * The published information a provider may remove (US24). The telephone is deliberately absent:
 * every service must keep a way to be contacted, so it can only be corrected.
 */
public enum RemovableServiceField {
    STATUS,
    OPERATING_HOURS,
    OFFICIAL_NOTICE,
    ACCESSIBILITY_TAGS
}
