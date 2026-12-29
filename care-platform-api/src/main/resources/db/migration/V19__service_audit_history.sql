-- Append-only history of provider changes to service information (US25): one row per changed
-- field. service_id and actor_id deliberately have no foreign key, so the history outlives the
-- rows it refers to and never blocks their removal.
CREATE TABLE service_audit_entries (
    id UUID PRIMARY KEY,
    service_id UUID NOT NULL,
    actor_id UUID NOT NULL,
    actor_role VARCHAR(30) NOT NULL,
    actor_organisation VARCHAR(255),
    action VARCHAR(20) NOT NULL,
    field VARCHAR(40),
    old_value VARCHAR(255),
    new_value VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_service_audit_entries_service ON service_audit_entries (service_id, created_at);

CREATE FUNCTION reject_service_audit_change() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'service_audit_entries is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER service_audit_entries_append_only
    BEFORE UPDATE OR DELETE ON service_audit_entries
    FOR EACH ROW EXECUTE FUNCTION reject_service_audit_change();

CREATE TRIGGER service_audit_entries_no_truncate
    BEFORE TRUNCATE ON service_audit_entries
    FOR EACH STATEMENT EXECUTE FUNCTION reject_service_audit_change();
