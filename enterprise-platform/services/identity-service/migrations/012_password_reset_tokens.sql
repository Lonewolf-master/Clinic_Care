-- ClinicCare M9 — migration 012: password reset tokens for forgot-password flow (FR-IDN-XX, SRS-SEC-XX).
--
-- Stores OTP tokens for password reset requests. Each token is single-use, expires in 2 minutes (configurable via OTP_TTL_SEC),
-- and tracks delivery method (EMAIL/SMS), masked destination, and verification attempts.
-- Resend limit is configurable via OTP_MAX_RESENDS (default 3).
-- Table uses UUID primary key; token_hash is SHA-256 of the client-facing resetToken.
-- The reset_token column stores the client-facing JWT (for stateless verification), token_hash is for DB lookup.

CREATE TABLE password_reset_tokens (
    token_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID         NOT NULL REFERENCES users (user_id),
    token_hash        VARCHAR(255) NOT NULL UNIQUE,
    delivery_method   VARCHAR(10)  NOT NULL CHECK (delivery_method IN ('EMAIL', 'SMS')),
    destination       VARCHAR(255) NOT NULL,          -- full email or phone for delivery
    masked_destination VARCHAR(255) NOT NULL,         -- e.g., n***@example.org, +237 6** *** **01
    expires_at        TIMESTAMPTZ  NOT NULL,
    consumed_at       TIMESTAMPTZ,
    attempts          INTEGER      NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
    resends           INTEGER      NOT NULL DEFAULT 0 CHECK (resends BETWEEN 0 AND 10),
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_password_reset_tokens_user_active ON password_reset_tokens (user_id) WHERE consumed_at IS NULL;
CREATE INDEX idx_password_reset_tokens_hash ON password_reset_tokens (token_hash);
