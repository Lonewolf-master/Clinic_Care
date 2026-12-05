# Requirements — Module M9 (Identity, Access Management, and Audit)

Extracted verbatim/faithfully from `CC-SRS-v1.0` Sections 4.9, 5.1, 5.2, 6, 7, 9, 10, 11, and 15.

---

## 1. Functional Requirements (`FR-IDN-01` – `FR-IDN-06`)

| ID | Requirement (`SHALL`) | Details & Parameters | Status |
|---|---|---|---|
| **FR-IDN-01** | Authenticate users with username and password. | Password complexity: **≥ 8 chars, ≥ 1 uppercase, ≥ 1 digit, ≥ 1 special character**. Returns short-lived JWT access token (`15 min [PROPOSED]`) + refresh token (`8 hours [PROPOSED]`). | In scope (`[PROPOSED]` lifetimes) |
| **FR-IDN-02** | Enforce role-based access control at the API Gateway level (and microservice level per `SRS-SEC-03`). | Every API request includes `Authorization: Bearer <JWT>`. Gateway validates token & extracts role before forwarding; services also validate JWT. | In scope |
| **FR-IDN-03** | Record an audit log entry for every significant system action. | Fields: `auditId` (event ID), `timestamp` (UTC), `userId`, `role`, `action`, `resourceType`, `resourceId`, `sourceIp`, `outcome` (`SUCCESS`/`FAILURE`/`DENIED`), `details`, `correlationId`. **Append-only** (not modifiable/deletable by anyone incl. Admin). **Retained ≥ 7 years**. | In scope |
| **FR-IDN-04** | Require MFA for the `ADMIN` role. | Method: **TOTP (RFC 6238)** or **SMS OTP**. | **Blocked on `OD-02`** |
| **FR-IDN-05** | Do not lock individual accounts after failed login attempts. | API Gateway throttles login and MFA verification at 10 requests per client IP per 15-minute window; excess requests receive HTTP 429 with `Retry-After`. Product Owner decision: 2026-12-05; supersedes the five-attempt account lockout. | In scope |
| **FR-IDN-06** | Allow Admin to create, modify, deactivate, and assign roles to user accounts. | Role assignment changes and user lifecycle events recorded in the audit log. | In scope |

---

## 2. Security, Privacy & Session Requirements (`SRS §10`, `§5.1`)

| ID | Requirement | Status |
|---|---|---|
| **NFR-SEC-01** | All user sessions authenticated with JWT signed using **RS256** or **HS256** (≥ 256-bit secret). | In scope |
| **SRS-SEC-01** | Access tokens expire after **15 minutes**; refresh tokens expire after **8 hours** or on logout, whichever comes first. | `[PROPOSED]` (`OD-09`) |
| **SRS-SEC-02** | Tokens on Android stored in **Android Keystore** (never `localStorage` or plaintext files). | In scope |
| **NFR-SEC-02** | Every API endpoint enforces RBAC; unauthorized role receives `HTTP 403 Forbidden`. | In scope |
| **SRS-SEC-03** | Authorisation enforced at **both** API Gateway AND each microservice (services validate JWT, never trust client-supplied role headers). | In scope |
| **SRS-SEC-04** | Clinical patient records restricted to `DOCTOR`, `NURSE`, `ADMIN` (Doctor limited to own queue/encounters). | `[PROPOSED]` |
| **SRS-SEC-05** | All client-to-server traffic uses **HTTPS (TLS 1.2+)** (self-signed acceptable on LAN `[PROPOSED]`). | In scope |
| **SRS-SEC-06** | Sensitive PII/PHI DB fields encrypted at rest (AES-256 or equivalent). | `[PROPOSED]` |
| **SRS-SEC-08** | Passwords hashed using **bcrypt with cost factor ≥ 12**; plaintext passwords never stored or logged. | In scope |
| **SRS-SEC-09** | Forgotten password reset requires **Admin intervention**, generates a **one-time temporary password**, and forces password change on first login. | In scope |
| **NFR-SEC-03** | All clinical writes, payments, user management actions, and authentication events recorded in audit log. | In scope |
| **SRS-SEC-10** | Audit log entries **SHALL NOT** be modifiable or deletable by any user including Admin; deletion attempt is a system error. | In scope |
| **SRS-SEC-12** | Patient PII/PHI **SHALL NOT** appear in API error messages. | In scope |
| **SRS-SEC-14** | Data exports (CSV/PDF) accessible to Admin only and audited. | In scope |
| **SRS-SEC-15** | Compliance with **Cameroon Law No. 2010/012** on Cybersecurity & Cybercrime reviewed by legal counsel before launch. | `[TBD]` (`OD-10`) |
| **SRS-INT-01** | Android tablet shows role-specific home screen upon login. | In scope |
| **SRS-INT-10** | Idle authenticated session times out after **30 minutes** and requires re-authentication. | `[PROPOSED]` (`OD-09`) |
| **SRS-INT-32** | Android tablets **SHALL NOT** store audit logs or user password hashes locally. | In scope |
