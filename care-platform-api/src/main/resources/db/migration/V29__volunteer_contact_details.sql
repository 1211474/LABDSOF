-- US49: a caregiver and the volunteer who accepts their request exchange name and phone. Existing
-- profiles have neither, so both stay null until the volunteer fills them in; a volunteer cannot
-- accept a request before that.
ALTER TABLE volunteer_profiles ADD COLUMN display_name VARCHAR(120);
ALTER TABLE volunteer_profiles ADD COLUMN phone_number VARCHAR(40);
