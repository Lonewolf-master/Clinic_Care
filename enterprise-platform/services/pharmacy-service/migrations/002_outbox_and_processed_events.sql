-- ClinicCare M5 — migration 002: transactional outbox and consumer inbox (SRS-INT-25..29, AGENTS.md §8.9).
--
-- outbox_events     Events (pharmacy.stock.low.v1, pharmacy.stock.received.v1, pharmacy.drug.dispensed.v1)
--                   and audit entries for identity-svc are inserted in the same transaction as the change
--                   they describe, then delivered at least once. outbox_id is the published eventId.
-- processed_events  Inbox for consumed events (prescription.created.v1): applied once per eventId.
-- Statuses: PENDING, PUBLISHED, UNROUTED (no consumer configured, OD-08), DEAD_LETTER (gave up).
-- Forward-only: new tables.

CREATE TABLE outbox_events (
    outbox_id       UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type      VARCHAR(100)  NOT NULL,
    correlation_id  VARCHAR(100),
    payload         JSONB         NOT NULL,
    status          VARCHAR(20)   NOT NULL DEFAULT 'PENDING',
    retry_count     INTEGER       NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
    last_error      TEXT,
    next_attempt_at TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    published_at    TIMESTAMPTZ,
    CONSTRAINT chk_outbox_status CHECK (status IN ('PENDING', 'PUBLISHED', 'UNROUTED', 'DEAD_LETTER'))
);

CREATE INDEX idx_outbox_due ON outbox_events (next_attempt_at) WHERE status = 'PENDING';

CREATE TABLE processed_events (
    event_id     VARCHAR(100) PRIMARY KEY,
    event_type   VARCHAR(100) NOT NULL,
    processed_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
