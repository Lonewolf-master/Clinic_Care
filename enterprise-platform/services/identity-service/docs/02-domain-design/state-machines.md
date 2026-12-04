# State Machines — Module M9

## 1. User Account Lifecycle

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Admin Creates User (FR-IDN-06)
    ACTIVE --> LOCKED : 5 Consecutive Failed Logins (FR-IDN-05)
    LOCKED --> ACTIVE : Admin Unlocks with Mandatory Reason
    ACTIVE --> INACTIVE : Admin Deactivates Account (Soft Delete)
    LOCKED --> INACTIVE : Admin Deactivates Account
    INACTIVE --> ACTIVE : Admin Reactivates Account
```

### Account State Guards
- **`ACTIVE` (`isActive = true, lockedAt = NULL`):** Allowed to authenticate (if `mustChangePassword = true`, restricted to password-change flow until updated).
- **`LOCKED` (`isActive = true, lockedAt != NULL`):** All logins and token refreshes rejected; transitions back to `ACTIVE` **only** via Admin unlock with mandatory audit reason.
- **`INACTIVE` (`isActive = false`):** All logins and token refreshes rejected immediately; active refresh tokens revoked.

---

## 2. Refresh Token / Session Lifecycle

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Login / MFA Verified
    ACTIVE --> ROTATED_OR_REVOKED : Refresh Rotation / Logout / Deactivate / Reset
    ACTIVE --> EXPIRED : 8 Hours Elapsed (SRS-SEC-01)
```
