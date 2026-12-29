-- US45: Volunteer profile registration and notification preferences.
-- Numbered V22 to avoid colliding with open PRs (#38 V18, #39 V19, #40 V20, #41 V21, #44 V18).
-- vetting_status defaults to PENDING until the team finalises the vetting policy in ADR-014.
CREATE TABLE volunteer_profiles (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE REFERENCES users (id),
    district VARCHAR(40) NOT NULL,
    notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    vetting_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE volunteer_profile_support_types (
    volunteer_profile_id UUID NOT NULL REFERENCES volunteer_profiles (id),
    support_type VARCHAR(40) NOT NULL,
    PRIMARY KEY (volunteer_profile_id, support_type)
);

CREATE INDEX idx_volunteer_profiles_eligibility
    ON volunteer_profiles (district, vetting_status, notifications_enabled);

-- Demo volunteer account, same demo password as V4 and V17. Replace credentials before deployment.
INSERT INTO users (id, email, password_hash, role, enabled)
VALUES ('00000000-0000-0000-0000-0000000000b1', 'ines@example.com',
        '$2a$10$5dtDmC59cXo1dfZXNYd.7.45eXRnmTe.EZO76JiPqlyr1q29KRrTm', 'VOLUNTEER', TRUE)
ON CONFLICT DO NOTHING;
