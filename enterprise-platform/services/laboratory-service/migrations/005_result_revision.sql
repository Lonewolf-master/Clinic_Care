-- ClinicCare M4 — migration 005 (expand-only): result revision counter.
-- Correction and validation may send expectedResultRevision, the revision the caller displayed; a different stored
-- value means the result changed and the write is refused (409 RESULT_CHANGED). A counter cannot collide the way a
-- millisecond timestamp can.
--
-- The DATABASE advances the counter, not the service: a BEFORE UPDATE trigger adds 1 whenever any result column
-- changes. So every writer advances it, including an older laboratory-service still running during a deploy (the
-- pipeline runs this migration before replacing the service) or after a rollback. Without that, an old writer could
-- change a result without moving the revision, and a stale correction or an unreviewed release would pass the check.
-- The trigger fires inside the writer's UPDATE, under the row lock the service already holds (FOR UPDATE).
--
-- Backfill: open rows that already hold a result start at 1; rows without one stay at 0 ("no result yet").
-- Released (AVAILABLE) and cancelled rows are NOT touched: migration 002's enforce_lab_request_rules() makes them
-- immutable, and they accept no further result writes, so their revision is never compared. Leaving them at 0 keeps
-- that guarantee intact and lets this migration run on a database that already holds released results.
-- Repeat-safe. Rollback: keep the column AND the trigger (older code ignores both; dropping the trigger would let an
-- older writer change a result without moving the revision).
ALTER TABLE lab_request ADD COLUMN IF NOT EXISTS result_revision INTEGER NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION advance_lab_result_revision()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.result_value IS DISTINCT FROM OLD.result_value
       OR NEW.result_file_url IS DISTINCT FROM OLD.result_file_url
       OR NEW.result_notes IS DISTINCT FROM OLD.result_notes
       OR NEW.result_flag IS DISTINCT FROM OLD.result_flag
       OR NEW.out_of_range_acknowledged IS DISTINCT FROM OLD.out_of_range_acknowledged
       OR NEW.result_entered_at IS DISTINCT FROM OLD.result_entered_at
       OR NEW.result_entered_by IS DISTINCT FROM OLD.result_entered_by THEN
        -- Always from the stored value: a writer cannot set or rewind the revision itself.
        NEW.result_revision := OLD.result_revision + 1;
    ELSE
        NEW.result_revision := OLD.result_revision;
    END IF;
    RETURN NEW;
END;
$$;

-- Backfill with the revision trigger absent (it would otherwise keep the stored value on a re-run).
DROP TRIGGER IF EXISTS trg_lab_request_result_revision ON lab_request;
UPDATE lab_request SET result_revision = 1
 WHERE result_entered_at IS NOT NULL AND result_revision = 0 AND status NOT IN ('AVAILABLE', 'CANCELLED');

CREATE TRIGGER trg_lab_request_result_revision
    BEFORE UPDATE ON lab_request
    FOR EACH ROW
    EXECUTE FUNCTION advance_lab_result_revision();
