-- ClinicCare M4 — migration 005 (expand-only): result revision counter.
-- Every result entry or correction increments result_revision under the row lock (FOR UPDATE). Correction and
-- validation may send expectedResultRevision, the revision the caller displayed; a different stored value means the
-- result changed and the write is refused (409 RESULT_CHANGED). A counter cannot collide the way a millisecond
-- timestamp can, so a stale correction or an unreviewed release is always detected.
-- Existing rows with a result start at revision 1; rows without one stay at 0 ("no result yet"). Repeat-safe.
ALTER TABLE lab_request ADD COLUMN IF NOT EXISTS result_revision INTEGER NOT NULL DEFAULT 0;
UPDATE lab_request SET result_revision = 1 WHERE result_entered_at IS NOT NULL AND result_revision = 0;
