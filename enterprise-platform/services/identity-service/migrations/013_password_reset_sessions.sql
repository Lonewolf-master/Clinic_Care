-- ClinicCare M9 — migration 013: password reset sessions for verified OTP flow (FR-IDN-XX, SRS-SEC-XX).
--
-- Stores short-lived session tokens issued after successful OTP verification.
-- These tokens authorize the final reset-password step and expire in 10 minutes (configurable via OTP_RESET_SESSION_TTL_SEC).
-- Linked to the original password_reset_tokens for audit traceability.

CREATE TABLE password_reset_sessions (
    session_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID         NOT NULL REFERENCES users (user_id),
    token_hash     VARCHAR(255) NOT NULL UNIQUE,
    reset_token_id UUID         NOT NULL REFERENCES password_reset_tokens (token_id),
    expires_at     TIMESTAMPTZ  NOT NULL,
    consumed_at    TIMESTAMPTZ,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_password_reset_sessions_user_active ON password_reset_sessions (user_id) WHERE consumed_at IS NULL;
CREATE INDEX idx_password_reset_sessions_hash ON password_reset_sessions (token_hash);
