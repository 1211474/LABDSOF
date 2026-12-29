package pt.isep.careplatform.entity;

/**
 * Vetting lifecycle state for volunteer accounts. Defaults to PENDING until
 * the team finalises the vetting process defined in ADR-014.
 */
public enum VolunteerVettingStatus {
    PENDING,
    APPROVED,
    REJECTED
}
