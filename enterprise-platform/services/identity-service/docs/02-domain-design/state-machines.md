# State Machines — Module M9

## 1. User Account Lifecycle

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Admin Creates User (FR-IDN-06)
    ACTIVE --> INACTIVE : Admin Deactivates Account (Soft Delete)
    INACTIVE --> ACTIVE : Admin Reactivates Account
```

### Account State Guards
- **`ACTIVE` (`isActive = true`):** Allowed to authenticate (if `mustChangePassword = true`, restricted to password-change flow until updated). Gateway temporarily throttles excess login/MFA requests per client IP; it does not change account state.
- **`INACTIVE` (`isActive = false`):** All logins and token refreshes rejected immediately; active refresh tokens revoked.

---

## 2. Refresh Token / Session Lifecycle

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Login / MFA Verified
    ACTIVE --> ROTATED_OR_REVOKED : Refresh Rotation / Logout / Deactivate / Reset
    ACTIVE --> EXPIRED : 8 Hours Elapsed (SRS-SEC-01)
```
