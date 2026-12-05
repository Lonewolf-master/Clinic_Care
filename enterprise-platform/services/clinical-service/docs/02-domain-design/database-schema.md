# Database Schema — Clinical/EMR Service (M3)

> Database: `clinical_db` (PostgreSQL)  
> Migration tool: Flyway  
> Version prefix: V003.xxx

---

## V003.001 — Core Clinical Tables

```sql
-- ============================================================
-- V003.001__create_encounter.sql
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Encounter
CREATE TABLE encounter (
    encounter_id       UUID         NOT NULL DEFAULT gen_random_uuid(),
    patient_id         UUID         NOT NULL,
    doctor_id          UUID         NOT NULL,
    appointment_id     UUID,
    encounter_type     VARCHAR(20)  NOT NULL DEFAULT 'OPD'
                           CHECK (encounter_type IN ('OPD','ANC','EMERGENCY','FOLLOW_UP','PROCEDURE')),
    status             VARCHAR(20)  NOT NULL DEFAULT 'OPEN'
                           CHECK (status IN ('OPEN','FINALIZED')),
    started_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    finalized_at       TIMESTAMPTZ,
    finalized_by       UUID,
    -- SOAP notes (PHI — encrypted at application layer before storage)
    soap_subjective    TEXT,
    soap_objective     TEXT,
    soap_assessment    TEXT,
    soap_plan          TEXT,
    -- Constraints
    CONSTRAINT pk_encounter PRIMARY KEY (encounter_id),
    CONSTRAINT chk_soap_subj_len   CHECK (char_length(soap_subjective) <= 4000),
    CONSTRAINT chk_soap_obj_len    CHECK (char_length(soap_objective)  <= 4000),
    CONSTRAINT chk_soap_assess_len CHECK (char_length(soap_assessment) <= 4000),
    CONSTRAINT chk_soap_plan_len   CHECK (char_length(soap_plan)       <= 4000),
    CONSTRAINT chk_finalized_consistency
        CHECK (
            (status = 'FINALIZED' AND finalized_at IS NOT NULL AND finalized_by IS NOT NULL)
            OR
            (status = 'OPEN')
        )
);

-- Immutability trigger: prevent SOAP edits on FINALIZED encounters
CREATE OR REPLACE FUNCTION enforce_finalized_lock()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.status = 'FINALIZED' AND (
        NEW.soap_subjective IS DISTINCT FROM OLD.soap_subjective OR
        NEW.soap_objective  IS DISTINCT FROM OLD.soap_objective  OR
        NEW.soap_assessment IS DISTINCT FROM OLD.soap_assessment OR
        NEW.soap_plan       IS DISTINCT FROM OLD.soap_plan
    ) THEN
        RAISE EXCEPTION 'ENCOUNTER_FINALIZED: SOAP notes cannot be modified on a finalized encounter';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_encounter_finalized_lock
BEFORE UPDATE ON encounter
FOR EACH ROW EXECUTE FUNCTION enforce_finalized_lock();

CREATE INDEX idx_encounter_patient  ON encounter (patient_id);
CREATE INDEX idx_encounter_doctor   ON encounter (doctor_id);
CREATE INDEX idx_encounter_status   ON encounter (status);
CREATE INDEX idx_encounter_started  ON encounter (started_at DESC);
```

---

## V003.002 — Vital Signs

```sql
-- ============================================================
-- V003.002__create_vital_signs.sql
-- ============================================================

CREATE TABLE vital_signs (
    vital_signs_id    UUID         NOT NULL DEFAULT gen_random_uuid(),
    encounter_id      UUID         NOT NULL,
    temperature       NUMERIC(5,2),              -- °C
    bp_systolic       SMALLINT,                  -- mmHg
    bp_diastolic      SMALLINT,                  -- mmHg
    pulse_rate        SMALLINT,                  -- bpm
    respiratory_rate  SMALLINT,                  -- breaths/min
    o2_saturation     NUMERIC(5,2),              -- %
    weight_kg         NUMERIC(6,2),              -- kg
    height_cm         NUMERIC(6,2),              -- cm
    bmi               NUMERIC(6,2)
                          GENERATED ALWAYS AS (
                              CASE WHEN height_cm > 0
                                   THEN ROUND(weight_kg / POWER(height_cm / 100.0, 2), 2)
                                   ELSE NULL END
                          ) STORED,
    recorded_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    recorded_by       UUID         NOT NULL,
    CONSTRAINT pk_vital_signs PRIMARY KEY (vital_signs_id),
    CONSTRAINT fk_vs_encounter FOREIGN KEY (encounter_id)
        REFERENCES encounter (encounter_id) ON DELETE RESTRICT
);

CREATE INDEX idx_vs_encounter ON vital_signs (encounter_id);
```

---

## V003.003 — Diagnoses

```sql
-- ============================================================
-- V003.003__create_diagnosis.sql
-- ============================================================

CREATE TABLE diagnosis (
    diagnosis_id      UUID         NOT NULL DEFAULT gen_random_uuid(),
    encounter_id      UUID         NOT NULL,
    icd10_code        VARCHAR(10)  NOT NULL,
    icd10_description VARCHAR(255) NOT NULL,
    is_primary        BOOLEAN      NOT NULL DEFAULT FALSE,
    recorded_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    recorded_by       UUID         NOT NULL,
    CONSTRAINT pk_diagnosis PRIMARY KEY (diagnosis_id),
    CONSTRAINT fk_diag_encounter FOREIGN KEY (encounter_id)
        REFERENCES encounter (encounter_id) ON DELETE RESTRICT
);

-- Enforce exactly one primary diagnosis per encounter
CREATE UNIQUE INDEX uix_one_primary_diagnosis
    ON diagnosis (encounter_id)
    WHERE is_primary = TRUE;

CREATE INDEX idx_diag_encounter ON diagnosis (encounter_id);
```

---

## V003.004 — Prescriptions

```sql
-- ============================================================
-- V003.004__create_prescription.sql
-- ============================================================

CREATE TABLE prescription (
    prescription_id  UUID        NOT NULL DEFAULT gen_random_uuid(),
    encounter_id     UUID        NOT NULL,
    patient_id       UUID        NOT NULL,
    prescribed_by    UUID        NOT NULL,
    prescribed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    items            JSONB       NOT NULL DEFAULT '[]',
    status           VARCHAR(30) NOT NULL DEFAULT 'PENDING'
                         CHECK (status IN ('PENDING','DISPENSED','PARTIALLY_DISPENSED','CANCELLED')),
    CONSTRAINT pk_prescription PRIMARY KEY (prescription_id),
    CONSTRAINT fk_presc_encounter FOREIGN KEY (encounter_id)
        REFERENCES encounter (encounter_id) ON DELETE RESTRICT,
    CONSTRAINT chk_items_not_empty CHECK (jsonb_array_length(items) > 0)
);

CREATE INDEX idx_presc_encounter ON prescription (encounter_id);
CREATE INDEX idx_presc_patient   ON prescription (patient_id);
CREATE INDEX idx_presc_status    ON prescription (status);
```

---

## V003.005 — Lab Requests

```sql
-- ============================================================
-- V003.005__create_lab_request.sql
-- ============================================================

CREATE TABLE lab_request (
    lab_request_id  UUID         NOT NULL DEFAULT gen_random_uuid(),
    encounter_id    UUID         NOT NULL,
    patient_id      UUID         NOT NULL,
    requested_by    UUID         NOT NULL,
    requested_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    test_name       VARCHAR(255) NOT NULL,
    clinical_notes  TEXT,
    status          VARCHAR(30)  NOT NULL DEFAULT 'PENDING',
    CONSTRAINT pk_lab_request PRIMARY KEY (lab_request_id),
    CONSTRAINT fk_lab_encounter FOREIGN KEY (encounter_id)
        REFERENCES encounter (encounter_id) ON DELETE RESTRICT
);

CREATE INDEX idx_lab_encounter ON lab_request (encounter_id);
CREATE INDEX idx_lab_patient   ON lab_request (patient_id);
```

---

## V003.006 — Referrals

```sql
-- ============================================================
-- V003.006__create_referral.sql
-- ============================================================

CREATE TABLE referral (
    referral_id   UUID         NOT NULL DEFAULT gen_random_uuid(),
    encounter_id  UUID         NOT NULL,
    referred_to   VARCHAR(255) NOT NULL,
    reason        TEXT         NOT NULL,
    urgency       VARCHAR(20)  NOT NULL DEFAULT 'ROUTINE'
                      CHECK (urgency IN ('ROUTINE','URGENT','EMERGENCY')),
    notes         TEXT,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by    UUID         NOT NULL,
    CONSTRAINT pk_referral PRIMARY KEY (referral_id),
    CONSTRAINT fk_ref_encounter FOREIGN KEY (encounter_id)
        REFERENCES encounter (encounter_id) ON DELETE RESTRICT
);

CREATE INDEX idx_ref_encounter ON referral (encounter_id);
```

---

## V003.007 — Grants

```sql
-- ============================================================
-- V003.007__grants.sql
-- ============================================================

GRANT SELECT, INSERT, UPDATE ON encounter    TO clinical_app;
GRANT SELECT, INSERT         ON vital_signs  TO clinical_app;
GRANT SELECT, INSERT         ON diagnosis    TO clinical_app;
GRANT SELECT, INSERT         ON prescription TO clinical_app;
GRANT SELECT, INSERT         ON lab_request  TO clinical_app;
GRANT SELECT, INSERT         ON referral     TO clinical_app;
-- Note: prescription and lab_request status updates come from
-- Pharmacy/Lab services via dedicated update endpoints only.
```
