-- Default clinic-wide schedule (FR-APT-07). Admins change it via PUT /api/schedule-config.
-- updated_by uses the nil UUID to mark "seeded by the system", not by a real admin.
INSERT INTO schedule_configs (
  working_days, start_time, end_time, slot_duration_min,
  break_periods, appointment_types, blocked_dates, updated_by
)
SELECT
  '["MON","TUE","WED","THU","FRI","SAT"]'::jsonb,
  '08:00', '17:00', 15,
  '[{"from":"13:00","to":"14:00"}]'::jsonb,
  '["OPD","ANC","Emergency","Follow-Up","Procedure"]'::jsonb,
  '[]'::jsonb,
  '00000000-0000-0000-0000-000000000000'
WHERE NOT EXISTS (SELECT 1 FROM schedule_configs);
