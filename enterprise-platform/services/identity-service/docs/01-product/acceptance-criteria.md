# Acceptance Criteria — Module M9

Derived from `CC-SRS-v1.0` §4.9, §10, §11, §14, and §15.

---

## 1. Per-Requirement Acceptance Criteria

### `FR-IDN-01` — Authentication & Passwords
- Valid `username` + `password` for an `isActive = true`, unlocked user returns `200 OK` with signed JWT access token (`15m` `[PROPOSED]`), refresh token (`8h` `[PROPOSED]`), and updates `lastLoginAt` + resets `failedLoginCount = 0`.
- Password creation/change rejects passwords `< 8` chars or missing uppercase, digit, or special character (`422 ERR_VALIDATION`, `SRS-BRL-08`).
- Passwords are stored using `bcrypt` with cost factor `≥ 12` (`SRS-SEC-08`) and never logged or returned.
- Wrong username OR wrong password returns generic `401 ERR_TOKEN_INVALID` / `"Invalid username or password"` (`SRS-ERR-07`) — never revealing which field failed.

### `FR-IDN-02` & `SRS-SEC-03` — RBAC Enforcement
- Requests without `Authorization: Bearer <token>` return `401 ERR_AUTH_REQUIRED`.
- Requests with expired/tampered JWT return `401 ERR_TOKEN_INVALID`.
- Requests from authenticated users lacking the endpoint's permitted role return `403 ERR_FORBIDDEN`.
- Both API Gateway and downstream microservices verify JWT signatures and role claims independently.

### `FR-IDN-03` & `SRS-SEC-10` — Immutable Audit Log
- Every auth event (login success/fail, lockout, unlock, logout, password reset), user/role mutation, clinical write, payment transaction, and Admin export writes an `AuditLog` record with `auditId`, UTC `timestamp`, `userId`, `role`, `action`, `resourceType`, `resourceId`, `sourceIp`, `outcome`, `details`, and `correlationId`.
- `UPDATE` or `DELETE` on `audit_logs` is impossible via API and blocked at DB/application level (`SRS-SEC-10`).
- Admin can view/filter audit logs; non-Admin roles receive `403 ERR_FORBIDDEN`.

### `FR-IDN-04` — Admin MFA (`[Blocked on OD-02]`)
- `ADMIN` login requires completing MFA challenge (`TOTP RFC 6238` or `SMS OTP` once `OD-02` is resolved) before issuing full-privilege session tokens.
- `mfaSecret` is encrypted at rest and never exposed in any API response (`SRS §8.2`).

### `FR-IDN-05` & `SRS-BRL-09` — Login Throttling
- Failed login or MFA attempts never lock an individual account. The API Gateway allows 10 login/MFA requests from one client IP in a 15-minute window; further requests receive HTTP 429 with `Retry-After` until the window expires.
- Legacy `locked_at` and `failed_login_count` values are cleared by migration `010_remove_account_lockout.sql`; each legacy locked account receives a system audit entry.

### `FR-IDN-06` & `SRS-SEC-09` — User Management & Password Reset
- `ADMIN` can create users (with unique lowercase alphanumeric + `_` username ≥ 4 chars), update profile/role, deactivate (`isActive = false`, revoking active refresh tokens), and trigger forgotten-password reset.
- Admin password reset issues a one-time temporary password and marks the account as requiring password change on next login (`mustChangePassword = true`).
- Non-Admin callers attempting user management receive `403 ERR_FORBIDDEN`.
