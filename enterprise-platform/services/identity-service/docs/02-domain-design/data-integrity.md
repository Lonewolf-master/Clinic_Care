# Data Integrity & Concurrency Rules — Module M9

1. **Append-Only Audit Immutability (`FR-IDN-03`, `SRS-SEC-10`):**
   - Protected at **three layers**: no `PUT`/`PATCH`/`DELETE` API routes exist; `identity_user` DB role is granted `INSERT, SELECT` only on `identity_svc.audit_logs` (no `UPDATE`/`DELETE` privilege); and trigger `trg_audit_logs_immutable` raises a system error on any mutation attempt.
   - **7-Year Retention:** Partition `audit_logs` by year/month if needed as volume grows, and exclude from purge scripts until `> 7 years`.
2. **Login Abuse Throttling (`FR-IDN-05`, `SRS-BRL-09`):**
   - The API Gateway temporarily throttles login and MFA verification at 10 requests per client IP per 15-minute window. Failed attempts do not change per-account lock state. Forwarded client IP is resolved only through trusted private proxy hops; the Gateway overwrites the forwarded IP before proxying.
3. **Refresh Token Rotation & Revocation:**
   - Store only a cryptographic hash (`SHA-256`) of refresh tokens in `refresh_tokens`.
   - Deactivating a user, changing their role, or resetting their password immediately revokes all active refresh tokens (`SET revoked_at = NOW()`).
4. **No Physical User Deletion (`FR-IDN-06`):**
   - Deactivate users via `is_active = FALSE` so historical `audit_logs.user_id` and clinical `createdBy` references remain intact.
