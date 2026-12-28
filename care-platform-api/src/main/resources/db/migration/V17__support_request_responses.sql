-- Links a contact to the support member account that may answer requests sent to them (US21).
ALTER TABLE emergency_contacts ADD COLUMN email VARCHAR(320);
CREATE INDEX idx_emergency_contacts_email ON emergency_contacts (LOWER(email));

ALTER TABLE support_requests ADD COLUMN responded_by_user_id UUID REFERENCES users (id);
ALTER TABLE support_requests ADD COLUMN responded_at TIMESTAMP WITH TIME ZONE;

-- Demo support member, same demo password as V4. Replace these credentials before deployment.
INSERT INTO users (id, email, password_hash, role, enabled)
VALUES ('00000000-0000-0000-0000-0000000000a1', 'rui@example.com',
        '$2a$10$5dtDmC59cXo1dfZXNYd.7.45eXRnmTe.EZO76JiPqlyr1q29KRrTm', 'SUPPORT_MEMBER', TRUE)
ON CONFLICT DO NOTHING;
