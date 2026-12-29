package pt.isep.careplatform.entity;

/**
 * Coarse, non-sensitive categories of practical support a volunteer can offer.
 * Deliberately a closed enum rather than free text so no medical or clinical
 * claims can be stored.
 */
public enum VolunteerSupportType {
    COMPANIONSHIP,
    TRANSPORT,
    SHOPPING,
    PHARMACY_PICKUP,
    MEAL_PREPARATION,
    OTHER_NON_MEDICAL
}
