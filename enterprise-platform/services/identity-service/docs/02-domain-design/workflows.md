# Workflows — Module M9 (Identity, Access Management, and Audit)

## 1. Login, Lockout & MFA Workflow (`FR-IDN-01`, `FR-IDN-04`, `FR-IDN-05`)

```mermaid
sequenceDiagram
    actor U as User (Staff / Admin)
    participant GW as API Gateway
    participant IDN as identity-svc
    participant DB as identity_svc DB

    U->>GW: POST /api/v1/auth/login (username, password)
    GW->>IDN: Forward with X-Correlation-ID & sourceIp
    IDN->>DB: Lookup user by username
    alt User not found OR inactive OR bcrypt mismatch
        IDN->>DB: If user exists, increment failed_login_count (lock if == 5)
        IDN->>DB: Append AuditLog (LOGIN_FAILURE, sourceIp, outcome=FAILURE)
        IDN-->>U: 401 "Invalid username or password" (generic, SRS-ERR-07)
    else Account locked (locked_at != NULL)
        IDN->>DB: Append AuditLog (LOGIN_BLOCKED_LOCKED, outcome=DENIED)
        IDN-->>U: 403 / 423 Account locked — contact Admin
    else Password valid & role == ADMIN & MFA required (OD-02)
        IDN-->>U: 200 { mfaRequired: true, challengeToken }
        U->>IDN: POST /api/v1/auth/mfa/verify (challengeToken, otp)
        IDN->>DB: Verify TOTP/OTP -> reset failed_login_count=0, set last_login_at
        IDN->>DB: Append AuditLog (LOGIN_SUCCESS, outcome=SUCCESS)
        IDN-->>U: 200 { accessToken (15m), refreshToken (8h) }
    else Password valid & non-Admin (or MFA disabled)
        IDN->>DB: Reset failed_login_count=0, set last_login_at
        IDN->>DB: Append AuditLog (LOGIN_SUCCESS, outcome=SUCCESS)
        IDN-->>U: 200 { accessToken, refreshToken, mustChangePassword }
    end
```

---

## 2. Token Refresh, Idle Timeout & Logout (`INT-IDN-02`, `INT-IDN-03`, `SRS-INT-10`)

1. **Refresh (`POST /api/v1/auth/refresh`):** Client submits `refreshToken`. `identity-svc` verifies token signature, checks `refresh_tokens` table (`revoked_at IS NULL`, `expires_at > NOW()`, `user.is_active = true`, `user.locked_at IS NULL`), rotates/issues new `accessToken` (`15m [PROPOSED]`), and returns `200 OK`.
2. **Idle Timeout (`SRS-INT-10 [PROPOSED]`):** Client tracks user inactivity; after **30 minutes** idle, client clears active session and forces re-authentication.
3. **Logout (`POST /api/v1/auth/logout`):** `identity-svc` marks `refresh_tokens.revoked_at = NOW()`, writes `LOGOUT` to `audit_logs`, and Android clears token from Keystore (`SRS-SEC-02`).

---

## 3. Admin User Provisioning & Role Assignment (`FR-IDN-06`)

1. `ADMIN` submits `POST /api/v1/users` with `username`, `fullName`, `role`, optional `email`, and initial password (validated against `SRS-BRL-08`).
2. `identity-svc` hashes password with `bcrypt` (cost ≥ 12), sets `mfaEnabled = (role == 'ADMIN')`, persists `User`, and writes `USER_CREATED` to `audit_logs`.
3. Role modifications (`PUT /api/v1/users/{id}`) or deactivation (`isActive = false`) immediately revoke active refresh tokens for that user and write `ROLE_CHANGED` / `USER_DEACTIVATED` to `audit_logs`.

---

## 4. Account Unlock & Forgotten Password Reset (`FR-IDN-05`, `SRS-SEC-09`)

1. **Unlock (`POST /api/v1/users/{id}/unlock`):** `ADMIN` supplies mandatory `reason`. `identity-svc` sets `lockedAt = NULL`, `failedLoginCount = 0`, and writes `ACCOUNT_UNLOCKED` (with `reason` in `details`) to `audit_logs`.
2. **Forgotten Password Reset (`POST /api/v1/users/{id}/reset-password`):** `ADMIN` triggers reset → `identity-svc` generates a cryptographically random one-time temporary password (meeting `SRS-BRL-08`), hashes it (`bcrypt ≥ 12`), sets `mustChangePassword = true`, revokes existing refresh tokens, records `PASSWORD_RESET_BY_ADMIN` in `audit_logs`, and returns the one-time temp password to Admin for secure handoff.
3. On next login, user is restricted to `POST /api/v1/auth/change-password` until they set a new permanent password.

---

## 5. Audit Log Recording & Querying (`FR-IDN-03`, `SRS-SEC-10`, `SRS-SEC-14`)

1. Every significant action across ClinicCare (auth, user/role CRUD, EMR writes, payments, sync conflicts, Admin exports) emits an audit event/call to `identity-svc`.
2. `identity-svc` validates required fields, strips any accidental PHI/credentials from `details`, and appends to `audit_logs`.
3. `ADMIN` queries `GET /api/v1/audit-logs` by date range, `userId`, `role`, `action`, `resourceType`, or `outcome`; any export (`CSV`/`PDF`) itself logs an `AUDIT_EXPORT` entry.
