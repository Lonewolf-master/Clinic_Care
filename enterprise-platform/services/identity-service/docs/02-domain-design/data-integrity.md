# Data Integrity & Concurrency Rules — Module M9

1. **Append-Only Audit Immutability (`FR-IDN-03`, `SRS-SEC-10`):**
   - Protected at **three layers**: no `PUT`/`PATCH`/`DELETE` API routes exist; `identity_user` DB role is granted `INSERT, SELECT` only on `identity_svc.audit_logs` (no `UPDATE`/`DELETE` privilege); and trigger `trg_audit_logs_immutable` raises a system error on any mutation attempt.
   - **7-Year Retention:** Partition `audit_logs` by year/month if needed as volume grows, and exclude from purge scripts until `> 7 years`.
2. **Atomic Failed-Login Counter & Lockout (`FR-IDN-05`, `SRS-BRL-09`):**
   - Concurrent failed logins for the same `username` must increment `failed_login_count` atomically (`UPDATE users SET failed_login_count = LEAST(failed_login_count + 1, 5), locked_at = CASE WHEN failed_login_count + 1 >= 5 THEN COALESCE(locked_at, NOW()) ELSE locked_at END WHERE user_id = $1`).
3. **Refresh Token Rotation & Revocation:**
   - Store only a cryptographic hash (`SHA-256`) of refresh tokens in `refresh_tokens`.
   - Deactivating a user, changing their role, or resetting their password immediately revokes all active refresh tokens (`SET revoked_at = NOW()`).
4. **No Physical User Deletion (`FR-IDN-06`):**
   - Deactivate users via `is_active = FALSE` so historical `audit_logs.user_id` and clinical `createdBy` references remain intact.
