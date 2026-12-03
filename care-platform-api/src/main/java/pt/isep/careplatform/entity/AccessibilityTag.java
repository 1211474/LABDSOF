package pt.isep.careplatform.entity;

/**
 * Coarse, non-sensitive accessibility needs. Deliberately a closed enum
 * rather than free text, so care recipients can never carry a diagnosis
 * or other medical detail.
 */
public enum AccessibilityTag {
    WHEELCHAIR_ACCESSIBLE,
    HEARING_ASSISTANCE,
    VISUAL_ASSISTANCE,
    MOBILITY_ASSISTANCE,
    COGNITIVE_ASSISTANCE
}
