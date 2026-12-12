# Workflows — Module M9 (Identity, Access Management, and Audit)

## 1. Login Throttling & MFA Workflow (`FR-IDN-01`, `FR-IDN-04`, `FR-IDN-05`)

```mermaid
sequenceDiagram
    actor U as User (Staff / Admin)
    participant GW as API Gateway
    participant IDN as identity-svc
    participant DB as identity_svc DB

    U->>GW: POST /api/v1/auth/login (username, password)
    GW->>GW: Allow up to 10 login/MFA requests per client IP per 15 minutes
    GW->>IDN: Forward with X-Correlation-ID & canonical sourceIp
    IDN->>DB: Lookup user by username
    alt User not found OR inactive OR bcrypt mismatch
        IDN->>DB: Append AuditLog (LOGIN_FAILURE, sourceIp, outcome=FAILURE)
        IDN-->>U: 401 "Invalid username or password" (generic, SRS-ERR-07)
    else Password valid & role == ADMIN & MFA required (OD-02)
        IDN-->>U: 200 { mfaRequired: true, challengeToken }
        U->>IDN: POST /api/v1/auth/mfa/verify (challengeToken, otp)
        IDN->>DB: Verify TOTP/OTP and set last_login_at
        IDN->>DB: Append AuditLog (LOGIN_SUCCESS, outcome=SUCCESS)
        IDN-->>U: 200 { accessToken (15m), refreshToken (8h) }
    else Password valid & non-Admin (or MFA disabled)
        IDN->>DB: Set last_login_at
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

1. `ADMIN` submits `POST /api/v1/users` with `username`, `fullName`, one or more existing `profiles`, the selected delivery channel, and its matching email or phone contact.
2. `identity-svc` creates an inactive account, stores only a hash of a random invitation token, and sets a fixed 24-hour expiry. The configured delivery callback may send an email/SMS; when unavailable or unsuccessful, the API returns a manual activation link and an explicit delivery status. Resending revokes the previous pending invitation.
3. The user opens the link, enters and confirms a password in the frontend, then submits `POST /api/v1/auth/activate`. The backend accepts only the token and password, marks the link consumed and activates the account. Activation does not sign the user in; the user then visits the login page.
4. The Admin may combine role profiles and remove individual actions from their union. The Admin cannot add actions outside the selected profiles. Signed `permissions` and `deniedPermissions` claims are enforced by each Gateway-registered owning service in addition to its existing role and object-level checks.
5. Profile/action changes and deactivation revoke refresh sessions and invalidate access tokens carrying superseded grants. User and invitation transitions are written to the append-only audit log.
6. The default ADMIN profile includes the PatientService `deactivate` correction code (migration 018) and the explicitly approved Appointment Service codes `VIEW_QUEUE`, `CHECK_IN`, and `ADD_WALK_IN` (migration 019). It does not include patient search/read or appointment-calendar access. Appointment Service enforces the role-specific limits: Admin may view any queue and check in/add walk-ins, but cannot call/start, cancel queue entries, or override in-progress work.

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
