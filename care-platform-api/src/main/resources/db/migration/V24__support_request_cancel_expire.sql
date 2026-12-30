-- US50: cancel and expire support requests. Status columns are VARCHAR(30), so the new
-- CANCELLED/EXPIRED request states and CANCELLED outbox state need no column type change.
-- kind separates initial request notifications from cancellation notifications for the same request.
ALTER TABLE notification_outbox ADD COLUMN kind VARCHAR(30) NOT NULL DEFAULT 'REQUEST_CREATED';

CREATE INDEX idx_notification_outbox_request_kind ON notification_outbox (support_request_id, kind);
CREATE INDEX idx_support_requests_expiry ON support_requests (status, needed_at);
