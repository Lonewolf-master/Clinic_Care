-- ClinicCare M2 — migration 005 (expand-only)
-- Adds the optional CALLED queue state (CONS BR-APT-03 / CMP-APT-009, OD-M2-06). It is only used when
-- QUEUE_TWO_STEP_CALL=true; the default single-step flow never writes it.
-- Kept alone in its own migration: PostgreSQL cannot use a new enum value in the transaction that adds it,
-- and migration 006 builds an index that references it.
-- Recovery: forward-only (PostgreSQL cannot drop an enum value); harmless while unused.

ALTER TYPE queue_entry_status ADD VALUE IF NOT EXISTS 'CALLED' AFTER 'WAITING';
