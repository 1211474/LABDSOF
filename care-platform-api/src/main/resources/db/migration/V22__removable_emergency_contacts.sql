-- A contact can be removed after receiving support requests. The requests stay in the caregiver's
-- history without it.
ALTER TABLE support_requests
    ALTER COLUMN recipient_contact_id DROP NOT NULL;

ALTER TABLE support_requests
    DROP CONSTRAINT support_requests_recipient_contact_id_fkey;

ALTER TABLE support_requests
    ADD CONSTRAINT support_requests_recipient_contact_id_fkey
        FOREIGN KEY (recipient_contact_id) REFERENCES emergency_contacts (id) ON DELETE SET NULL;
