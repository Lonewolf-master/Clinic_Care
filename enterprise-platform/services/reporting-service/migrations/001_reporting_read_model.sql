BEGIN;

CREATE TABLE reporting_event_inbox (
    event_id UUID PRIMARY KEY,
    event_type TEXT NOT NULL,
    producer_service TEXT NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    correlation_id TEXT NOT NULL,
    payload_hash CHAR(64) NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$')
);

CREATE INDEX reporting_event_inbox_processed_idx
    ON reporting_event_inbox (processed_at DESC);

CREATE TABLE daily_patient_registration_facts (
    source_event_id UUID PRIMARY KEY REFERENCES reporting_event_inbox(event_id),
    report_date DATE NOT NULL,
    sex TEXT NOT NULL CHECK (sex IN ('FEMALE', 'MALE', 'OTHER', 'UNKNOWN')),
    age_cohort TEXT NOT NULL CHECK (age_cohort IN ('<1', '1-4', '5-14', '15-24', '25-49', '50+', 'UNKNOWN'))
);

CREATE INDEX patient_registration_report_date_idx
    ON daily_patient_registration_facts (report_date, sex, age_cohort);

CREATE TABLE daily_clinical_facts (
    source_event_id UUID PRIMARY KEY REFERENCES reporting_event_inbox(event_id),
    source_encounter_id TEXT NOT NULL UNIQUE,
    report_date DATE NOT NULL,
    encounter_type TEXT NOT NULL CHECK (encounter_type IN ('OPD', 'ANC', 'EMERGENCY', 'FOLLOW_UP')),
    sex TEXT NOT NULL CHECK (sex IN ('FEMALE', 'MALE', 'OTHER', 'UNKNOWN')),
    age_cohort TEXT NOT NULL CHECK (age_cohort IN ('<1', '1-4', '5-14', '15-24', '25-49', '50+', 'UNKNOWN')),
    icd10_codes TEXT[] NOT NULL DEFAULT '{}',
    wait_time_minutes INTEGER CHECK (wait_time_minutes BETWEEN 0 AND 1440),
    consultation_duration_minutes INTEGER CHECK (consultation_duration_minutes BETWEEN 0 AND 1440)
);

CREATE INDEX clinical_report_date_idx
    ON daily_clinical_facts (report_date, encounter_type, sex, age_cohort);

CREATE INDEX clinical_icd10_codes_idx
    ON daily_clinical_facts USING GIN (icd10_codes);

CREATE TABLE daily_lab_facts (
    source_event_id UUID PRIMARY KEY REFERENCES reporting_event_inbox(event_id),
    source_test_id TEXT NOT NULL UNIQUE,
    report_date DATE NOT NULL,
    test_type TEXT NOT NULL,
    is_abnormal BOOLEAN NOT NULL,
    tat_minutes INTEGER NOT NULL CHECK (tat_minutes BETWEEN 0 AND 44640)
);

CREATE INDEX lab_report_date_idx
    ON daily_lab_facts (report_date, test_type);

CREATE TABLE daily_pharmacy_facts (
    source_event_id UUID PRIMARY KEY REFERENCES reporting_event_inbox(event_id),
    source_dispense_id TEXT NOT NULL UNIQUE,
    report_date DATE NOT NULL,
    medication_code TEXT NOT NULL,
    medication_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE INDEX pharmacy_report_date_idx
    ON daily_pharmacy_facts (report_date, medication_code);

CREATE TABLE daily_revenue_facts (
    source_event_id UUID PRIMARY KEY REFERENCES reporting_event_inbox(event_id),
    source_payment_id TEXT NOT NULL UNIQUE,
    report_date DATE NOT NULL,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH_XAF', 'MTN_MOMO', 'ORANGE_MONEY', 'INSURANCE_CORPORATE')),
    amount_xaf NUMERIC(18, 0) NOT NULL CHECK (amount_xaf > 0)
);

CREATE INDEX revenue_report_date_idx
    ON daily_revenue_facts (report_date, payment_method);

CREATE FUNCTION prevent_reporting_fact_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Reporting projection facts are append-only';
END;
$$;

CREATE TRIGGER reporting_event_inbox_immutable
    BEFORE UPDATE OR DELETE ON reporting_event_inbox
    FOR EACH ROW EXECUTE FUNCTION prevent_reporting_fact_mutation();

CREATE TRIGGER patient_registration_facts_immutable
    BEFORE UPDATE OR DELETE ON daily_patient_registration_facts
    FOR EACH ROW EXECUTE FUNCTION prevent_reporting_fact_mutation();

CREATE TRIGGER clinical_facts_immutable
    BEFORE UPDATE OR DELETE ON daily_clinical_facts
    FOR EACH ROW EXECUTE FUNCTION prevent_reporting_fact_mutation();

CREATE TRIGGER lab_facts_immutable
    BEFORE UPDATE OR DELETE ON daily_lab_facts
    FOR EACH ROW EXECUTE FUNCTION prevent_reporting_fact_mutation();

CREATE TRIGGER pharmacy_facts_immutable
    BEFORE UPDATE OR DELETE ON daily_pharmacy_facts
    FOR EACH ROW EXECUTE FUNCTION prevent_reporting_fact_mutation();

CREATE TRIGGER revenue_facts_immutable
    BEFORE UPDATE OR DELETE ON daily_revenue_facts
    FOR EACH ROW EXECUTE FUNCTION prevent_reporting_fact_mutation();

CREATE TABLE report_export_logs (
    export_id UUID PRIMARY KEY,
    user_id TEXT NOT NULL,
    report_type TEXT NOT NULL,
    filters JSONB NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('CSV', 'PDF', 'XLSX')),
    language TEXT NOT NULL CHECK (language IN ('EN', 'FR')),
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    correlation_id TEXT NOT NULL
);

CREATE INDEX report_export_logs_generated_idx
    ON report_export_logs (generated_at DESC);

CREATE TABLE report_generation_logs (
    generation_id UUID PRIMARY KEY,
    user_id TEXT NOT NULL,
    report_type TEXT NOT NULL,
    filters JSONB NOT NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    correlation_id TEXT NOT NULL
);

CREATE INDEX report_generation_logs_generated_idx
    ON report_generation_logs (generated_at DESC);

CREATE FUNCTION prevent_report_audit_log_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'report audit records are immutable';
END;
$$;

CREATE TRIGGER report_export_logs_immutable
    BEFORE UPDATE OR DELETE ON report_export_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_report_audit_log_mutation();

CREATE TRIGGER report_generation_logs_immutable
    BEFORE UPDATE OR DELETE ON report_generation_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_report_audit_log_mutation();

COMMIT;
