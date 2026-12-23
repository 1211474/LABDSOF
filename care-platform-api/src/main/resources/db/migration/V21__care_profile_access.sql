-- Family members a caregiver allows to view and edit their care profile (US26). The email is stored
-- in lowercase and has no foreign key to users: whether an account exists is never revealed.
CREATE TABLE care_profile_access_grants (
    id UUID PRIMARY KEY,
    caregiver_id UUID NOT NULL REFERENCES caregivers (id) ON DELETE CASCADE,
    email VARCHAR(320) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_care_profile_access_grants UNIQUE (caregiver_id, email)
);

CREATE INDEX idx_care_profile_access_grants_email ON care_profile_access_grants (email);
