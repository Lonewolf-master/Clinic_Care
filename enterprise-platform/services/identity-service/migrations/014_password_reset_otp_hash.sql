-- ClinicCare M9 — password reset OTP hash storage
-- Store only a SHA-256 hash of the 6-digit OTP; never persist plaintext codes.

ALTER TABLE password_reset_tokens
  ADD COLUMN IF NOT EXISTS otp_hash VARCHAR(64);
