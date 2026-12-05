-- ClinicCare M4 — migration 001: test catalogue (FR-LAB-06; database-schema.md V004.001).
--
-- Deviations, recorded in docs/implementation-status.md:
--   * created unqualified in the service schema (laboratory_svc, set by the migrator), not "lab_db.";
--   * test_code is unique among ACTIVE entries only (the partial index). The spec also declares a full
--     UNIQUE (test_code), which would contradict "inactive entries preserve historical codes";
--   * codes are stored upper-case; created_by / updated_by added.
-- Forward-only: new table.

CREATE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE test_catalogue (
    test_id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    test_code            VARCHAR(20)   NOT NULL CHECK (test_code ~ '^[A-Z0-9_-]{1,20}$'),
    test_name            VARCHAR(200)  NOT NULL CHECK (btrim(test_name) <> ''),
    specimen_type        VARCHAR(100)  NOT NULL CHECK (btrim(specimen_type) <> ''),
    turnaround_time_min  INTEGER       CHECK (turnaround_time_min > 0),
    ref_range_low        NUMERIC(10,4),
    ref_range_high       NUMERIC(10,4),
    ref_range_unit       VARCHAR(50),
    ref_range_by_sex     BOOLEAN       NOT NULL DEFAULT FALSE,
    ref_range_by_age     BOOLEAN       NOT NULL DEFAULT FALSE,
    is_active            BOOLEAN       NOT NULL DEFAULT TRUE,
    created_by           UUID          NOT NULL,
    updated_by           UUID,
    created_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_ref_range_order CHECK (ref_range_low IS NULL OR ref_range_high IS NULL OR ref_range_low < ref_range_high)
);

CREATE UNIQUE INDEX uix_test_catalogue_active_code ON test_catalogue (test_code) WHERE is_active;
CREATE INDEX idx_test_catalogue_name ON test_catalogue (LOWER(test_name));

CREATE TRIGGER trg_test_catalogue_updated_at BEFORE UPDATE ON test_catalogue FOR EACH ROW EXECUTE FUNCTION set_updated_at();
