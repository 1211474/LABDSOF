package pt.isep.careplatform.entity;

/**
 * Coarse, non-sensitive categories of practical help. Deliberately excludes
 * medical or clinical details so no PHI is stored or transmitted.
 */
public enum SupportTaskCategory {
    PHARMACY_PICKUP,
    MEAL_PREPARATION,
    COMPANIONSHIP,
    TRANSPORT,
    SHOPPING,
    OTHER_NON_MEDICAL
}
