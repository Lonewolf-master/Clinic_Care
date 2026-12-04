-- ClinicCare M9 — migration 003: append-only audit log (FR-IDN-03, SRS-SEC-10, data-integrity.md §1).
-- Deviation from database-schema.md: correlation_id is VARCHAR(100), not UUID, because the
-- gateway and sibling services may send non-UUID correlation ids; rejecting them would lose audit rows.

CREATE TABLE audit_logs (
    audit_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    user_id        UUID          NOT NULL,   -- actor, or the system sentinel 00000000-0000-0000-0000-000000000000
    role           VARCHAR(30)   NOT NULL,   -- role at the time of the action, or SYSTEM / UNKNOWN
    action         VARCHAR(100)  NOT NULL,
    resource_type  VARCHAR(50)   NOT NULL,
    resource_id    UUID,
    source_ip      VARCHAR(45)   NOT NULL,
    outcome        audit_outcome NOT NULL,
    details        JSONB,
    correlation_id VARCHAR(100)
);

CREATE INDEX idx_audit_timestamp ON audit_logs (timestamp DESC);
CREATE INDEX idx_audit_user_time ON audit_logs (user_id, timestamp DESC);
CREATE INDEX idx_audit_resource  ON audit_logs (resource_type, resource_id, timestamp DESC);

-- Immutability layer 3 of 3 (API has no update/delete routes; DB grants are INSERT/SELECT only in production).
CREATE FUNCTION prevent_audit_mutation() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Audit log entries are append-only and cannot be modified or deleted (SRS-SEC-10)';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

-- TRUNCATE bypasses row triggers, so block it too.
CREATE TRIGGER trg_audit_logs_no_truncate
    BEFORE TRUNCATE ON audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_audit_mutation();
