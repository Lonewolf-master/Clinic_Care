-- Product-owner-approved login policy change: use Gateway IP throttling instead of per-account locks.
INSERT INTO audit_logs (user_id, role, action, resource_type, resource_id, source_ip, outcome, details)
SELECT '00000000-0000-0000-0000-000000000000'::uuid, 'SYSTEM', 'ACCOUNT_UNLOCKED', 'USER', user_id,
       'localhost', 'SUCCESS',
       jsonb_build_object('reason', 'Per-account login lockout removed; legacy lock cleared by migration', 'migration', '010_remove_account_lockout.sql')
  FROM users
 WHERE locked_at IS NOT NULL;

UPDATE users
   SET locked_at = NULL,
       failed_login_count = 0
 WHERE locked_at IS NOT NULL OR failed_login_count <> 0;