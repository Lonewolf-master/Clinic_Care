# Open Decisions & Proposed Items — Module M9

Extracted from `CC-SRS-v1.0` Section 17 (`OD-01`–`OD-10`), Section 4.9, and Section 10.

---

## 1. Open Decisions Affecting Module M9

| OD ID | Decision | Affected Reqs | Recommended Option (SRS) | Owner | Priority | Agent Handling Until Resolved |
|---|---|---|---|---|---|---|
| **OD-02** | **MFA method for `ADMIN` role** | `FR-IDN-04`, `TC-IDN-004` | **TOTP (authenticator app)** — zero SMS cost, works offline on LAN | PO + IT Admin | **HIGH** (Sprint 2) | Implement pluggable `MfaProvider` interface (`TOTP` ready, `SMS_OTP` stubbed); mark live `TC-IDN-004` blocked until confirmed. |
| **OD-03** | **Database engine selection** | `§8.2`, `§8.10` | **PostgreSQL** (robust, open-source, JSONB support) | Tech Lead / Architect | **HIGH** (pre-Sprint 1) | Target PostgreSQL 15+ in `identity_svc` schema. |
| **OD-05** | **SMS gateway provider** *(only if SMS OTP chosen in `OD-02`)* | `FR-IDN-04` (if SMS) | Twilio / local Cameroon provider | PO | **HIGH** | Only impacts M9 if `OD-02` chooses SMS OTP over TOTP. |
| **OD-08** | **Event bus technology** | `SRS-INT-21..29` | In-process Node.js EventEmitter (or Redis/RabbitMQ) | Tech Lead / Architect | **MEDIUM** (Sprint 2) | Use `EventBus` abstraction; support HTTP audit fallback. |
| **OD-09** | **Session & token timeout duration** | `SRS-INT-10`, `SRS-SEC-01` | Access: `15 min`; Refresh: `8 hr` (clinical shift); Idle: `30 min` | PO + Clinical Staff | **MEDIUM** (Sprint 2) | Expose via env vars (`ACCESS_TOKEN_TTL_SEC`, `REFRESH_TOKEN_TTL_SEC`, `IDLE_TIMEOUT_SEC`). |
| **OD-10** | **Legal compliance review (Cameroon Law No. 2010/012)** | `SRS-SEC-15`, `SRS-CON-13` | Engage Cameroonian IT law counsel | Polyclinic Admin | **HIGH** (Sprint 7) | Enforce strict data minimization, 7-year immutable audit, and encryption at rest. |

---

## 2. `[PROPOSED]` Items Requiring Product Owner Confirmation

1. **`FR-IDN-01` / `SRS-SEC-01`:** Access token `15 min` and refresh token `8 hours` lifetimes.
2. **`FR-IDN-05` / `SRS-BRL-09` (resolved 2026-12-05):** Product Owner removed per-account failed-login lockout. API Gateway now permits 10 login/MFA requests per client IP per 15-minute window, then returns HTTP 429 with `Retry-After`.
3. **`SRS-INT-10`:** 30-minute idle session timeout requiring re-authentication.
4. **`SRS-INT-12`:** Mutual TLS (`mTLS`) for internal LAN service-to-service calls.
5. **`SRS-SEC-04`:** Cross-patient Doctor access restriction (and whether emergency override with audit log is required).
6. **`SRS-SEC-06`:** AES-256 field-level encryption at rest for sensitive fields (`mfaSecret`, `fullName`, `email`).
7. **`INT-IDN-01..03` & Derived Admin/Audit Routes:** OpenAPI contract approval for `/api/v1/auth/*`, `/api/v1/users/*`, `/api/v1/audit-logs/*`.
8. **`SRS-VER-01`:** Minimum 80% unit test line coverage target.

---

## 3. Implementation Questions Raised During the Build (need PO / Architect answer)

| Topic | Question | Current behaviour |
|---|---|---|
| Role names across services | M9 roles are `DOCTOR`, `NURSE`, `LABORATORY`, `PHARMACY`, `CASHIER`, `ADMIN`; appointment-service (M2) was built for `Doctor`, `Nurse`, `Lab Tech`, `Pharmacy Tech`, `Cashier`, `Admin`. | identity-svc issues the M9 names; appointment-service will be aligned in batch 3. |
| Locked-account response | 403 or 423? | `403 ERR_FORBIDDEN`, only when the password is correct. |
| Temporary-password session | What can a user do before changing a temporary password? | Restricted token (no role, no refresh token): change-password and logout only. |
| Refresh token reuse | Revoke all sessions when a rotated refresh token is reused? | Yes, audited as `REFRESH_TOKEN_REUSE`. |
| Failed change-password attempts | Should a wrong current password count towards lockout? | No; audited as `PASSWORD_CHANGE_FAILED`. |
| Login rate limiting | AGENTS.md asks for stricter limits on login, but no number is approved. | None beyond the 5-attempt lockout. |
| Internal service authentication | AGENTS.md leaves mutual TLS to the Architect; how do services authenticate to `/api/v1/internal/*`? | Shared secret `INTERNAL_SERVICE_TOKEN` in `X-Internal-Token` (constant-time compare); per-service credentials would identify the caller properly. |
| Audit export format | SRS-SEC-14 mentions CSV and PDF. | CSV only; `format=pdf` returns 422. Row cap 50 000 per export is an implementation limit, not an approved number. |
| Admin scope (2026-12-05) | ADMIN was limited to identity actions, which left ADMIN-only actions in other services (formulary, lab catalogue, schedule, tariffs, admin reports) unusable by anyone. | ADMIN now also holds system set-up and aggregate reporting (migration 010); patient-level data still needs an explicit profile. **To confirm:** patient-service `deactivate` is ADMIN-only but patient-level, so it is still not grantable to any profile; who should deactivate patient records? |
| Audit query access | Should reading the audit log (not only exporting) itself be audited? | Only exports are audited (`AUDIT_EXPORT`). |
| Identity events | `identity.user.created.v1`, `user.updated.v1`, `account.locked.v1` (events.md §2) need a transport (OD-08). | Not published yet; the audit log records the same facts. |
| Admin self-protection | Can an Admin deactivate, demote or reset their own account? Must one active Admin always remain? | No (403) and yes (422), to prevent locking everyone out. |
| Admin MFA method (OD-02) | TOTP app or SMS OTP? | TOTP built and switched off (`MFA_METHOD=NONE`). When on: password-change first, then MFA; wrong codes count towards the same 5-attempt lockout; re-enrolment only after an Admin reset; no recovery codes. |
| MFA for non-Admin roles | FR-IDN-04 names Admins only. | Only accounts with `mfaEnabled` (set automatically for ADMIN) are asked. |
| Token revocation in other services | Services verify tokens locally (JWKS), so a deactivation or role change reaches them only when the access token expires (≤ 15 min). Is that acceptable? | Yes for now; `POST /api/v1/internal/auth/validate` exists if immediate effect is required. identity-svc itself applies changes at once. |
| Signing key rotation | Runbook asks for JWKS `kid` rotation; how many old keys stay published, and for how long? | One key (`JWT_PRIVATE_KEY`); rotation not yet supported. |
| Database least privilege | Separate `identity_user` with INSERT/SELECT only on `audit_logs` on Neon? | Single database user; triggers enforce immutability. |
