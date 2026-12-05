# Logical Data Model — Module M9

Extracted directly from `CC-SRS-v1.0` §8.2 (`User Entity`) and §8.10 (`Audit Log Entity`), plus `RefreshToken` session tracking required by `INT-IDN-02/03`.

---

## 1. `User` Entity (`SRS §8.2`)

| Field | Type | Len | Mand | Default | Validation / Constraint | Unique | Sensitive |
|---|---|---|---|---|---|---|---|
| `userId` | `UUID` | 36 | Yes | Generated | UUID v4 | Yes | No |
| `username` | `String` | 50 | Yes | — | Lowercase alphanumeric + `_`; min 4 chars | Yes | No |
| `passwordHash` | `String` | 255 | Yes | — | `bcrypt` hash (cost ≥ 12); plaintext never stored/logged | No | **Yes** |
| `role` | `Enum` | — | Yes | — | `DOCTOR`, `NURSE`, `LABORATORY`, `PHARMACY`, `CASHIER`, `ADMIN` | No | No |
| `fullName` | `String` | 200 | Yes | — | Non-empty | No | **Yes** |
| `email` | `String` | 255 | No | `NULL` | Valid email format if provided | No | **Yes** |
| `isActive` | `Boolean` | — | Yes | `true` | Soft-deactivation flag | No | No |
| `mfaEnabled` | `Boolean` | — | Yes | `false` (`true` for `ADMIN`) | Enforced `true` for `ADMIN` (`FR-IDN-04`) | No | No |
| `mfaSecret` | `String` | 100 | No | `NULL` | **AES-256 encrypted** TOTP secret; never exposed in API | No | **Yes** |
| `failedLoginCount` | `Integer` | — | Yes | `0` | Legacy field; reset to `0`, no longer incremented | No | No |
| `lockedAt` | `DateTime` | — | No | `NULL` | Legacy field; cleared by migration and no longer set | No | No |
| `mustChangePassword` | `Boolean` | — | Yes | `false` | `true` after Admin temp-password reset (`SRS-SEC-09`) | No | No |
| `lastLoginAt` | `DateTime` | — | No | `NULL` | ISO 8601 UTC | No | No |
| `createdAt` | `DateTime` | — | Yes | `Now` | ISO 8601 UTC | No | No |
| `updatedAt` | `DateTime` | — | Yes | `Now` | ISO 8601 UTC | No | No |

---

## 2. `AuditLog` Entity (`SRS §8.10`)

| Field | Type | Len | Mand | Default | Validation / Constraint | Unique | Sensitive |
|---|---|---|---|---|---|---|---|
| `auditId` | `UUID` | 36 | Yes | Generated | UUID v4 | Yes | No |
| `timestamp` | `DateTime` | — | Yes | `Now (UTC)` | ISO 8601; server clock | No | No |
| `userId` | `UUID` | 36 | Yes | — | `User.userId` or system sentinel UUID for automated actions | No | No |
| `role` | `Enum` | — | Yes | — | User role at time of action (or `SYSTEM`) | No | No |
| `action` | `String` | 100 | Yes | — | Enumerated action type (e.g., `LOGIN_SUCCESS`, `LOGIN_FAILURE`, legacy `ACCOUNT_UNLOCKED`, `USER_CREATED`, `ROLE_CHANGED`, `PASSWORD_RESET`, `DATA_EXPORT`) | No | No |
| `resourceType` | `String` | 50 | Yes | — | e.g., `USER`, `SESSION`, `PATIENT`, `APPOINTMENT`, `ENCOUNTER`, `INVOICE`, `AUDIT_LOG` | No | No |
| `resourceId` | `UUID` | 36 | No | `NULL` | Affected record ID | No | No |
| `sourceIp` | `String` | 45 | Yes | — | IPv4 or IPv6 | No | No |
| `outcome` | `Enum` | — | Yes | — | `SUCCESS`, `FAILURE`, `DENIED` | No | No |
| `details` | `JSON` | — | No | `NULL` | Safe diagnostic details; **NO PHI, NO credentials/tokens** | No | No |
| `correlationId` | `UUID` | 36 | No | `NULL` | Request `X-Correlation-ID` | No | No |

---

## 3. `RefreshToken` Entity (Session Store for `INT-IDN-02/03`)

- `tokenId` (`UUID`), `userId` (`UUID` FK → `User`), `tokenHash` (`String(255)` — SHA-256 hash of refresh token; never store raw token), `expiresAt` (`DateTime`), `revokedAt` (`DateTime|NULL`), `createdAt` (`DateTime`).
