# Service Overview — Module M9 (Identity, Access Management, and Audit)

**Module ID:** M9  
**Responsible Microservice:** Identity Service (`identity-svc`)  
**Planned Sprint:** Sprint 2 (`CC-SRS-v1.0` §4.9)  
**Clients:** Android tablets (clinical/admin) and Desktop/Web browsers (Admin portal & reporting) via API Gateway  

---

## 1. Purpose & Core Capabilities

Module M9 is the authentication, authorization, user lifecycle, and compliance-audit backbone of ClinicCare (`CC-SRS-v1.0` §2.3, §4.9):

1. **Authentication & Session Management (`FR-IDN-01`):** Username/password login with bcrypt hashing, short-lived JWT access tokens + refresh tokens, and token revocation on logout.
2. **Role-Based Access Control (`FR-IDN-02`, `SRS-SEC-03`):** Defines 6 roles (`DOCTOR`, `NURSE`, `LABORATORY`, `PHARMACY`, `CASHIER`, `ADMIN`) enforced at both the **API Gateway** and **every downstream microservice**.
3. **Immutable Compliance Audit Log (`FR-IDN-03`, `SRS-SEC-10`):** Records every significant system action (auth events, clinical writes, payments, user/role changes, exports, sync conflicts) in an append-only store retained for **≥ 7 years**.
4. **Admin Multi-Factor Authentication (`FR-IDN-04`):** Mandatory MFA for the `ADMIN` role (`[Blocked on OD-02]`: TOTP RFC 6238 vs SMS OTP).
5. **Login Throttling & Recovery (`FR-IDN-05`, `SRS-SEC-09`):** Gateway limits login/MFA to 10 requests per client IP per 15 minutes without locking accounts; Admin-assisted forgotten password reset uses a one-time temporary password.
6. **User & Role Administration (`FR-IDN-06`):** Admin UI and APIs to create, modify, deactivate, and assign roles to clinic staff accounts.

---

## 2. Scope Boundaries

### In Scope (Owned by `identity-svc`)
- `User` entity (`userId`, credentials, `role`, `isActive`, MFA state; legacy lock fields are cleared by migration 010).
- `AuditLog` entity (`auditId`, timestamp, actor, role, action, resource, IP, outcome, details, correlationId).
- Refresh token / session revocation store.
- Auth endpoints (`INT-IDN-01..03`), Admin User Management, Admin Audit Log Viewer, and Token Validation / JWKS for API Gateway & services.

### Out of Scope (Owned by Other Modules)
- **Patient Records (`M1`):** Patient demographics live in Patient Service (note `SRS §6.2`: Patient Service may link an Admin-created user-patient reference if applicable, via sync REST).
- **Clinical / Billing / Appointment / Lab / Pharmacy Data:** Owned by their respective services; those services validate JWTs locally and emit audit events/calls to M9.
- **SMS Gateway Delivery (`M10`):** Notification Service owns SMS provider integration (`OD-05`), if SMS OTP is selected under `OD-02`.
- **Android Keystore & SQLCipher (`M10 SYN` / Client):** Android app enforces local token storage (`SRS-SEC-02`) and local 8-hour offline session extension (`SRS §7.1`).

---

## 3. System-Wide Role & Permission Matrix (`SRS §2.4` & `§3.2`)

Identity Service manages these **6 exact RBAC roles**:

| Capability / Module | `DOCTOR` | `NURSE` | `LABORATORY` | `PHARMACY` | `CASHIER` | `ADMIN` |
|---|---|---|---|---|---|---|
| **Patient — View** | ✓ | ✓ | ✓ (limited) | ✓ (limited) | ✓ (limited) | ✓ |
| **Patient — Register/Edit** | — | ✓ | — | — | — | ✓ |
| **Appointments — View** | ✓ | ✓ | — | — | ✓ | ✓ |
| **Appointments — Book/Manage** | — | ✓ | — | — | — | ✓ |
| **EMR — Read own patients** | ✓ | Read-only | — | — | — | ✓ |
| **EMR — Write / SOAP notes** | ✓ | — | — | — | — | — |
| **Lab — Order tests** | ✓ | — | — | — | — | — |
| **Lab — Receive / Enter results** | — | — | ✓ | — | — | — |
| **Pharmacy — Formulary (read)** | ✓ (to prescribe; migration 020) | — | — | ✓ | — | ✓ |
| **Pharmacy — Dispense** | — | — | — | ✓ | — | — |
| **Pharmacy — Inventory** | — | — | — | ✓ | — | ✓ |
| **Billing — View invoice** | ✓ | — | — | — | ✓ | ✓ |
| **Billing — Create invoice** | — | — | — | — | ✓ | ✓ |
| **Billing — Process payment** | — | — | — | — | ✓ | — |
| **Maternity — Read** | ✓ | ✓ | — | — | — | ✓ |
| **Maternity — Write** | ✓ | ✓ | — | — | — | — |
| **Reports — Clinical** | ✓ | — | — | — | — | ✓ |
| **Reports — Financial / Operational** | — | — | — | — | — | ✓ |
| **User Management (`M9`)** | — | — | — | — | — | ✓ |
| **System Configuration (`M9` / Global)** | — | — | — | — | — | ✓ |
| **Audit Log — View (`M9`)** | — | — | — | — | — | ✓ |
