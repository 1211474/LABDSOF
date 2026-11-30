CREATE TABLE support_requests (
    id UUID PRIMARY KEY,
    caregiver_id UUID NOT NULL REFERENCES caregivers (id),
    recipient_contact_id UUID NOT NULL REFERENCES emergency_contacts (id),
    task_category VARCHAR(40) NOT NULL,
    coarse_location VARCHAR(120) NOT NULL,
    needed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(30) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE notification_outbox (
    id UUID PRIMARY KEY,
    support_request_id UUID NOT NULL REFERENCES support_requests (id),
    delivery_key UUID NOT NULL UNIQUE,
    destination VARCHAR(120) NOT NULL,
    message VARCHAR(500) NOT NULL,
    status VARCHAR(30) NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMP WITH TIME ZONE NOT NULL,
    last_error VARCHAR(500),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    delivered_at TIMESTAMP WITH TIME ZONE,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_notification_outbox_due ON notification_outbox (status, next_attempt_at);

CREATE TABLE notification_deliveries (
    delivery_key UUID PRIMARY KEY,
    delivered_at TIMESTAMP WITH TIME ZONE NOT NULL
);
