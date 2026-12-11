-- ClinicCare M9 — migration 016: configurable security policy and session activity tracking.
--
-- Module 9 (FR-ADM-03/06, FR-IDN-04): the security policy is administrator-configurable — password
-- rules (SRS-BRL-08 baseline by default), 2FA enforcement, and the session idle timeout (5–30 min,
-- default 15). The singleton row starts at the exact behaviour the service enforced before this
-- migration, so no account or flow changes on upgrade. `refresh_tokens.last_used_at` records session
-- activity so the idle timeout and the session-list "last activity" are enforceable server-side.
--
-- Repeat-safe: the seed uses ON CONFLICT DO NOTHING and the ALTER uses IF NOT EXISTS.
-- Rollback / forward recovery: drop the table and the column; nothing else references them. The
-- password checks fall back to the compiled-in SRS-BRL-08 baseline when the row is absent.

CREATE TABLE IF NOT EXISTS security_policy (
    id                          INT       PRIMARY KEY CHECK (id = 1),
    min_password_length         INT       NOT NULL DEFAULT 8  CHECK (min_password_length BETWEEN 8 AND 64),
    require_uppercase           BOOLEAN   NOT NULL DEFAULT TRUE,
    require_lowercase           BOOLEAN   NOT NULL DEFAULT FALSE,
    require_digit               BOOLEAN   NOT NULL DEFAULT TRUE,
    require_special             BOOLEAN   NOT NULL DEFAULT TRUE,
    mfa_required                BOOLEAN   NOT NULL DEFAULT FALSE,
    session_idle_timeout_minutes INT      NOT NULL DEFAULT 15 CHECK (session_idle_timeout_minutes BETWEEN 5 AND 30),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by                  UUID
);

INSERT INTO security_policy (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ;
UPDATE refresh_tokens SET last_used_at = created_at WHERE last_used_at IS NULL;
