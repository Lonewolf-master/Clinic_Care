# PostgreSQL Physical Schema (`identity_svc`)

Per `OD-03`, PostgreSQL is the recommended database engine. All M9 objects live in private schema **`identity_svc`**.

```sql
CREATE SCHEMA IF NOT EXISTS identity_svc;

CREATE TYPE identity_svc.user_role AS ENUM (
    'DOCTOR',
    'NURSE',
    'LABORATORY',
    'PHARMACY',
    'CASHIER',
    'ADMIN'
);

CREATE TYPE identity_svc.audit_outcome AS ENUM (
    'SUCCESS',
    'FAILURE',
    'DENIED'
);

-- 1. Users (SRS §8.2)
CREATE TABLE identity_svc.users (
    user_id              UUID PRIMARY KEY,
    username             VARCHAR(50) NOT NULL UNIQUE,
    password_hash        VARCHAR(255) NOT NULL,
    role                 identity_svc.user_role NOT NULL,
    full_name            VARCHAR(200) NOT NULL,
    email                VARCHAR(255),
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    mfa_enabled          BOOLEAN NOT NULL DEFAULT FALSE,
    mfa_secret_encrypted TEXT,
    failed_login_count   INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_count BETWEEN 0 AND 5),
    locked_at            TIMESTAMPTZ,
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at        TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_username_format CHECK (username ~ '^[a-z0-9_]{4,50}$')
);

CREATE INDEX idx_users_role_active ON identity_svc.users (role, is_active);

-- 2. Refresh Tokens (hashed at rest)
CREATE TABLE identity_svc.refresh_tokens (
    token_id    UUID PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES identity_svc.users(user_id),
    token_hash  VARCHAR(255) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    revoked_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user_active
    ON identity_svc.refresh_tokens (user_id)
    WHERE revoked_at IS NULL;

-- 3. Append-Only Audit Log (SRS §8.10, FR-IDN-03, SRS-SEC-10)
CREATE TABLE identity_svc.audit_logs (
    audit_id       UUID PRIMARY KEY,
    timestamp      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    user_id        UUID NOT NULL,
    role           VARCHAR(30) NOT NULL,
    action         VARCHAR(100) NOT NULL,
    resource_type  VARCHAR(50) NOT NULL,
    resource_id    UUID,
    source_ip      VARCHAR(45) NOT NULL,
    outcome        identity_svc.audit_outcome NOT NULL,
    details        JSONB,
    correlation_id UUID
);

CREATE INDEX idx_audit_timestamp ON identity_svc.audit_logs (timestamp DESC);
CREATE INDEX idx_audit_user_time ON identity_svc.audit_logs (user_id, timestamp DESC);
CREATE INDEX idx_audit_resource  ON identity_svc.audit_logs (resource_type, resource_id, timestamp DESC);

-- Enforce immutability at DB level (SRS-SEC-10)
CREATE OR REPLACE FUNCTION identity_svc.prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Audit log entries are append-only and cannot be modified or deleted (SRS-SEC-10)';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON identity_svc.audit_logs
    FOR EACH ROW EXECUTE FUNCTION identity_svc.prevent_audit_mutation();

-- 4. Event Idempotency (SRS-INT-28)
CREATE TABLE identity_svc.processed_events (
    event_id     VARCHAR(100) PRIMARY KEY,
    event_type   VARCHAR(100) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## Implementation Status (migrations `001`–`004`)

Implemented as above, with these differences:
- Primary keys default to `gen_random_uuid()`; objects are created unqualified inside the service schema (the migrator sets `search_path`), so the test schema `identity_svc_test` works the same way.
- `users.created_by` (UUID, NULL only for the bootstrap Admin), `chk_full_name_not_blank`, and an `updated_at` trigger.
- `refresh_tokens.revoke_reason` (`ROTATED`, `LOGOUT`, `PASSWORD_CHANGED`, `REUSE_DETECTED`, `INVALIDATED`) and `replaced_by` (rotation chain, for reuse detection).
- `audit_logs.correlation_id` is `VARCHAR(100)`, not `UUID`: incoming correlation ids are not always UUIDs and a rejected audit insert would lose the entry.
- An extra statement-level trigger blocks `TRUNCATE audit_logs` (row triggers do not fire on TRUNCATE).
- Migration `005`: `users.mfa_enrolled_at TIMESTAMPTZ` (authenticator confirmed) and `users.mfa_last_step BIGINT` (TOTP step of the last accepted code, prevents reuse). `mfa_secret_encrypted` holds `v1.<iv>.<tag>.<ciphertext>` (AES-256-GCM with `MFA_ENCRYPTION_KEY`).
- Migration `006`: `users.roles TEXT[]`, `profiles TEXT[]`, `permissions TEXT[]`, `denied_permissions TEXT[]`, `phone`, and `activated_at`; `refresh_tokens.active_role`; and `user_invitations` with hashed tokens, contact channel, fixed expiry, consumption and revocation timestamps.
- Migrations `007`–`009`: preserve compatibility for legacy role-only inserts, normalize role arrays for Node's PostgreSQL driver, and default activation timestamps for active legacy accounts. New account creation explicitly sets profile-derived grants and starts inactive.
