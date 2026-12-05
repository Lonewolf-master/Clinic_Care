# Module 9: Administration, Security & Audit

**System:** ClinicCare — Patient Management System

**Client:** Santé Plus Polyclinic, Bamenda, Cameroon

**Responsible Microservices:** Identity & Access Service (`identity-service`) & Audit & Governance Service (`audit-service`)

**Target Delivery:** Sprint 1 (Core IAM/RBAC) & Sprint 8 (Advanced Audit, Configuration & Emergency Overrides)

**Baseline Sources:** ClinicCare FRS v1.0 (§5.9) & ClinicCare SRS v1.0 (§4.9, §5.2, §6.2, §7.1, §8.6, §11.1–11.5, §14, §15, §16, §17)

## 1. Module Overview & Objectives

### 1.1 Module Overview

The Administration, Security & Audit module provides centralized Identity and Access Management (IAM), Role-Based Access Control (RBAC), system configuration governance, and tamper-evident compliance auditing across the entire ClinicCare platform at Santé Plus Polyclinic. Implemented via `identity-service` and `audit-service`, this module authenticates all clinical and operational personnel using short-lived JSON Web Tokens (JWT), enforces strict least-privilege role boundaries across every microservice endpoint, captures immutable append-only audit trails for all Protected Health Information (PHI) access and sensitive state changes, and provides administrators with secure controls for staff onboarding, password policy enforcement, clinic tariff/parameter configuration, and emergency record unlock governance.

### 1.2 Objectives

* **Centralized Authentication & Session Security:** Authenticate staff via username/password (Argon2id/bcrypt hashed) issuing signed RS256 JWT access tokens (15-minute TTL) and revocable refresh tokens (8-hour shift TTL), with automatic screen/session lock after 15 minutes of inactivity.
* **Strict Role-Based Access Control (RBAC):** Enforce granular least-privilege authorization across the 6 canonical ClinicCare roles (`Admin`, `Doctor`, `Nurse`, `Receptionist`, `Pharmacist`, `Laboratory`, `Cashier`) at both the API Gateway and individual microservice layers.
* **Immutable Append-Only Audit Trail:** Record every login event, PHI read/write access, prescription/lab order, dispensing action, payment settlement, and administrative override in a write-once, append-only audit store with cryptographic hash chaining.
* **Controlled Emergency Unlock & Break-Glass Governance:** Provide a strictly audited Admin emergency unlock workflow for finalized clinical records (`FINALIZED` encounters) requiring mandatory justification and triggering security alerts.
* **Centralized Clinic Configuration & Backup Governance:** Enable administrators to manage clinic profile metadata, operating hours, localization defaults (`EN`/`FR`), security thresholds, and automated encrypted backup verification.

## 2. Actors, Consumers & Preconditions

### 2.1 Actors & Service Consumers

* **Primary Actor:** **System Administrator (`Admin`)** — Creates and deactivates staff user accounts, assigns/revokes roles, triggers forced password resets, views and filters immutable audit logs, configures clinic-wide system parameters, and executes audited emergency record unlocks.
* **All Authenticated Staff Roles (`Doctor`, `Nurse`, `Receptionist`, `Pharmacist`, `Laboratory`, `Cashier`):** Authenticate via login screen, manage their own password changes, trigger manual screen lock, and generate audit events during routine clinical/operational workflows.
* **Platform Infrastructure & Microservices:**
  * **API Gateway:** Validates JWT signatures, expiration, and role claims on every inbound `/api/v1/*` request and injects `X-User-Id`, `X-User-Role`, and `X-Correlation-ID` headers.
  * **All Domain Microservices (`patient`, `appointment`, `clinical`, `laboratory`, `pharmacy`, `billing`, `reporting`, `notification`, `sync`):** Emit structured `audit.event.recorded` messages asynchronously (with synchronous fallback for critical PHI/security actions).

### 2.2 Preconditions

| Operation | Required Precondition | Authorized Role(s) |
| :--- | :--- | :--- |
| **User Login & Token Issuance** | User account exists with `status = ACTIVE` and failed login counter $< 5$. | Any Registered Staff User |
| **Create / Modify / Deactivate User** | Requesting user is authenticated with `Admin` role; target username is unique. | `Admin` only |
| **Assign / Revoke User Role** | User account exists; at least one `ACTIVE` `Admin` account remains in the system. | `Admin` only |
| **Query / Export Audit Logs** | Requesting user is authenticated with `Admin` role; query logged as an audit event itself. | `Admin` only |
| **Execute Emergency Record Unlock** | Target record is locked (`FINALIZED`); mandatory justification ($\ge 20$ chars) supplied. | `Admin` only |
| **Update Clinic System Settings** | Requesting user is authenticated with `Admin` role; configuration passes schema validation. | `Admin` only |

## 3. Functional Requirements (Consolidated FRS & SRS)

> **Preservation & Traceability Note:** Both original FRS identifiers (`FR-ADM-01` through `FR-ADM-12`) and formalized SRS identifiers (`FR-ADM-01` through `FR-ADM-08`, `SRS-SEC-01` through `SRS-SEC-07`) are preserved below to maintain 100% requirements traceability.

### 3.1 FRS Baseline Requirements (`FR-ADM-01` to `FR-ADM-12`)

| Req. ID | Requirement Description | Actor | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| **FR-ADM-01** (FRS) | Allow `Admin` to create new staff user accounts with full name, username, staff ID, email/phone, assigned role(s), and temporary initial password. | Admin | Must Have | User created with `mustChangePassword = true`; audit event logged. |
| **FR-ADM-02** (FRS) | Allow `Admin` to edit user profile details, update role assignments, and activate or deactivate (`SUSPENDED`/`DEACTIVATED`) staff accounts immediately. | Admin | Must Have | Deactivated user's active JWT/refresh tokens are revoked within $\le 30$ seconds. |
| **FR-ADM-03** (FRS) | Enforce strong password policies (minimum 10 characters, uppercase, lowercase, digit, special character) and mandatory password change on first login. | System, All Staff | Must Have | Weak passwords rejected with clear bilingual (`EN`/`FR`) validation guidance. |
| **FR-ADM-04** (FRS) | Authenticate users via username and password and issue role-scoped session tokens; do not lock individual accounts after failed logins. | System, All Staff | Must Have | API Gateway allows 10 login/MFA requests per client IP per 15-minute window; excess requests receive HTTP 429 with `Retry-After`. Product Owner decision, 2026-12-05. |
| **FR-ADM-05** (FRS) | Enforce strict Role-Based Access Control (RBAC) across all UI routes and backend API endpoints, returning HTTP `403 Forbidden` for unauthorized actions. | System | Must Have | Non-authorized roles cannot view or invoke restricted endpoints. |
| **FR-ADM-06** (FRS) | Automatically lock inactive user sessions after 15 minutes of idle time (configurable 5–30 min) and provide a one-click manual screen lock button on tablets/desktops. | System, All Staff | Must Have | Screen locks cleanly without losing unsaved local draft state; re-authentication required. |
| **FR-ADM-07** (FRS) | Record an immutable audit log entry for every authentication event, PHI view/create/update, prescription, lab validation, dispensing, payment, and configuration change. | System | Must Have | Audit entries cannot be edited or deleted by any user, including `Admin`. |
| **FR-ADM-08** (FRS) | Provide an Audit Log Viewer allowing `Admin` to search and filter audit events by date/time range, actor `userId`, action type, target entity ID, and outcome (`SUCCESS`/`DENIED`). | Admin | Must Have | Filtered results display within $\le 3$ seconds with full metadata inspection. |
| **FR-ADM-09** (FRS) | Allow `Admin` to configure clinic-level system settings: clinic name/address/contact header, default currency (`XAF`), supported languages (`EN`/`FR`), and alert thresholds. | Admin | Should Have | Updated clinic headers reflect immediately on printed receipts and lab/clinical reports. |
| **FR-ADM-10** (FRS) | Provide an audited Emergency Unlock ("Break-Glass") function allowing `Admin` to unlock a finalized clinical encounter when an authorized amendment is required. | Admin | Must Have `[PO]` | Requires mandatory reason text; logs `EMERGENCY_UNLOCK` with before/after state. |
| **FR-ADM-11** (FRS) | Display system health and backup status dashboard showing microservice availability, database backup timestamps, and offline sync queue backlog. | Admin | Should Have | Admin can verify last successful encrypted backup and overall LAN cluster health. |
| **FR-ADM-12** (FRS) | Prevent deletion of historical clinical, financial, or user records; enforce soft-deactivation (`DEACTIVATED` / `ARCHIVED`) to preserve referential integrity. | System | Must Have | Hard SQL `DELETE` prohibited on user, patient, clinical, lab, pharmacy, and billing tables. |

### 3.2 SRS Formalized & Expanded Specifications (`FR-ADM-01` to `FR-ADM-08`)

| SRS ID | Capability | Owning Service | Detailed SRS Specification & Constraints |
| :--- | :--- | :--- | :--- |
| **FR-ADM-01** (SRS) | Staff Identity Lifecycle Management | Identity Svc | Manages user provisioning, role assignment (`Admin`, `Doctor`, `Nurse`, `Receptionist`, `Pharmacist`, `Laboratory`, `Cashier`), status transitions (`ACTIVE`, `LOCKED`, `DEACTIVATED`), and forced password resets. |
| **FR-ADM-02** (SRS) | RS256 JWT Authentication & Token Rotation | Identity Svc | Hashes passwords using Argon2id (or bcrypt cost $\ge 12$). Issues short-lived RS256 JWT access tokens ($15\text{ min}$) and rotating refresh tokens ($8\text{ hr}$) bound to device/session ID. |
| **FR-ADM-03** (SRS) | Fine-Grained RBAC Policy Enforcement | Identity Svc / Gateway | Enforces declarative permission matrix across all `/api/v1/*` endpoints. Denies privilege escalation and logs all `403 Forbidden` access attempts to `audit-service`. |
| **FR-ADM-04** (SRS) | Shared-Tablet Fast Lock & Re-Auth | Identity Svc / Client | Supports 15-minute idle lock and instant manual lock on shared ward/triage tablets, clearing decrypted memory buffers while preserving encrypted SQLite drafts. |
| **FR-ADM-05** (SRS) | Tamper-Evident Append-Only Audit Store | Audit Svc | Persists `AuditEvent` records in a write-once store with SHA-256 hash chaining (`previousHash` $\rightarrow$ `eventHash`) to detect any out-of-band database tampering. |
| **FR-ADM-06** (SRS) | Audit Search, Forensics & Compliance Export | Audit Svc | Provides multi-criteria audit search and signed `CSV`/`PDF` compliance export for `Admin` review. |
| **FR-ADM-07** (SRS) | Break-Glass Emergency Unlock Workflow | Identity / Clinical Svc | Allows `Admin` to temporarily re-open a `FINALIZED` encounter (`status = UNLOCKED_FOR_AMENDMENT`) with mandatory justification ($\ge 20\text{ chars}$), logging high-severity security alert. |
| **FR-ADM-08** (SRS) | Centralized System Configuration & Backup Monitor | Identity / Admin Svc | Manages versioned key-value clinic settings (clinic header, expiry warning days, discount caps, session timeout) and surfaces automated daily backup verification status. |

## 4. Primary Use Case: `UC-ADM-01` — Provision Staff Account & Enforce RBAC Governance

| Attribute | Specification Detail |
| :--- | :--- |
| **Use Case ID & Name** | `UC-ADM-01`: Provision Staff Account & Enforce RBAC Governance |
| **Primary Actor** | System Administrator (`Admin`) |
| **Secondary Actors** | Newly Provisioned Staff Member, Identity Service, Audit Service |
| **Description** | An administrator creates a new staff account, assigns the appropriate clinical or operational role, and enforces first-login password rotation and role-scoped access control. |
| **Preconditions** | Administrator is authenticated with an `ACTIVE` `Admin` JWT session. |
| **Trigger** | Administrator navigates to Administration $\rightarrow$ User Management and clicks **Create User**. |
| **Main Success Flow** | 1. Administrator enters staff full name, unique username, professional license/staff ID, role (`Doctor`, `Nurse`, `Pharmacist`, `Laboratory`, `Receptionist`, or `Cashier`), and temporary password.<br>2. System validates password complexity and username uniqueness.<br>3. Identity Service hashes the password with Argon2id, persists the `User` record with `mustChangePassword = true`, and emits `user.created.v1` to `audit-service`.<br>4. Staff member logs in with temporary credentials; system prompts for a new permanent password before granting access to clinical/operational modules.<br>5. API Gateway and microservices enforce role permissions on every subsequent API request. |
| **Alternative Flows** | **Alt-A (Role Revocation / Offboarding):** Administrator sets user status to `DEACTIVATED`; Identity Service immediately invalidates active refresh tokens and blocks further logins while preserving historical attribution on past consultations/receipts. |
| **Exception Flows** | **Exc-1 (Duplicate Username):** System returns HTTP `409 ERR_CONFLICT` and prompts for a distinct username.<br>**Exc-2 (Privilege Escalation Attempt):** Non-Admin user attempts `POST /api/v1/admin/users`; API Gateway rejects with HTTP `403 ERR_FORBIDDEN` and logs security violation in `audit-service`. |
| **Postconditions** | User account is active with least-privilege RBAC enforced; complete provisioning lifecycle is permanently recorded in the immutable audit trail. |

## 5. Security, Governance & Audit Business Rules

| Rule ID | Rule Name | Rule Definition | Status |
| :--- | :--- | :--- | :--- |
| **BR-ADM-01 / SRS-SEC-01** | Default-Deny RBAC | Every API endpoint and UI route SHALL deny access by default unless explicitly permitted for the authenticated user's assigned role(s). | Confirmed |
| **BR-ADM-02 / SRS-SEC-02** | Zero Hard Deletion | User accounts, patient records, clinical encounters, lab reports, stock movements, and financial invoices SHALL NEVER be physically deleted; only logical deactivation/voiding is permitted. | Confirmed |
| **BR-ADM-03 / SRS-SEC-03** | Immutable Hash-Chained Audit Log | Audit log records SHALL be strictly append-only; no database role or application endpoint may expose `UPDATE` or `DELETE` operations on `AuditEvent` records. | Confirmed |
| **BR-ADM-04 / SRS-SEC-05** | Brute-Force Lockout | Five (5) consecutive failed login attempts SHALL lock the target account for 15 minutes (or until `Admin` unlock) and generate a `SECURITY_ALERT` audit entry. | Confirmed |
| **BR-ADM-05 / SRS-SEC-07** | Encryption in Transit & at Rest | All LAN/WAN traffic SHALL use TLS 1.3; databases and local tablet SQLite offline stores SHALL use AES-256 / SQLCipher encryption. | Confirmed |
| **BR-ADM-06** | Last-Admin Protection | The system SHALL block deactivation or role removal of the final remaining `ACTIVE` `Admin` user to prevent administrative lockout. | Confirmed |

## 6. Logical Data Dictionary (Identity & Audit Service Entities)

### 6.1 `User` & `RoleAssignment` Entities (`identity-service`)

| Field Name | Entity | Type | Mand. | Sens. | Validation & Business Constraints |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `userId` | `User` | UUID | Yes | No | System-generated UUID v4; primary key referenced across all microservices. |
| `username` | `User` | String | Yes | No | Unique alphanumeric/dot identifier (3–50 chars, case-insensitive). |
| `fullName` | `User` | String | Yes | No | Staff legal/professional display name (max 150 chars). |
| `staffCode` | `User` | String | No | No | Optional Polyclinic employee ID or medical/nursing council registration number. |
| `passwordHash` | `User` | String | Yes | Yes | Argon2id salted cryptographic hash; never returned in API responses. |
| `role` | `User` | Enum | Yes | No | `ADMIN`, `DOCTOR`, `NURSE`, `RECEPTIONIST`, `PHARMACIST`, `LABORATORY`, `CASHIER`. |
| `status` | `User` | Enum | Yes | No | Default: `ACTIVE`. Allowed: `ACTIVE`, `LOCKED`, `DEACTIVATED`. |
| `mustChangePassword` | `User` | Boolean | Yes | No | Default: `true` on creation or Admin password reset. |
| `failedLoginAttempts` | `User` | Integer | Yes | No | Default: `0`; resets to `0` upon successful authentication. |
| `lastLoginAt` | `User` | DateTime | No | No | ISO 8601 UTC timestamp of most recent successful login. |

### 6.2 `AuditEvent` Entity (`audit-service`)

| Field Name | Entity | Type | Mand. | Sens. | Validation & Business Constraints |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `auditId` | `AuditEvent` | UUID | Yes | No | System-generated UUID v4; primary key. |
| `occurredAt` | `AuditEvent` | DateTime | Yes | No | ISO 8601 UTC server timestamp. |
| `actorUserId` | `AuditEvent` | UUID | Yes | No | `userId` of initiating user (or `SYSTEM` UUID for background jobs). |
| `actorRole` | `AuditEvent` | String | Yes | No | Role active at time of action. |
| `actionType` | `AuditEvent` | Enum | Yes | No | e.g., `AUTH_LOGIN`, `AUTH_FAILED`, `PHI_VIEW`, `ENCOUNTER_FINALIZE`, `EMERGENCY_UNLOCK`, `USER_ROLE_CHANGE`, `CREDIT_NOTE_ISSUED`. |
| `resourceType` | `AuditEvent` | String | Yes | No | Target entity class (`Patient`, `Encounter`, `LabRequest`, `Invoice`, `User`). |
| `resourceId` | `AuditEvent` | String | Yes | No | Primary key of affected entity. |
| `outcome` | `AuditEvent` | Enum | Yes | No | `SUCCESS` or `DENIED`. |
| `clientIp / deviceId` | `AuditEvent` | String | No | No | Source LAN IP address and tablet/workstation device identifier. |
| `metadata` | `AuditEvent` | JSON | No | Yes | Structured diff/justification (PHI-minimized; no raw passwords or tokens). |
| `eventHash` | `AuditEvent` | String | Yes | No | SHA-256 tamper-detection digest chained to prior record (`prevHash`). |

## 7. REST API & Domain Event Contracts

| Method | Endpoint Path `[PROPOSED]` | Caller / Consumer | Purpose & Behavior |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Public (Unauthenticated) | Validate credentials, issue RS256 JWT access + refresh tokens, log `AUTH_LOGIN`. |
| `POST` | `/api/v1/auth/refresh` | Authenticated Staff | Rotate refresh token and issue fresh 15-minute JWT access token. |
| `POST` | `/api/v1/auth/change-password` | Authenticated Staff | Validate current password and update to compliant new password. |
| `GET / POST` | `/api/v1/admin/users` | `Admin` | List staff accounts or create new user with initial temporary password. |
| `PATCH` | `/api/v1/admin/users/{userId}` | `Admin` | Update role, profile, or status (`ACTIVE` / `DEACTIVATED`), revoking active sessions. |
| `GET` | `/api/v1/admin/audit-logs` | `Admin` | Search and paginate immutable audit logs by date, actor, action, and resource. |
| `POST` | `/api/v1/admin/encounters/{id}/unlock` | `Admin` | Execute audited Break-Glass unlock on a `FINALIZED` encounter with mandatory reason. |
| `GET / PUT` | `/api/v1/admin/settings` | `Admin` | Retrieve or update clinic-wide system configuration parameters. |

## 8. User Interface, Error Handling & Verification

### 8.1 User Interface Requirements

* **Unified Login & Tablet Quick-Lock Screen:** Bilingual (`EN`/`FR`) login interface with clear lockout feedback and a persistent top-bar **Lock Screen** button for shared clinical tablets.
* **User & Role Management Console (`Admin`):** Searchable staff directory with status badges (`ACTIVE`, `LOCKED`, `DEACTIVATED`), role assignment dropdowns, one-click password reset, and deactivation confirmation modal.
* **Audit Log Explorer (`Admin`):** Filterable forensic table (`Date Range`, `User`, `Action`, `Resource ID`, `Outcome`) with expandable JSON metadata drawer and `CSV`/`PDF` export buttons.
* **System Settings & Health Panel (`Admin`):** Tabbed configuration editor for Clinic Letterhead/Contact info, Security/Timeout settings, Pharmacy/Billing thresholds, and live Backup/Sync status indicators.

### 8.2 Validation & Error Handling Matrix

| Error / Exception Scenario | HTTP / Error Code | System Response & Recovery |
| :--- | :--- | :--- |
| Invalid username or password | `401 ERR_UNAUTHORIZED` | Increment `failedLoginAttempts`; return generic invalid credentials message (no user enumeration). |
| More than 10 login/MFA requests from one IP within 15 minutes | `429 ERR_RATE_LIMITED` | Temporarily throttle that client IP and return `Retry-After`; never lock the user account. |
| Role lacks permission for requested route/API | `403 ERR_FORBIDDEN` | Block execution; display localized access-denied banner; log `DENIED` audit event. |
| Attempt to deactivate the last `ACTIVE` `Admin` | `422 ERR_BUSINESS_RULE` | Block deactivation; display *"At least one active Administrator must remain"*. |
| Break-glass unlock submitted without valid reason | `422 ERR_VALIDATION` | Reject unlock; require $\ge 20$-character clinical/administrative justification. |

### 8.3 Verification & Acceptance Test Coverage

| Test Case ID | Target Requirement(s) | Verification Method & Expected Outcome |
| :--- | :--- | :--- |
| **TC-ADM-001** | `FR-ADM-01`, `FR-ADM-03` | **Test (T):** Create user with weak password (expect `422`); create with valid password; verify forced password change on first login. |
| **TC-ADM-002** | `FR-ADM-04`, `SRS-SEC-05` | **Security Test (T):** Execute 5 invalid login attempts; verify account locks (`423`) and `AUTH_FAILED` audit entries are recorded. |
| **TC-ADM-003** | `FR-ADM-05`, `SRS-SEC-01` | **Security Test (T):** Attempt cross-role API calls (`Receptionist` $\rightarrow$ EMR SOAP, `Nurse` $\rightarrow$ Billing, `Doctor` $\rightarrow$ User Admin); verify all return `403 Forbidden`. |
| **TC-ADM-004** | `FR-ADM-07`, `FR-ADM-08`, `SRS-SEC-03` | **Inspection & Test (I + T):** Perform PHI read, prescription, and payment; verify audit entries appear in Audit Explorer and reject `UPDATE`/`DELETE`. |
| **TC-ADM-005** | `FR-ADM-10`, `FR-ADM-07 (SRS)` | **Test (T):** Execute Admin emergency unlock on a `FINALIZED` encounter with mandatory justification; verify unlock and `EMERGENCY_UNLOCK` audit record. |