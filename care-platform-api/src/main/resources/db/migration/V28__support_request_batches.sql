CREATE TABLE support_request_batches (
    id UUID PRIMARY KEY,
    caregiver_id UUID NOT NULL REFERENCES caregivers (id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

ALTER TABLE support_requests
    ADD COLUMN request_batch_id UUID REFERENCES support_request_batches (id) ON DELETE SET NULL;

CREATE INDEX idx_support_requests_batch ON support_requests (request_batch_id, id);
