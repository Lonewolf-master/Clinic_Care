-- ClinicCare M9 — migration 002: users and refresh tokens (data-model.md §1, §3; data-integrity.md §2–4).

CREATE TABLE users (
    user_id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username             VARCHAR(50)  NOT NULL UNIQUE,
    password_hash        VARCHAR(255) NOT NULL,
    role                 user_role    NOT NULL,
    full_name            VARCHAR(200) NOT NULL,
    email                VARCHAR(255),
    is_active            BOOLEAN      NOT NULL DEFAULT TRUE,
    mfa_enabled          BOOLEAN      NOT NULL DEFAULT FALSE,
    mfa_secret_encrypted TEXT,
    failed_login_count   INTEGER      NOT NULL DEFAULT 0 CHECK (failed_login_count BETWEEN 0 AND 5),
    locked_at            TIMESTAMPTZ,
    must_change_password BOOLEAN      NOT NULL DEFAULT FALSE,
    last_login_at        TIMESTAMPTZ,
    created_by           UUID,         -- NULL only for the bootstrap admin
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_username_format CHECK (username ~ '^[a-z0-9_]{4,50}$'),
    CONSTRAINT chk_full_name_not_blank CHECK (btrim(full_name) <> '')
);

CREATE INDEX idx_users_role_active ON users (role, is_active);

CREATE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Refresh tokens are opaque random values; only their SHA-256 hash is stored.
-- A rotation keeps the session's original absolute expiry (8 h from login, SRS-SEC-01) and
-- records which token replaced this one, so reuse of a rotated token can be detected.
CREATE TABLE refresh_tokens (
    token_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID         NOT NULL REFERENCES users (user_id),
    token_hash   VARCHAR(255) NOT NULL UNIQUE,
    expires_at   TIMESTAMPTZ  NOT NULL,
    revoked_at   TIMESTAMPTZ,
    revoke_reason VARCHAR(30),
    replaced_by  UUID REFERENCES refresh_tokens (token_id),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user_active ON refresh_tokens (user_id) WHERE revoked_at IS NULL;
