-- Caregivers warn others about a problem with a service (US28). Each caregiver has at most one
-- report per service, so a new one replaces it and counting rows counts people. There is no free
-- text, so no health or personal details can be stored.
CREATE TABLE community_reports (
    id UUID PRIMARY KEY,
    service_id UUID NOT NULL REFERENCES support_services (id) ON DELETE CASCADE,
    reporter_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    category VARCHAR(30) NOT NULL,
    reported_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_community_reports_service_reporter UNIQUE (service_id, reporter_id)
);

CREATE INDEX idx_community_reports_reporter ON community_reports (reporter_id);
