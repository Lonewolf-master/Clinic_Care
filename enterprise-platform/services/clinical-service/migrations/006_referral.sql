-- ClinicCare M3 — migration 006: referrals (FR-CLN-07). reason and notes are PHI ciphertext.
CREATE TABLE referral (
  referral_id   UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id  UUID          NOT NULL REFERENCES encounter (encounter_id) ON DELETE RESTRICT,
  referred_to   VARCHAR(255)  NOT NULL,
  reason        TEXT          NOT NULL,
  urgency       VARCHAR(20)   NOT NULL DEFAULT 'ROUTINE' CHECK (urgency IN ('ROUTINE', 'URGENT', 'EMERGENCY')),
  notes         TEXT,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  created_by    UUID          NOT NULL
);

CREATE INDEX idx_ref_encounter ON referral (encounter_id, created_at);
CREATE TRIGGER trg_ref_open BEFORE INSERT OR UPDATE OR DELETE ON referral FOR EACH ROW EXECUTE FUNCTION enforce_encounter_open();
