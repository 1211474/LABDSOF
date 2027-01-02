package pt.isep.careplatform.entity;

/** Fixed reasons a caregiver can report (US28). Deliberately no free text, so no PHI can be stored. */
public enum CommunityReportCategory {
    CLOSED,
    DIFFERENT_HOURS,
    NO_ANSWER,
    NO_CAPACITY
}
