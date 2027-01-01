-- US32: notify caregivers when a service they rely on closes.
-- The same transactional outbox carries support-request notifications (support_request_id) and
-- service-closure notifications (service_id + caregiver_id). A row must always identify a recipient.
ALTER TABLE notification_outbox ALTER COLUMN support_request_id DROP NOT NULL;
ALTER TABLE notification_outbox ADD COLUMN service_id UUID REFERENCES support_services (id);
ALTER TABLE notification_outbox ADD COLUMN caregiver_id UUID REFERENCES caregivers (id);
ALTER TABLE notification_outbox ADD CONSTRAINT chk_notification_outbox_recipient
    CHECK (support_request_id IS NOT NULL OR (service_id IS NOT NULL AND caregiver_id IS NOT NULL));

CREATE INDEX idx_notification_outbox_service_caregiver_kind
    ON notification_outbox (service_id, caregiver_id, kind);
CREATE INDEX idx_notification_outbox_caregiver_kind
    ON notification_outbox (caregiver_id, kind, created_at);

CREATE TABLE caregiver_relied_services (
    id UUID PRIMARY KEY,
    caregiver_id UUID NOT NULL REFERENCES caregivers (id),
    service_id UUID NOT NULL REFERENCES support_services (id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_caregiver_relied_services UNIQUE (caregiver_id, service_id)
);

CREATE INDEX idx_caregiver_relied_services_service ON caregiver_relied_services (service_id);
