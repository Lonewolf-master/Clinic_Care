# Security & Privacy — Clinical/EMR Service (M3)

> Source: SRS §6 (NFR-SEC-xx), SRS-INT-32..33, SRS-CON-01

---

## PHI (Protected Health Information) Fields

The following fields are classified as PHI and require encryption at rest:

| Field | Table | Classification | Encryption |
|---|---|---|---|
| `soap_subjective` | `encounter` | PHI | AES-256 (app layer) |
| `soap_objective` | `encounter` | PHI | AES-256 (app layer) |
| `soap_assessment` | `encounter` | PHI | AES-256 (app layer) |
| `soap_plan` | `encounter` | PHI | AES-256 (app layer) |

**Non-PHI fields** (IDs, timestamps, enums, test names) do not require encryption.

---

## Encryption at Rest

### Server-Side (PostgreSQL)

- SOAP fields are encrypted at the **application layer** before being written to `clinical_db`.
- Encryption algorithm: **AES-256-GCM**.
- Key source: `CLINICAL_PHI_ENCRYPTION_KEY` environment variable (256-bit, stored in server secret manager, not in code).
- Decryption occurs at the application layer on read; the database never sees plaintext SOAP data.

### Android Client-Side (Offline)

- Local SQLite database uses **SQLCipher** (AES-256) for full-database encryption (SRS-INT-33).
- Encryption key is derived from the user's login credential and stored in **Android Keystore**.
- Key is never stored in app code, in `SharedPreferences`, or transmitted over the network.

---

## Data Not Stored Offline (SRS-INT-32)

The following data SHALL NOT be stored on the Android device:

- Full patient demographics beyond name and ID.
- Financial/billing records.
- Audit logs.
- Other patients' records not assigned to the current session.

---

## RBAC Matrix

| Action | DOCTOR | NURSE | ADMIN |
|---|---|---|---|
| Create encounter | ✅ | ❌ | ❌ |
| Write SOAP notes | ✅ | ❌ | ❌ |
| Record vital signs | ✅ | ✅ | ❌ |
| Add diagnoses | ✅ | ❌ | ❌ |
| Create prescription | ✅ | ❌ | ❌ |
| Create lab request | ✅ | ❌ | ❌ |
| Create referral | ✅ | ❌ | ❌ |
| Finalise encounter | ✅ | ❌ | ❌ |
| Read encounter (own patients) | ✅ | ✅ | ✅ |
| Unlock finalised encounter | ❌ | ❌ | ✅ |

The matrix is what each **role** may do. Since identity-svc migration 011 the signed token also carries the
**grants** of the account's profiles (`permissions`) and Admin-selected denials (`deniedPermissions`); an action
needs the role, the grant and no denial (`authorize()` in `src/auth/authenticate.js`). Grants never widen a role.
Required action per route: see `x-required-permission` in `openapi/openapi.yaml`. This applies to the staff routes
(`/api/v1/encounters/**`, `/api/v1/icd10/search`); `/api/v1/internal/events` uses `X-Internal-Token` and `/health*`
is public.

Claim handling: `permissions` absent → **role-only check** (tokens from an identity-svc without grant support or issued
before migration 011 was available; kept for rolling deploys and local tests). `deniedPermissions` absent → no denials.
Either claim present but not an array of strings (including `null`) → token refused (401).

**Default ADMIN profile — [PROPOSED], to confirm (OD-CLN-008):** grants `UNLOCK_ENCOUNTER` only. This restriction applies to tokens that carry `permissions` (every token from current
identity-svc); an Admin token without the claim is still checked by role and may read. Reading encounters
(`VIEW_ENCOUNTER`) is patient-level data, which the ADMIN profile excludes by default (identity-svc
security-privacy.md); an Admin who must read records needs an explicit, audited DOCTOR or NURSE profile. The role
matrix above still allows ADMIN to read, so tokens without a `permissions` claim keep the old behaviour.

---

## Transport Security

- All client-to-service communication uses **HTTPS** (TLS 1.2+).
- All service-to-service communication uses JWT bearer tokens (SRS-INT-12).
- Internal service calls include `X-Correlation-ID` for traceability (SRS-INT-24).

---

## Authentication & Session

- JWT tokens are validated on every request.
- Role is extracted from the JWT `role` claim and enforced by the RBAC middleware, together with the signed `permissions` allow-list and `deniedPermissions` veto when present (malformed claims refuse the token).
- Idle sessions are timed out per SRS-INT-10.

---

## Audit Log Privacy

PHI field values (SOAP note content) are **never included in audit log entries or structured logs**. Audit events record:
- Who performed the action (user ID)
- What action was performed (event type)
- Which encounter (encounter ID)
- When it occurred (timestamp)
- Unlock reason (for `encounter.unlocked` events)

✅ Logged: `{eventType: "encounter.soap.updated", encounterId: "uuid", userId: "uuid", timestamp: "..."}`  
❌ Never logged: `{soapSubjective: "Patient said..."}`

---

## Deployment Security (SRS-CON-01)

- On-premises deployment only; no cloud exposure.
- Database accessible only from the application process (firewall rules).
- Server runs on the internal clinic network; not exposed to the internet.
- Android tablets connect over the clinic's local WiFi only.

---

## Lab Result Visibility Gate

Lab results are exposed in the encounter view **only when** `status = AVAILABLE` (FR-CLN-08). Results in `PENDING`, `IN_PROGRESS`, or `CANCELLED` state are never returned to the client by the Clinical/EMR Service, even if present in the database.
