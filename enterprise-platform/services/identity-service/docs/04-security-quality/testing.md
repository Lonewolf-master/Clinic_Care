# Testing & Verification Plan — Module M9

Extracted from `CC-SRS-v1.0` §15 & §16 (`TC-IDN-001`–`006`, `TC-SEC-*`, `TC-PERF-001`, `SRS-VER-01`–`07`).

---

## 1. M9 Functional & Security Test Cases

| TC ID | Requirement | Description | Method | Precondition / Expected Result |
|---|---|---|---|---|
| **TC-IDN-001** | `FR-IDN-01` | JWT issued on valid login (plus password complexity & refresh/logout) | Test | Valid credentials return access + refresh tokens; weak passwords rejected (`422`); wrong user/pass returns generic `401`. |
| **TC-IDN-002** | `FR-IDN-02` | RBAC enforced at API Gateway and microservice | Test | Unauthenticated → `401`; insufficient role → `403`; valid role succeeds. |
| **TC-IDN-003** | `FR-IDN-03` | Audit log recorded and immutable | Test | Auth, user/role change, and clinical/payment events append to `audit_logs`; `UPDATE`/`DELETE` attempts fail (`SRS-SEC-10`). |
| **TC-IDN-004** | `FR-IDN-04` | MFA enforced for `ADMIN` role | Test | **[BLOCKED on `OD-02`]** — cannot run live MFA verification until TOTP vs SMS OTP is chosen. |
| **TC-IDN-005** | `FR-IDN-05`, `SRS-BRL-09` | Account locked after 5 failed login attempts | Test | 5 consecutive bad passwords set `lockedAt`; 6th attempt with correct password is rejected; Admin unlock with mandatory reason restores access & logs audit. |
| **TC-IDN-006** | `FR-IDN-06`, `SRS-SEC-09` | User CRUD, role assignment, deactivation & Admin password reset | Test | Admin creates/updates/deactivates users; role change revokes tokens; temp password forces change on first login. |
| **TC-SEC-001** | `NFR-SEC-01` | All protected endpoints require valid JWT | Test | Unauthenticated calls to all routes return `401 ERR_AUTH_REQUIRED`. |
| **TC-SEC-002** | `NFR-SEC-02` | Role enforcement across all 6 roles | Test | Every disallowed role cell in `§3.2` returns `403 ERR_FORBIDDEN`. |
| **TC-SEC-005** | `SRS-SEC-05` | HTTPS enforced; plaintext HTTP rejected | Test | HTTP request rejected or redirected to HTTPS TLS 1.2+. |
| **TC-SEC-008** | `SRS-SEC-08` | Passwords stored as bcrypt hash (`cost ≥ 12`) | Inspection + Test | Inspect DB `password_hash` (`$2b$12$...`); plaintext never in DB/logs. |
| **TC-SEC-012** | `SRS-SEC-12` | No PII/PHI or credentials in error responses | Test | Trigger `401`/`403`/`422`/`500` and verify zero sensitive data in JSON/logs. |
| **TC-PERF-001** | `NFR-PERF-01` | Login, refresh, user lookup & audit query ≤ 2s | Test + Analysis | Load test at 20 concurrent users (and 50-user LAN scale `SRS-SCL-01`). |

---

## 2. Engineering Quality Gates (`SRS-VER-01` – `07`)

1. **Unit Gate (`SRS-VER-01`):** Minimum **80% line coverage** `[PROPOSED]` on auth, password complexity, lockout, RBAC, and audit services.
2. **Contract & Integration Gate (`SRS-VER-02/03`):** Contract tests on `INT-IDN-01..03`, user endpoints, and Gateway token validation.
3. **Security Gate (`SRS-VER-05`):** Auth bypass, RBAC boundary, SQLi/XSS, and sensitive-data leak scans pass.
4. **UAT (`SRS-VER-07`):** Sprint 8 clinical/admin staff UAT sign-off.
