-- ClinicCare M2 — migration 004 (expand-only): reliable event delivery
--
-- outbox_events     Transactional outbox (SRS-INT-25..29, AGENTS.md §8.9). Every domain event is
--                   inserted in the same transaction as the change it describes; OutboxDispatcher
--                   (src/events/outbox.js) delivers it afterwards, at least once, with bounded
--                   exponential backoff, and parks it as DEAD_LETTER after the last attempt.
--                   outbox_id is also the published eventId, so consumers can deduplicate.
-- processed_events  Inbox for consumed events (SRS-INT-28): encounter.finalised is applied once per eventId.
--
-- Statuses: PENDING (to send / retrying), PUBLISHED (consumer accepted it),
--           UNROUTED (no consumer URL or transport configured, OD-08 — replayable by resetting to PENDING),
--           DEAD_LETTER (gave up after OUTBOX_MAX_ATTEMPTS — replayable by resetting to PENDING).
-- Retention of PUBLISHED rows is not defined by any approved requirement; rows are kept (open decision).
-- Recovery: forward-only; both tables are new and nothing else references them.

CREATE TABLE outbox_events (
  outbox_id       UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type      VARCHAR(100)  NOT NULL,
  event_version   VARCHAR(16)   NOT NULL DEFAULT '1.0',
  correlation_id  VARCHAR(100),
  payload         JSONB         NOT NULL,
  status          VARCHAR(20)   NOT NULL DEFAULT 'PENDING',
  retry_count     INTEGER       NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  last_error      TEXT,
  next_attempt_at TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  published_at    TIMESTAMPTZ,
  CONSTRAINT chk_outbox_events_status CHECK (status IN ('PENDING', 'PUBLISHED', 'UNROUTED', 'DEAD_LETTER'))
);

-- The dispatcher only ever scans due PENDING rows.
CREATE INDEX ix_outbox_events_due ON outbox_events (next_attempt_at) WHERE status = 'PENDING';
CREATE INDEX ix_outbox_events_dead ON outbox_events (created_at) WHERE status = 'DEAD_LETTER';

CREATE TABLE processed_events (
  event_id     VARCHAR(100) PRIMARY KEY,
  event_type   VARCHAR(100) NOT NULL,
  processed_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
