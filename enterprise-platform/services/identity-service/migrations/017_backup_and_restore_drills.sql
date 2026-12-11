-- ClinicCare M9 — migration 017: backup run records and restore drills.
--
-- FR-ADM-08/11 and NFR-REL-04: the platform monitors automated encrypted backups (RPO <= 1 h) and
-- verifies recovery through recorded restore drills (RTO <= 2 h). The backup agent or cron records
-- each run through the internal API; administrators see the monitor and record drills. Destination
-- is a LABEL only (e.g. 'nas-secondary'): never a URI, path or credential (AGENTS.md 5.1).
--
-- Repeat-safe: plain CREATE TABLE; drop the tables to roll back (nothing else references them).

CREATE TABLE backup_runs (
    backup_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    status         VARCHAR(10)  NOT NULL CHECK (status IN ('SUCCESS', 'FAILED')),
    backup_type    VARCHAR(20)  NOT NULL CHECK (backup_type IN ('FULL', 'INCREMENTAL', 'WAL')),
    started_at     TIMESTAMPTZ  NOT NULL,
    finished_at    TIMESTAMPTZ  NOT NULL CHECK (finished_at >= started_at),
    destination    VARCHAR(200) NOT NULL,
    encrypted      BOOLEAN      NOT NULL DEFAULT TRUE,
    size_bytes     BIGINT       CHECK (size_bytes IS NULL OR size_bytes >= 0),
    verified       BOOLEAN      NOT NULL DEFAULT FALSE,
    verified_at    TIMESTAMPTZ,
    failure_reason VARCHAR(500),
    recorded_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    recorded_by    UUID
);

CREATE INDEX idx_backup_runs_finished ON backup_runs (finished_at DESC);

CREATE TABLE restore_drills (
    drill_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    executed_at      TIMESTAMPTZ NOT NULL,
    duration_minutes INT         NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440),
    backup_id        UUID REFERENCES backup_runs (backup_id),
    rto_met          BOOLEAN     NOT NULL,
    notes            VARCHAR(1000) NOT NULL,
    recorded_by      UUID        NOT NULL,
    recorded_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_restore_drills_executed ON restore_drills (executed_at DESC);
