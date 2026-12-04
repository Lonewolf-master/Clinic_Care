-- ClinicCare M9 — migration 005: Admin TOTP MFA state (FR-IDN-04; method still pending OD-02).
-- Additive and nullable: safe to apply before the code that uses it. Recovery: the columns can be
-- left in place; dropping them would only lose enrolments.
--   mfa_enrolled_at  set when the first code from a newly set-up authenticator is verified.
--   mfa_last_step    TOTP time step of the last accepted code, so a code cannot be used twice.

ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_enrolled_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_last_step   BIGINT;
