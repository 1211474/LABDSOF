-- US46: caregivers can ask volunteers in their district for support. Existing requests target an
-- emergency contact, hence the CONTACT default. A null recipient_contact_id does not identify a
-- volunteer request, because a contact can be removed later (V22). The status column is VARCHAR(30),
-- so the new OPEN state needs no column type change.
ALTER TABLE support_requests ADD COLUMN audience VARCHAR(20) NOT NULL DEFAULT 'CONTACT';
ALTER TABLE support_requests ADD COLUMN district VARCHAR(40);
ALTER TABLE support_requests ADD COLUMN note VARCHAR(200);

-- Supports counting a caregiver's open volunteer requests.
CREATE INDEX idx_support_requests_open_volunteer
    ON support_requests (caregiver_id, audience, status, needed_at);
