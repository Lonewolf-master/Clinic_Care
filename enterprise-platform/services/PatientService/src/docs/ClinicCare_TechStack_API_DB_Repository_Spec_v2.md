ClinicCare PMS v2.0 — Segregated Patient Portal & Clinical/Admin Architecture | Santé Plus Polyclinic

> **CLINICCARE — PATIENT MANAGEMENT SYSTEM**
>
> Segregated Dual-Frontend Microservice Architecture (Standalone Patient Web-App MVC & Clinical/Admin Portal), Complete REST API, Neon PostgreSQL Schema & MVC Repository Structure
>
> Prepared for: Santé Plus Polyclinic, Bamenda, Cameroon  |  Supplier: NovaCode Solutions  |  Version 2.0  |  December 2026

| **Attribute** | **Specification Details** |
| --- | --- |
| **System Name** | ClinicCare — Distributed Outpatient & Maternity Patient Management System |
| **Client Facility** | Santé Plus Polyclinic (45-bed facility, ~180 outpatients/day), Bamenda, Cameroon |
| **Product Owner** | Dr. Ngwa Mirabel (Medical Director, Santé Plus Polyclinic) |
| **Engineering Supplier** | NovaCode Solutions (4-Developer Team, Bamenda) |
| **Architecture Revision** | v2.0 — Strict Segregation of Patient Web-App MVC from Clinical/Administrative Services |
| **Primary Stack** | PostgreSQL (Neon) · Node.js / Express REST API · Dual React + ViteJS + TailwindCSS Apps · Fapshi API |
| **Security Boundary** | Dedicated Patient Edge Gateway & Patient Identity Realm; Zero Network/Token Reachability to Admin Services |
| **Document Palette** | Strict Monochrome Black & White (#000000 Ink, #FFFFFF Canvas, #F2F2F2 Zebra Shading) |

**1. SEGREGATED DUAL-WEB-APP ARCHITECTURE & TECHNOLOGY STACK**

To enforce zero-trust security boundaries and prevent patients from reaching administrative or internal clinical control planes, ClinicCare v2.0 decouples the Patient module into its own standalone React + ViteJS + TailwindCSS web application (patient-portal-web) backed by a dedicated Patient Edge Gateway (Port 8080). Clinical staff (Doctors, Nurses, Lab, Pharmacy, Cashiers) and Administrators operate on a separate internal Clinical/Admin web application (clinic-staff-web) routed exclusively through the Internal Staff API Gateway (Port 8000).

**1.1 Security Isolation & Zero-Access Enforcement Best Practices**

- **1. Hard Gateway Perimeter Separation:** Network & Gateway Isolation: The Patient Edge Gateway (Port 8080) only mounts upstream routes to Patient Self-Service, Public Appointment Slots, Patient Billing/Fapshi Checkout, and Patient Notifications. It contains zero route definitions or upstream DNS mappings for Identity Admin (/users, /audit), Reporting, Pharmacy Inventory, Lab Worklists, or Sync Conflict endpoints.

- **2. Cryptographic Token & Audience Isolation:** Separate JWT Signing Keys & Audience Claims: Patient tokens are signed with PATIENT_JWT_SECRET and carry aud: 'cliniccare-patient-portal' and role: 'PATIENT'. Staff/Admin tokens are signed with a completely distinct STAFF_JWT_SECRET and carry aud: 'cliniccare-staff-portal'. Even if a patient token were replayed against the Staff Gateway (Port 8000), signature and audience verification immediately reject it with HTTP 401/403.

- **3. Strict Object-Level Ownership (Anti-IDOR):** Row-Level & Ownership Scoped Authorization (BOLA/IDOR Prevention): Every Patient Portal endpoint extracts patientId strictly from the verified JWT sub claim—never trusting client-supplied patientId path or query parameters—ensuring a patient can only read/mutate their own profile, appointments, validated lab reports, and invoices.

- **4. Credential & Schema Segregation:** Dedicated Database Schemas & Least-Privilege Roles: In Neon PostgreSQL, patient_auth_svc (patient credentials/OTP) is physically separated from identity_db (staff/admin accounts and audit logs). Database connection roles are scoped per microservice with zero cross-schema SELECT/UPDATE privileges.

**1.2 Core Technology Stack Specification**

| **Layer / Domain** | **Selected Technology** | **Version / Standard** | **Architectural Justification & SRS/FRS Alignment** |
| --- | --- | --- | --- |
| **Primary Database** | PostgreSQL on Neon (Serverless Postgres) | PostgreSQL 16+ (Isolated Neon Schemas) | Database-per-service isolation; ACID transactions for atomic pharmacy dispensing (FR-PHA-06) and idempotent Fapshi billing (FR-BIL-06); GIN trigram indexes for <2s search across 50,000+ patients. |
| **Backend Runtime & API** | Node.js + Express.js | Node.js >= 18 LTS, Express 4.x | Unified JS/TS runtime across 13 microservices/gateways; lightweight footprint for local clinic LAN + Neon cloud sync. |
| **Dual API Gateways** | Patient Edge Gateway (8080) & Staff API Gateway (8000) | Express Proxy + Helmet + Rate-Limiter | Enforces hard network boundary: patients are physically isolated from admin/clinical management services. |
| **Patient Web-App (MVC)** | React + ViteJS + TailwindCSS (Standalone App) | React 18+, Vite 5+, TailwindCSS 3.4+ | Dedicated monochrome Patient Portal (self-registration, appointment booking, queue tracker, Fapshi Mobile Money bill pay, validated lab/Rx viewer). |
| **Clinical/Admin Web-App** | React + ViteJS + TailwindCSS (Internal PWA) | React 18+, Vite 5+, TailwindCSS 3.4+ | Dedicated monochrome Staff/Admin workstation for 10-inch Android tablets & desktops with IndexedDB offline-first sync. |
| **Payment Gateway** | Fapshi Payment API | Fapshi REST API v2 (Cameroon) | Processes MTN Mobile Money (FR-BIL-03) and Orange Money (FR-BIL-04) in XAF for both Cashier desk checkout and Patient Portal self-payment. |
| **Authentication & Audit** | Dual JWT Realms + bcrypt + Admin TOTP MFA | RFC 7519, RFC 6238, bcrypt cost >=12 | Isolated patient vs. staff JWT secrets; mandatory Admin TOTP MFA (FR-IDN-04); immutable 7-year audit log (FR-IDN-03). |

**1.3 Complete Microservice & Gateway Topology (13 Nodes)**

| **#** | **Service / Gateway** | **Port** | **Access Perimeter** | **Owned Neon Schema & Core Responsibilities** |
| --- | --- | --- | --- | --- |
| **00** | Patient Edge Gateway | 8080 | Public / Patient Web-App Only | Stateless. Verifies PATIENT_JWT_SECRET; routes ONLY to /patient-auth, /patient-portal/*, /public/doctors, and /payments/fapshi-webhook. Zero route to Admin/Staff APIs. |
| **01** | Staff API Gateway | 8000 | Internal LAN / Staff & Admin App | Stateless. Verifies STAFF_JWT_SECRET; enforces 6-role RBAC matrix; routes clinical, lab, pharmacy, billing, reporting, sync, and admin traffic. |
| **02** | Identity & Admin Service | 8001 | Staff Gateway ONLY (Blocked from Patient) | identity_db. Staff/Admin users, 6 RBAC roles, Admin TOTP MFA, account lockout, immutable 7-year audit logs. Completely unreachable from Port 8080. |
| **03** | Patient Service | 8002 | Dual-Scoped (Patient Self vs Staff) | patient_svc & patient_auth_svc. Central registry, CC-YYYY-NNNNNN-C generator, deduplication, patient portal login/OTP, demographic self-service. |
| **04** | Appointment Service | 8003 | Dual-Scoped (Self-Book vs Queue Mgmt) | appointment_db. Doctor schedules, anti-double-booking, patient self-booking, daily walk-in/checked-in queue state machine. |
| **05** | Clinical / EMR Service | 8004 | Staff Gateway (Read-only Rx/Summary for Patient) | clinical_db. Encounters, SOAP notes, vitals, offline ICD-10, prescriptions, lab orders, referrals, encounter finalization. |
| **06** | Laboratory Service | 8005 | Staff Gateway (Validated Reports to Patient) | laboratory_db. Test catalogue, lab worklist, specimen tracking, result entry, mandatory validation gate. |
| **07** | Pharmacy Service | 8006 | Staff Gateway ONLY | pharmacy_db. Unit-level medicine catalogue, FEFO batch expiry tracking, atomic dispensing, low-stock alerts. |
| **08** | Billing Service | 8007 | Dual-Scoped (Cashier + Patient Fapshi Pay) | billing_db. Itemized XAF invoices, cash payments, Fapshi Mobile Money initiation & webhooks, receipts, idempotency keys. |
| **09** | Maternity / ANC Service | 8008 | Staff Gateway (Read-only ANC Card for Patient) | maternity_db. Pregnancy enrollments (LMP, EDD, gravida/parity), WHO ANC visits, risk flags, labour partographs, delivery outcomes. |
| **10** | Reporting Service | 8009 | Staff Gateway ONLY | reporting_db. CQRS event-driven materialized views, clinical/operational/financial dashboards, District Health reports. |
| **11** | Notification Service | 8010 | Internal Event Bus + Scoped Self-Alerts | notification_db. Bilingual (EN/FR) SMS reminders (24h appointment/ANC, queue alerts) & in-app notifications. |
| **12** | Synchronisation Service | 8011 | Staff Gateway ONLY (Clinical Tablets) | sync_db. Tablet offline batch push/pull, provisional-to-server UUID reconciliation, conflict resolution. |

**2. COMPLETE REST API SPECIFICATION (SEGREGATED GATEWAYS)**

ClinicCare exposes two strictly separated API planes: (A) the Patient Portal REST API (/api/v1/patient-portal/*) served via the Patient Edge Gateway (Port 8080), and (B) the Clinical & Administrative REST API (/api/v1/*) served via the Staff API Gateway (Port 8000). All responses adhere to the standard JSON envelope (SRS-INT-11):

```text
Success (200/201): { "status": "success", "data": { ... }, "meta": { "requestId": "uuid", "timestamp": "2026-12-04T01:21:00Z" } }
Error (4xx/5xx):   { "status": "error",   "error": { "code": "ERR_FORBIDDEN", "message": "...", "fields": [], "requestId": "uuid", "timestamp": "..." } }
```

**2.1 Standalone Patient Web-App API — Patient Edge Gateway (Port 8080)**

| **Method** | **Endpoint Path** | **Authorized Roles / Scope** | **Description & Security / Payload Rules** |
| --- | --- | --- | --- |
| **POST** | /api/v1/patient-auth/register | Public (Patient) | Self-registration { firstName, lastName, dateOfBirth, sex, phoneNumber, nextOfKinName, nextOfKinPhone, preferredLanguage, password }; generates CC-YYYY-NNNNNN-C ID. |
| **POST** | /api/v1/patient-auth/login | Public (Patient) | Authenticate patient via { clinicIdOrPhone, password }; issues PATIENT-scoped JWT (aud: 'cliniccare-patient-portal'). Never accepts staff credentials. |
| **POST** | /api/v1/patient-auth/otp/request | Public (Patient) | Request SMS one-time verification code to registered Cameroon phone (6XXXXXXXX) for password reset or account claim. |
| **POST** | /api/v1/patient-auth/otp/verify | Public (Patient) | Verify SMS OTP and issue short-lived password-reset or portal session token. |
| **POST** | /api/v1/patient-auth/logout | PATIENT (Self) | Revoke active patient refresh token. |
| **GET** | /api/v1/patient-portal/me | PATIENT (Self) | Retrieve own demographic profile, clinicId, blood group, and digital QR/barcode card data (patientId extracted strictly from JWT). |
| **PATCH** | /api/v1/patient-portal/me | PATIENT (Self) | Update own contact details { phoneNumber, alternatePhone, address, nextOfKinName, nextOfKinPhone, preferredLanguage }. |
| **POST** | /api/v1/patient-portal/me/photo | PATIENT (Self) | Upload own profile photograph (JPEG <= 2MB). |
| **GET** | /api/v1/patient-portal/doctors | PATIENT (Self) | List active consulting doctors (name, specialty, available slots) for appointment booking (excludes internal staff usernames/roles). |
| **GET** | /api/v1/patient-portal/appointments | PATIENT (Self) | List own upcoming and historical appointments (?status=). |
| **POST** | /api/v1/patient-portal/appointments | PATIENT (Self) | Self-book an appointment { doctorId, appointmentDate, timeSlot, appointmentType, reason }; prevents double-booking. |
| **PATCH** | /api/v1/patient-portal/appointments/:id/cancel | PATIENT (Self) | Cancel own future appointment { cancellationReason } (enforces ownership check). |
| **GET** | /api/v1/patient-portal/queue/status | PATIENT (Self) | Check own live queue position, queueNumber, and estimated wait time for today's visit. |
| **GET** | /api/v1/patient-portal/records/summary | PATIENT (Self) | View own finalized consultation summaries, diagnoses, and active prescriptions (read-only). |
| **GET** | /api/v1/patient-portal/records/lab-results | PATIENT (Self) | List and download own VALIDATED laboratory result reports (unvalidated results strictly hidden). |
| **GET** | /api/v1/patient-portal/records/maternity | PATIENT (Self) | View own active pregnancy EDD, scheduled WHO ANC dates, and visit summaries (if enrolled). |
| **GET** | /api/v1/patient-portal/invoices | PATIENT (Self) | View own itemized medical invoices and outstanding balances in XAF. |
| **POST** | /api/v1/patient-portal/payments/fapshi | PATIENT (Self) | Initiate self-service MTN MoMo or Orange Money payment via Fapshi { invoiceId, paymentMethod, amount, payerPhone, idempotencyKey }. |
| **GET** | /api/v1/patient-portal/payments/:txId/receipt | PATIENT (Self) | Download digital/printable payment receipt for own confirmed transaction. |
| **GET** | /api/v1/patient-portal/notifications | PATIENT (Self) | View own appointment reminders and lab-ready alerts. |

**2.2 Identity & Admin Service — Staff Gateway ONLY (Blocked from Patient App)**

| **Method** | **Endpoint Path** | **Authorized Roles / Scope** | **Description & Security / Payload Rules** |
| --- | --- | --- | --- |
| **POST** | /api/v1/auth/login | Staff / Admin Only | Authenticate clinical/admin staff { username, password, totpCode? }; issues STAFF-scoped JWT (aud: 'cliniccare-staff-portal'). |
| **POST** | /api/v1/auth/refresh | Staff / Admin | Rotate staff refresh token (8h) and issue new 15m access token. |
| **POST** | /api/v1/auth/logout | Staff / Admin | Revoke active staff session and log audit event. |
| **POST** | /api/v1/auth/mfa/setup | ADMIN | Generate TOTP RFC 6238 secret & QR URI for mandatory Admin MFA (FR-IDN-04). |
| **POST** | /api/v1/auth/mfa/verify | ADMIN | Verify 6-digit TOTP code to activate Admin MFA. |
| **GET** | /api/v1/users | ADMIN | List all clinic staff accounts (?role=, ?isActive=, ?page=). |
| **POST** | /api/v1/users | ADMIN | Create staff account { username, fullName, role, email, temporaryPassword }. |
| **PATCH** | /api/v1/users/:userId/role | ADMIN | Modify staff RBAC role and invalidate active sessions. |
| **PATCH** | /api/v1/users/:userId/deactivate | ADMIN | Deactivate staff account and revoke tokens immediately (FR-SEC-05). |
| **PATCH** | /api/v1/users/:userId/unlock | ADMIN | Unlock staff account locked after 5 failed logins { reason }. |
| **POST** | /api/v1/users/:userId/reset-password | ADMIN | Issue one-time temporary password (forcePasswordChange=true). |
| **GET** | /api/v1/audit | ADMIN | Query immutable 7-year audit log (?userId=, ?action=, ?resourceType=, ?from=, ?to=). |
| **POST** | /api/v1/audit/internal | Internal Services | Append-only internal audit sink (authenticated via mTLS / internal service token). |

**2.3 Staff Patient Management Endpoints — Staff Gateway (Port 8000)**

| **Method** | **Endpoint Path** | **Authorized Roles / Scope** | **Description & Security / Payload Rules** |
| --- | --- | --- | --- |
| **POST** | /api/v1/patients | NURSE, ADMIN | Clinic-assisted walk-in registration; runs duplicate check (name+DOB or phone); generates CC-YYYY-NNNNNN-C ID. |
| **GET** | /api/v1/patients | DOCTOR, NURSE, LAB, PHARMACY, CASHIER, ADMIN | Search clinic registry (?q=, ?clinicId=, ?phone=, ?dob=, ?page=). Returns <2s for 50,000 patients. |
| **GET** | /api/v1/patients/:patientId | DOCTOR, NURSE, LAB*, PHARMACY*, CASHIER*, ADMIN | Retrieve patient record (*Lab/Pharmacy/Cashier receive scoped demographic identity fields only). |
| **PUT** | /api/v1/patients/:patientId | NURSE, ADMIN | Update demographic fields; snapshots prior values into patient_audit_history. |
| **GET** | /api/v1/patients/:patientId/barcode | NURSE, ADMIN | Generate printable patient wristband/card Code 128 or QR payload (FR-PAT-05). |
| **GET** | /api/v1/patients/:patientId/history | DOCTOR, NURSE, CASHIER* | Full longitudinal clinical/billing timeline (*Cashier scoped to invoices/payments). |
| **PATCH** | /api/v1/patients/:patientId/deactivate | ADMIN | Soft-delete patient record { status: 'INACTIVE'│'DECEASED', deactivationReason } (FR-PAT-08). |

**2.4 Appointment & Queue Service — Staff Gateway (Port 8000)**

| **Method** | **Endpoint Path** | **Authorized Roles / Scope** | **Description & Security / Payload Rules** |
| --- | --- | --- | --- |
| **POST** | /api/v1/appointments | NURSE, ADMIN | Book appointment for registered patient { patientId, doctorId, appointmentDate, timeSlot, appointmentType, reason }. |
| **GET** | /api/v1/appointments | DOCTOR, NURSE, CASHIER, ADMIN | Retrieve daily/weekly/monthly schedule (?date=, ?from=, ?to=, ?doctorId=, ?status=). |
| **PUT** | /api/v1/appointments/:appointmentId | NURSE, ADMIN | Reschedule appointment date/time slot. |
| **PATCH** | /api/v1/appointments/:appointmentId/checkin | NURSE, ADMIN | Check in arrived patient; sets CHECKED_IN and assigns daily sequential queue number. |
| **PATCH** | /api/v1/appointments/:appointmentId/cancel | NURSE, ADMIN | Cancel appointment { cancellationReason }; emits appointment.cancelled. |
| **PATCH** | /api/v1/appointments/:appointmentId/no-show | NURSE, ADMIN | Mark missed appointment as NO_SHOW. |
| **POST** | /api/v1/queue | NURSE, ADMIN | Issue daily sequential queue number for walk-in or checked-in patient. |
| **GET** | /api/v1/queue | DOCTOR, NURSE, ADMIN | Retrieve real-time waiting queue (?date=, ?doctorId=). |
| **PATCH** | /api/v1/queue/:queueId/status | DOCTOR, NURSE | Advance queue state strictly forward: WAITING -> CALLED -> IN_CONSULTATION -> COMPLETED. |
| **PUT** | /api/v1/appointments/config | ADMIN | Configure clinic working hours, slot durations, and holidays (FR-APT-07). |

**2.5 Clinical Management & EMR Service — Staff Gateway (Port 8000)**

| **Method** | **Endpoint Path** | **Authorized Roles / Scope** | **Description & Security / Payload Rules** |
| --- | --- | --- | --- |
| **POST** | /api/v1/encounters | DOCTOR | Open clinical consultation encounter { patientId, queueId, appointmentId?, encounterType }. |
| **GET** | /api/v1/encounters | DOCTOR, NURSE, ADMIN | List patient encounters (?patientId=, ?doctorId=, ?status=). |
| **GET** | /api/v1/encounters/:encounterId | DOCTOR, NURSE, ADMIN | Retrieve full encounter (vitals, SOAP notes, ICD-10 diagnoses, prescriptions, lab orders, referrals). |
| **POST** | /api/v1/encounters/:encounterId/vitals | NURSE, DOCTOR | Record vital signs { tempC, bpSystolic, bpDiastolic, pulseBpm, respRate, spo2, weightKg, heightCm }. |
| **PUT** | /api/v1/encounters/:encounterId/soap | DOCTOR | Update SOAP notes { soapSubjective, soapObjective, soapAssessment, soapPlan } while OPEN. |
| **POST** | /api/v1/encounters/:encounterId/diagnoses | DOCTOR | Add ICD-10 diagnoses [{ icd10Code, description, diagnosisType }]. |
| **POST** | /api/v1/encounters/:encounterId/prescriptions | DOCTOR | Issue prescription items; emits prescription.created to Pharmacy Service. |
| **POST** | /api/v1/encounters/:encounterId/lab-requests | DOCTOR | Order lab investigations; emits labRequest.created to Laboratory Service. |
| **POST** | /api/v1/encounters/:encounterId/referrals | DOCTOR | Record internal/external clinical referral (FR-CLN-07). |
| **POST** | /api/v1/encounters/:encounterId/finalize | DOCTOR | Lock encounter (FINALIZED), complete queue entry, and emit consultation.completed. |
| **POST** | /api/v1/encounters/:encounterId/unlock | ADMIN | Administrative unlock of finalized encounter { unlockReason } with mandatory audit log. |
| **GET** | /api/v1/icd10/search | DOCTOR, NURSE | Offline-capable WHO ICD-10 dictionary search (?q=, min 3 chars). |

**2.6 Laboratory, Pharmacy & Billing Services — Staff Gateway (Port 8000)**

| **Method** | **Endpoint Path** | **Authorized Roles / Scope** | **Description & Security / Payload Rules** |
| --- | --- | --- | --- |
| **GET** | /api/v1/lab-requests | LABORATORY, DOCTOR, ADMIN | Get pending lab worklist (?status=) or patient lab history (?patientId=). |
| **PATCH** | /api/v1/lab-requests/:id/receive | LABORATORY | Acknowledge specimen collection; REQUESTED -> SPECIMEN_RECEIVED. |
| **PUT** | /api/v1/lab-requests/:id/results | LABORATORY | Enter structured result parameters with units, reference ranges & abnormal flags. |
| **POST** | /api/v1/lab-requests/:id/validate | LABORATORY | Validate results (VALIDATED); emits lab.results.validated (releases to Doctor & Patient Portal). |
| **GET** | /api/v1/prescriptions | PHARMACY, DOCTOR, ADMIN | Get pharmacy prescription worklist (?status=PENDING│PARTIALLY_DISPENSED│DISPENSED). |
| **POST** | /api/v1/dispensing | PHARMACY | Atomically dispense unit quantities from FEFO batches with idempotencyKey; emits dispensing.completed. |
| **POST** | /api/v1/medicines/:drugId/stock | PHARMACY, ADMIN | Record batch stock receipt or adjustment { movementType, batchNumber, expiryDate, quantityUnits, reason }. |
| **GET** | /api/v1/medicines/alerts/low-stock | PHARMACY, ADMIN | List medicines below min_stock_threshold (FR-PHA-04). |
| **GET** | /api/v1/invoices | CASHIER, DOCTOR, ADMIN | List/search itemized XAF invoices (?patientId=, ?status=, ?date=). |
| **POST** | /api/v1/payments | CASHIER | Process CASH payment or initiate Fapshi MoMo/Orange payment { invoiceId, paymentMethod, amount, payerPhone, idempotencyKey }. |
| **POST** | /api/v1/payments/fapshi-webhook | Fapshi Gateway (Both Gateways) | Signed Fapshi payment callback; idempotently updates transaction & invoice balance. |
| **GET** | /api/v1/payments/reconciliation/daily | CASHIER, ADMIN | Daily financial reconciliation summary by payment method (?date=; FR-BIL-07). |

**2.7 Maternity, Reporting, Notification & Sync — Staff Gateway (Port 8000)**

| **Method** | **Endpoint Path** | **Authorized Roles / Scope** | **Description & Security / Payload Rules** |
| --- | --- | --- | --- |
| **POST** | /api/v1/maternity/pregnancies | NURSE, DOCTOR | Enroll pregnant patient { patientId, lmpDate, gravida, parity, bloodGroup, rhesus }; auto-computes EDD. |
| **POST** | /api/v1/maternity/pregnancies/:id/visits | NURSE, DOCTOR | Record ANC visit observations, gestational age, foetal heart rate & risk flags. |
| **POST** | /api/v1/maternity/pregnancies/:id/partograph | NURSE, DOCTOR | Record time-series labour partograph entry (FR-MAT-03). |
| **POST** | /api/v1/maternity/pregnancies/:id/delivery | NURSE, DOCTOR | Record delivery outcome, birth weight & Apgar scores (FR-MAT-04). |
| **GET** | /api/v1/reporting/dashboard | DOCTOR, NURSE, PHARMACY, LAB, CASHIER, ADMIN | Role-scoped real-time KPIs (today's visits, queue length, pending labs, low stock, daily revenue). |
| **GET** | /api/v1/reporting/district-health | ADMIN | Monthly Cameroon District Health Service statistical report (?month=YYYY-MM; FR-REP-07). |
| **GET** | /api/v1/reporting/export | ADMIN | Export report dataset as PDF or CSV (?type=, ?format=pdf│csv, ?from=, ?to=). |
| **POST** | /api/v1/sync/push | Staff Tablet (Authenticated) | Push offline tablet operations batch with provisional UUIDs and idempotency keys. |
| **GET** | /api/v1/sync/pull | Staff Tablet (Authenticated) | Pull incremental server changes (?since=ISO8601) to tablet IndexedDB/SQLite. |
| **POST** | /api/v1/sync/conflicts/:id/resolve | ADMIN, DOCTOR | Resolve clinical SOAP/diagnosis merge conflict (SRS-INT-41). |

**3. NEON POSTGRESQL DATABASE SCHEMA (ALL TABLES & ATTRIBUTES)**

To maintain strict security isolation between patients and administrative/clinical services, patient portal credentials live in a dedicated schema (patient_auth_svc) completely isolated from staff/admin credentials and audit logs (identity_db). Cross-service references use logical UUID foreign keys.

**3.0 Patient Auth Schema (patient_auth_svc — Isolated from Admin) — Table: patient_portal_accounts & patient_refresh_tokens**

| **Column Name** | **PostgreSQL Type** | **Constraints & Default** | **Description & Validation Rules** |
| --- | --- | --- | --- |
| **account_id** | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Unique patient portal authentication account ID. |
| **patient_id** | UUID | UNIQUE, NOT NULL | Logical 1:1 link -> patient_svc.patients(patient_id). |
| **clinic_id** | VARCHAR(20) | UNIQUE, NOT NULL | Patient login identifier (CC-YYYY-NNNNNN-C). |
| **phone_number** | VARCHAR(15) | UNIQUE, NOT NULL | Cameroon mobile number (^([62])[0-9]{8}$) for login & SMS OTP. |
| **password_hash** | VARCHAR(255) | NOT NULL | bcrypt hash (cost >= 12); isolated from staff identity_db. |
| **is_verified** | BOOLEAN | NOT NULL, DEFAULT FALSE | True after SMS OTP phone verification. |
| **is_locked** | BOOLEAN | NOT NULL, DEFAULT FALSE | Locked after 5 consecutive failed patient login attempts. |
| **failed_attempts** | INTEGER | NOT NULL, DEFAULT 0 | Consecutive failed portal logins. |
| **last_login_at** | TIMESTAMPTZ | NULL | Last successful Patient Web-App login timestamp. |
| **created_at** | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Account creation timestamp. |
| **patient_refresh_tokens (Table)** | token_id UUID PK, account_id UUID FK, token_hash VARCHAR(255) UNIQUE, expires_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ | Signed with PATIENT_JWT_SECRET (aud: cliniccare-patient-portal) | Dedicated patient session store; physically incapable of authenticating against Staff Gateway. |

**3.1 Identity & Admin Service (identity_db — Staff/Admin Only) — Table: users & refresh_tokens**

| **Column Name** | **PostgreSQL Type** | **Constraints & Default** | **Description & Validation Rules** |
| --- | --- | --- | --- |
| **user_id** | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Unique clinic staff/admin identifier. |
| **username** | VARCHAR(50) | UNIQUE, NOT NULL | Lowercase alphanumeric + underscore, min 4 chars. |
| **password_hash** | VARCHAR(255) | NOT NULL | bcrypt hash (cost >= 12); never exposed in API. |
| **role** | VARCHAR(20) | NOT NULL, CHECK (...) | Enum: DOCTOR, NURSE, LABORATORY, PHARMACY, CASHIER, ADMIN (never PATIENT). |
| **full_name** | VARCHAR(200) | NOT NULL | Staff member full legal name. |
| **email** | VARCHAR(255) | UNIQUE, NULL | Optional staff email address. |
| **is_active** | BOOLEAN | NOT NULL, DEFAULT TRUE | Account active status; false revokes all sessions. |
| **force_password_change** | BOOLEAN | NOT NULL, DEFAULT FALSE | True after Admin temporary password reset (SRS-SEC-09). |
| **mfa_enabled** | BOOLEAN | NOT NULL, DEFAULT FALSE | Mandatory TRUE for ADMIN role (FR-IDN-04). |
| **mfa_secret_enc** | TEXT | NULL | AES-256 encrypted TOTP RFC 6238 secret. |
| **failed_login_count** | INTEGER | NOT NULL, DEFAULT 0 | Locks staff account at 5 consecutive failures. |
| **locked_at** | TIMESTAMPTZ | NULL | Timestamp when account was locked (SRS-BRL-09). |
| **last_login_at** | TIMESTAMPTZ | NULL | Last successful staff authentication timestamp. |
| **created_at** | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Record creation timestamp (UTC). |
| **refresh_tokens (Table)** | token_id UUID PK, user_id UUID FK, token_hash VARCHAR(255) UNIQUE, device_id VARCHAR(100), expires_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ | Signed with STAFF_JWT_SECRET (aud: cliniccare-staff-portal) | Staff/Admin 8-hour shift refresh token store. |

**3.1 Identity & Admin Service (identity_db) — Table: audit_logs (Append-Only Immutable Table)**

| **Column Name** | **PostgreSQL Type** | **Constraints & Default** | **Description & Validation Rules** |
| --- | --- | --- | --- |
| **audit_id** | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Unique immutable audit event ID. |
| **timestamp** | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Server UTC timestamp of event. |
| **user_id** | UUID | NOT NULL | Actor user_id or patient_id (or zero-UUID for SYSTEM). |
| **role** | VARCHAR(20) | NOT NULL | Actor role (DOCTOR, NURSE, ADMIN, PATIENT, SYSTEM). |
| **action** | VARCHAR(100) | NOT NULL | Enumerated action (LOGIN, PATIENT_VIEW, SELF_BOOKING, ENCOUNTER_FINALIZE, etc.). |
| **resource_type** | VARCHAR(50) | NOT NULL | Target entity type (PATIENT, ENCOUNTER, INVOICE, USER). |
| **resource_id** | VARCHAR(64) | NULL | Identifier of affected record. |
| **source_ip** | INET | NOT NULL | Client IPv4 or IPv6 address. |
| **outcome** | VARCHAR(20) | NOT NULL | Enum: SUCCESS, FAILURE, DENIED. |
| **details** | JSONB | NULL | Safe diagnostic metadata (strictly zero PHI or credentials). |
| **correlation_id** | UUID | NULL | Distributed trace X-Correlation-ID. |

**3.2 Patient Service (patient_svc) — Table: patients & patient_audit_history**

| **Column Name** | **PostgreSQL Type** | **Constraints & Default** | **Description & Validation Rules** |
| --- | --- | --- | --- |
| **patient_id** | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Internal system UUID v4 (reconciled from provisional UUID on sync). |
| **clinic_id** | VARCHAR(20) | UNIQUE, NOT NULL | Human-readable ID: CC-YYYY-NNNNNN-C (with Luhn check digit). |
| **first_name** | VARCHAR(100) | NOT NULL | Patient given name(s); indexed with pg_trgm for <2s search. |
| **last_name** | VARCHAR(100) | NOT NULL | Patient family name; indexed with pg_trgm. |
| **date_of_birth** | DATE | NOT NULL | Must be <= CURRENT_DATE and >= CURRENT_DATE - INTERVAL '150 years'. |
| **sex** | VARCHAR(10) | NOT NULL | Enum: MALE, FEMALE, OTHER. |
| **phone_number** | VARCHAR(15) | NOT NULL | Cameroon format: ^([62])[0-9]{8}$. |
| **alternate_phone** | VARCHAR(15) | NULL | Optional secondary phone number. |
| **address** | VARCHAR(500) | NULL | Village, quarter, or residential address in Bamenda/region. |
| **next_of_kin_name** | VARCHAR(200) | NOT NULL | Emergency contact full name. |
| **next_of_kin_phone** | VARCHAR(15) | NOT NULL | Emergency contact phone number. |
| **blood_group** | VARCHAR(10) | NULL, DEFAULT 'UNKNOWN' | Enum: A+, A-, B+, B-, AB+, AB-, O+, O-, UNKNOWN. |
| **photo_url** | VARCHAR(500) | NULL | Internal storage URL for patient JPEG photo (<= 2MB). |
| **preferred_language** | VARCHAR(5) | NOT NULL, DEFAULT 'en' | Enum: en, fr (for bilingual UI & SMS notifications). |
| **registration_channel** | VARCHAR(20) | NOT NULL, DEFAULT 'CLINIC_DESK' | Enum: CLINIC_DESK, PATIENT_PORTAL, OFFLINE_TABLET. |
| **status** | VARCHAR(20) | NOT NULL, DEFAULT 'ACTIVE' | Enum: ACTIVE, INACTIVE, DECEASED. |
| **deactivation_reason** | VARCHAR(500) | NULL | Mandatory if status != ACTIVE (FR-PAT-08). |
| **registered_by** | UUID | NULL | Staff user_id (NULL if self-registered via Patient Web-App). |
| **registered_at** | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Initial registration timestamp (UTC). |
| **updated_at** | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Last update timestamp (UTC). |
| **patient_audit_history (Table)** | history_id UUID PK, patient_id UUID FK, changed_by UUID, change_type VARCHAR(30), previous_values JSONB, new_values JSONB, changed_at TIMESTAMPTZ | Tracks both staff and patient self-service demographic updates | Preserves immutable snapshot of modified fields (FR-PAT-09). |

**3.3 Appointment Service (appointment_db) — Table: appointments & queue_entries**

| **Column Name** | **PostgreSQL Type** | **Constraints & Default** | **Description & Validation Rules** |
| --- | --- | --- | --- |
| **appointment_id** | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Unique appointment identifier. |
| **patient_id** | UUID | NOT NULL | Logical FK -> patient_svc.patients(patient_id). |
| **doctor_id** | UUID | NOT NULL | Logical FK -> identity_db.users(user_id) (Doctor role). |
| **appointment_date** | DATE | NOT NULL | Scheduled visit date. |
| **time_slot** | TIME | NOT NULL | Scheduled 24h time slot (unique per doctor + date + slot when active). |
| **appointment_type** | VARCHAR(100) | NOT NULL | GENERAL_OPD, ANC_FOLLOWUP, SPECIALIST, REVIEW. |
| **booking_source** | VARCHAR(20) | NOT NULL, DEFAULT 'STAFF_DESK' | Enum: STAFF_DESK, PATIENT_PORTAL. |
| **reason** | VARCHAR(500) | NULL | Optional clinical reason for visit. |
| **status** | VARCHAR(20) | NOT NULL, DEFAULT 'SCHEDULED' | Enum: SCHEDULED, CHECKED_IN, IN_PROGRESS, COMPLETED, CANCELLED, NO_SHOW. |
| **is_walk_in** | BOOLEAN | NOT NULL, DEFAULT FALSE | True if patient arrived without prior booking. |
| **cancellation_reason** | VARCHAR(500) | NULL | Mandatory when status = CANCELLED (FR-APT-04). |
| **booked_by** | UUID | NOT NULL | Staff user_id or patient_id (for self-bookings). |
| **created_at** | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Creation timestamp. |
| **queue_entries (Table)** | queue_id UUID PK, queue_date DATE, queue_number INT, patient_id UUID, doctor_id UUID, appointment_id UUID FK NULL, queue_status VARCHAR(20), arrived_at TIMESTAMPTZ, called_at TIMESTAMPTZ, consultation_started_at TIMESTAMPTZ, completed_at TIMESTAMPTZ, created_by UUID | UNIQUE(queue_date, queue_number); resets daily (BR-APT-01) | Tracks daily queue transitions: WAITING -> CALLED -> IN_CONSULTATION -> COMPLETED. |

**3.4 Clinical Service (clinical_db) — Table: encounters, vital_signs, prescriptions & icd10_codes**

| **Column Name** | **PostgreSQL Type** | **Constraints & Default** | **Description & Validation Rules** |
| --- | --- | --- | --- |
| **encounter_id (encounters)** | UUID PK, patient_id UUID, doctor_id UUID, queue_id UUID, appointment_id UUID, encounter_type VARCHAR(20), status VARCHAR(20), soap_subjective TEXT, soap_objective TEXT, soap_assessment TEXT, soap_plan TEXT, diagnoses JSONB, referrals JSONB, started_at TIMESTAMPTZ, finalized_at TIMESTAMPTZ, finalized_by UUID | Status: OPEN │ FINALIZED (immutable once locked) | Core clinical consultation record; finalized summaries exposed read-only to Patient Portal. |
| **vital_id (vital_signs)** | UUID PK, encounter_id UUID FK, patient_id UUID, temperature_c NUMERIC(4,1), bp_systolic INT, bp_diastolic INT, pulse_bpm INT, respiratory_rate INT, oxygen_saturation INT, weight_kg NUMERIC(5,2), height_cm NUMERIC(5,1), bmi NUMERIC(4,1), recorded_by UUID, recorded_at TIMESTAMPTZ | Auto-computes BMI | Structured clinical vital signs recorded at triage or consultation. |
| **prescription_id (prescriptions)** | UUID PK, encounter_id UUID FK, patient_id UUID, prescribed_by UUID, items JSONB, status VARCHAR(25), prescribed_at TIMESTAMPTZ | Status: PENDING │ PARTIALLY_DISPENSED │ DISPENSED | Electronic prescriptions consumed by Pharmacy Service & viewable read-only in Patient Portal. |
| **code (icd10_codes)** | VARCHAR(10) PK, description TEXT NOT NULL, category VARCHAR(100) NOT NULL | Indexed for <50ms offline lookup | Bundled WHO ICD-10 diagnosis catalogue (FR-CLN-03). |

**3.5 Laboratory & Pharmacy Services (laboratory_db & pharmacy_db) — Table: test_catalogue, lab_requests, medicines, medicine_batches & dispensing_transactions**

| **Column Name** | **PostgreSQL Type** | **Constraints & Default** | **Description & Validation Rules** |
| --- | --- | --- | --- |
| **test_id (test_catalogue)** | UUID PK, test_code VARCHAR(20) UNIQUE, test_name VARCHAR(200), category VARCHAR(100), specimen_type VARCHAR(100), turnaround_minutes INT, reference_ranges JSONB, unit_price_xaf NUMERIC(12,2), is_active BOOLEAN | laboratory_db | Configurable laboratory investigation catalogue & XAF pricing. |
| **lab_request_id (lab_requests)** | UUID PK, encounter_id UUID, patient_id UUID, requested_by UUID, test_id UUID FK, urgency VARCHAR(15), clinical_notes VARCHAR(1000), status VARCHAR(30), specimen_received_at TIMESTAMPTZ, result_values JSONB, result_file_url VARCHAR(500), result_entered_by UUID, validated_by UUID, validated_at TIMESTAMPTZ | laboratory_db; Status: REQUESTED -> ... -> VALIDATED | Only VALIDATED records are released to Doctor & Patient Portal (FR-LAB-04). |
| **drug_id (medicines)** | UUID PK, generic_name VARCHAR(200), brand_name VARCHAR(200), category VARCHAR(100), dosage_form VARCHAR(50), dispensing_unit VARCHAR(50), purchase_unit VARCHAR(50), units_per_purchase INT, stock_quantity INT CHECK(>=0), min_stock_threshold INT, unit_charge_xaf NUMERIC(12,2), is_controlled BOOLEAN | pharmacy_db; Unit-level tracking (BR-PHA-01) | Unit-level medicine formulary & atomic stock counter. |
| **batch_id (medicine_batches)** | UUID PK, drug_id UUID FK, batch_number VARCHAR(100), expiry_date DATE, quantity_remaining INT CHECK(>=0) | pharmacy_db; FEFO expiration tracking | Tracks batch expiry dates; blocks dispensing of expired batches. |
| **dispensing_id (dispensing_transactions)** | UUID PK, prescription_id UUID, patient_id UUID, idempotency_key UUID UNIQUE, items_dispensed JSONB, dispensing_status VARCHAR(25), dispensed_by UUID, dispensed_at TIMESTAMPTZ | pharmacy_db; Idempotent atomic dispensing | Records unit dispensing & emits dispensing.completed to Billing. |

**3.6 Billing, Maternity, Reporting, Notification & Sync Schemas — Table: invoices, payment_transactions, pregnancies, antenatal_visits & operational tables**

| **Column Name** | **PostgreSQL Type** | **Constraints & Default** | **Description & Validation Rules** |
| --- | --- | --- | --- |
| **invoice_id (billing_db.invoices)** | UUID PK, invoice_number VARCHAR(25) UNIQUE, patient_id UUID, encounter_id UUID, items JSONB, subtotal NUMERIC(12,2), discount NUMERIC(12,2), total NUMERIC(12,2), amount_paid NUMERIC(12,2), outstanding_balance NUMERIC(12,2), status VARCHAR(20), created_by UUID, created_at TIMESTAMPTZ | Status: UNPAID │ PARTIAL │ PAID │ CANCELLED │ WAIVED | Itemized XAF invoice payable at Cashier desk or via Patient Portal Fapshi checkout. |
| **transaction_id (billing_db.payment_transactions)** | UUID PK, invoice_id UUID FK, payment_method VARCHAR(20), amount NUMERIC(12,2), payer_phone VARCHAR(15), fapshi_trans_id VARCHAR(100) UNIQUE, external_ref VARCHAR(100), idempotency_key UUID UNIQUE, status VARCHAR(20), callback_payload JSONB, initiated_by_type VARCHAR(15), processed_by UUID, initiated_at TIMESTAMPTZ, confirmed_at TIMESTAMPTZ | initiated_by_type: CASHIER │ PATIENT_PORTAL | Idempotent CASH & Fapshi MTN MoMo / Orange Money payment ledger. |
| **pregnancy_id (maternity_db.pregnancies)** | UUID PK, patient_id UUID, lmp_date DATE, edd DATE, gravida INT, parity INT, blood_group VARCHAR(10), rhesus VARCHAR(15), status VARCHAR(20), created_by UUID, created_at TIMESTAMPTZ | EDD = lmp_date + 280 days | Maternity enrollment record; read-only ANC schedule visible in Patient Portal. |
| **visit_id & partograph_id (maternity_db)** | antenatal_visits (visit_id, pregnancy_id, visit_number, visit_date, gestational_age_weeks, weight_kg, bp, fundal_height_cm, foetal_heart_rate, risk_flag, risk_description, next_visit_date); partographs & deliveries | maternity_db | Structured ANC visit logs, labour partographs & birth outcome records. |
| **reporting_db, notification_db & sync_db** | daily_metrics_summary (reporting_db); notifications & notification_templates (notification_db); sync_batches & sync_conflicts (sync_db) | Strictly isolated from Patient Edge Gateway | CQRS reporting aggregates, bilingual EN/FR SMS logs, and clinical tablet offline sync tables. |

**4. REPOSITORY_STRUCTURE.MD (DUAL WEB-APP MVC MONOREPO)**

The updated Repository_structure.md physically separates the Patient Web-App MVC (apps/patient-portal-web) and Patient Edge Gateway (services/patient-edge-gateway) from the Clinical & Administrative Web-App MVC (apps/clinic-staff-web) and Staff/Admin backend services. This guarantees clean build boundaries, independent deployment, and zero accidental imports of administrative routes into the patient application.

````markdown
# ClinicCare PMS — Segregated Dual-Web-App MVC Repository Structure (`Repository_structure.md`)

## 1. Root Monorepo Layout
```text
cliniccare-pms/
├── .github/
│   └── workflows/
│       ├── ci-backend-tests.yml          # Microservice unit, contract & security boundary tests
│       ├── ci-patient-web-build.yml      # Builds standalone Patient Portal Web-App (Vite)
│       └── ci-staff-web-build.yml        # Builds Clinical & Admin Workstation PWA (Vite)
├── docker/
│   ├── docker-compose.lan.yml            # Clinic LAN + Edge deployment (13 services + Redis + Nginx)
│   ├── docker-compose.dev.yml            # Local developer setup connected to Neon DB branches
│   └── nginx/
│       ├── patient-portal.conf           # Public/DMZ TLS server block -> Patient Edge Gateway (8080)
│       └── clinic-staff.conf             # Internal LAN/VPN TLS server block -> Staff Gateway (8000)
├── docs/
│   ├── ClinicCare_FRS_v1.0.docx
│   ├── ClinicCare_SRS_v1.0.docx
│   ├── openapi/
│   │   ├── patient-portal-openapi.yaml   # Strictly scoped Patient Edge API contract
│   │   └── staff-admin-openapi.yaml      # Internal Clinical & Administrative API contract
│   └── Repository_structure.md           # This MVC architectural blueprint
├── packages/                             # Shared internal workspace libraries
│   ├── common-middleware/                # Audience-aware JWT guards (patientJwtGuard vs staffJwtGuard)
│   ├── event-bus/                        # Outbox publisher, EventEmitter2/Redis adapter, DLQ handler
│   ├── db-client/                        # Neon serverless PostgreSQL pool (@neondatabase/serverless)
│   └── validation-schemas/               # Shared Zod schemas, Cameroon phone & Luhn ID validators
├── apps/                                 # TWO STRICTLY SEPARATED FRONTEND MVC APPLICATIONS
│   ├── patient-portal-web/               # [APP 1] Standalone Patient Web-App (React + Vite + Tailwind)
│   └── clinic-staff-web/                 # [APP 2] Clinical & Admin Web-App (React + Vite + Tailwind PWA)
├── services/                             # Backend Gateways & 11 Domain Microservices (MVC)
│   ├── patient-edge-gateway/             # Port 8080: Patient-only reverse proxy (NO route to Admin/Staff)
│   ├── staff-api-gateway/                # Port 8000: Internal RBAC gateway for Doctors, Nurses & Admins
│   ├── identity-admin-service/           # Port 8001: Staff/Admin users, TOTP MFA, 7-yr audit logs
│   ├── patient-service/                  # Port 8002: Registry, CC-YYYY-NNNNNN-C ID, patient_auth_svc
│   ├── appointment-service/              # Port 8003: Scheduling, self-booking & daily queue state machine
│   ├── clinical-service/                 # Port 8004: Encounters, vitals, SOAP, ICD-10, orders
│   ├── laboratory-service/               # Port 8005: Lab worklist, specimen tracking, result validation
│   ├── pharmacy-service/                 # Port 8006: Unit inventory, FEFO batches, atomic dispensing
│   ├── billing-service/                  # Port 8007: XAF invoices, cash & Fapshi MoMo API/webhooks
│   ├── maternity-service/                # Port 8008: Pregnancies, WHO ANC schedule, partograph, delivery
│   ├── reporting-service/                # Port 8009: CQRS event projections, KPIs, PDF/CSV exports
│   ├── notification-service/             # Port 8010: Bilingual (EN/FR) SMS gateway & in-app alerts
│   └── sync-service/                     # Port 8011: Tablet offline batch push/pull, UUID mapping, conflicts
├── scripts/
│   ├── migrate-neon.sh                   # Executes SQL DDL migrations across all Neon schemas
│   └── seed-icd10-and-admin.js           # Seeds offline WHO ICD-10 dictionary & initial Admin user
├── .env.example                          # Separate PATIENT_JWT_SECRET, STAFF_JWT_SECRET, Neon & Fapshi keys
└── package.json                          # PNPM/NPM workspaces configuration
```

---

## 2. Standalone Patient Web-App MVC (`apps/patient-portal-web/`)
Dedicated, lightweight **React + ViteJS + TailwindCSS** application exclusively for patients. Contains **zero** administrative screens, **zero** staff RBAC bundles, and communicates **only** with `patient-edge-gateway` (Port 8080):

```text
apps/patient-portal-web/
├── index.html
├── vite.config.js                        # Vite build configured exclusively for Patient Edge API URL
├── tailwind.config.js                    # Strict Monochrome Black & White theme (#000000 / #FFFFFF)
└── src/
    ├── main.jsx                          # React entry point & EN/FR i18n initialization
    ├── App.jsx                           # Patient-only routes (Public Auth + Protected Patient Portal)
    ├── i18n/
    │   ├── en.json                       # Patient-facing English labels & error messages
    │   └── fr.json                       # Patient-facing French labels & error messages
    ├── models/                           # [M] PATIENT PORTAL DATA MODELS & EDGE API CLIENT
    │   ├── patientApiClient.js           # Axios client bound strictly to Port 8080 + PATIENT_JWT
    │   ├── patientProfile.model.js       # Demographic schema, Cameroon phone & CC-ID formatters
    │   ├── appointmentSlot.model.js      # Doctor availability & booking request model
    │   └── patientInvoice.model.js       # XAF invoice & Fapshi Mobile Money payment state model
    ├── controllers/                      # [C] PATIENT STATE CONTROLLERS (Custom Hooks)
    │   ├── usePatientAuthController.js   # Self-registration, login, SMS OTP verification & logout
    │   ├── usePatientProfileController.js# Profile editing, photo upload & digital QR/barcode card
    │   ├── useSelfBookingController.js   # Browse doctors, book/cancel appointments, live queue tracker
    │   ├── useMedicalRecordsController.js# Read-only validated lab results, Rx & ANC schedule viewer
    │   └── usePatientBillingController.js# View XAF invoices & initiate Fapshi MTN/Orange payments
    └── views/                            # [V] PATIENT PORTAL VIEWS (Monochrome High-Contrast UI)
        ├── layouts/
        │   └── PatientPortalLayout.jsx   # Clean monochrome header, EN/FR toggle, bottom mobile nav
        ├── components/
        │   ├── DigitalPatientCard.jsx    # Printable/scannable CC-YYYY-NNNNNN-C QR & Code 128 card
        │   ├── LiveQueueTrackerCard.jsx  # Real-time queue position & estimated wait time widget
        │   └── PatientReceiptModal.jsx   # Black-and-white downloadable XAF payment receipt
        ├── auth/
        │   ├── PatientLoginView.jsx
        │   ├── PatientRegisterView.jsx   # Self-registration with Cameroon phone validation
        │   └── OtpVerificationView.jsx
        ├── dashboard/
        │   └── PatientHomeView.jsx       # Next appointment, live queue status, unpaid bills & lab alerts
        ├── appointments/
        │   ├── BookAppointmentView.jsx
        │   └── MyAppointmentsView.jsx
        ├── records/
        │   ├── MyLabResultsView.jsx      # Displays ONLY validated laboratory reports
        │   ├── MyPrescriptionsView.jsx   # Read-only medication dosage & dispensing status
        │   └── MyMaternityCardView.jsx   # Read-only ANC visit schedule & EDD tracker
        └── billing/
            ├── MyInvoicesView.jsx
            └── FapshiCheckoutView.jsx    # Self-service MTN MoMo / Orange Money payment screen
```

---

## 3. Clinical & Administrative Web-App MVC (`apps/clinic-staff-web/`)
Internal **React + ViteJS + TailwindCSS** offline-first PWA for Doctors, Nurses, Laboratory, Pharmacy, Cashiers, and Administrators, routed exclusively through `staff-api-gateway` (Port 8000):

```text
apps/clinic-staff-web/
├── index.html
├── vite.config.js                        # Vite + vite-plugin-pwa Service Worker for offline clinical work
├── tailwind.config.js                    # Strict Monochrome Black & White theme (>=44x44dp touch targets)
├── public/
│   └── icd10-bundle.json                 # Bundled offline WHO ICD-10 lookup dataset (FR-CLN-03)
└── src/
    ├── main.jsx
    ├── App.jsx                           # 6-role RBAC router (DOCTOR, NURSE, LAB, PHARMACY, CASHIER, ADMIN)
    ├── models/                           # [M] STAFF API CLIENT, DEXIE OFFLINE DB & DOMAIN MODELS
    │   ├── staffApiClient.js             # Axios client bound to Port 8000 + STAFF_JWT + Correlation-ID
    │   ├── offlineDb.js                  # Encrypted IndexedDB store for offline clinical capture
    │   └── clinicalEntities.model.js     # Encounter, SOAP, Vitals, Lab, Pharmacy & Billing models
    ├── controllers/                      # [C] CLINICAL, WORKFLOW & ADMIN CONTROLLERS
    │   ├── useStaffAuthController.js     # Staff login, Admin TOTP MFA verification, 30m idle timeout
    │   ├── useSyncController.js          # Tablet offline queue push/pull & conflict resolution
    │   ├── useConsultationController.js  # Encounter lifecycle, unsaved guard & finalization lock
    │   └── useAdminController.js         # Staff user creation, role assignment & audit log queries
    └── views/                            # [V] ROLE-SPECIFIC CLINICAL & ADMIN VIEWS
        ├── layouts/
        │   ├── ClinicalTabletLayout.jsx  # Top sync badge, EN/FR switcher, large tablet navigation
        │   └── AdminDesktopLayout.jsx    # Desktop sidebar for Admin & Reporting
        ├── clinical/                     # Patient Registry, Queue, Consultation, Lab, Pharmacy, Maternity
        ├── billing/                      # Cashier Invoice & Fapshi / Cash Reconciliation screens
        ├── reporting/                    # Clinical, Operational, Financial & District Health exports
        └── admin/                        # UserManagementView, AuditLogView, SyncConflictsView
```

---

## 4. Standard Backend Microservice MVC Layout (`services/<service-name>/`)
Every backend microservice enforces strict Controller -> Service -> Model separation plus gateway audience guards:

```text
services/<service-name>/
├── Dockerfile
├── package.json
├── migrations/                           # Versioned PostgreSQL DDL scripts for Neon schema
│   └── 001_init_schema.sql
├── src/
│   ├── server.js                         # HTTP server bootstrap & /health endpoint
│   ├── app.js                            # Express setup, helmet, correlationId, standard JSON envelope
│   ├── config/
│   │   ├── env.js                        # Validates Neon URL, PATIENT_JWT_SECRET / STAFF_JWT_SECRET
│   │   └── database.js                   # Neon Serverless PostgreSQL connection pool
│   ├── models/                           # [M] MODEL LAYER: Parameterized SQL queries & DB transactions
│   │   └── *.model.js
│   ├── controllers/                      # [C] CONTROLLER LAYER: Request parsing, ownership & role checks
│   │   ├── patientPortal.controller.js   # Enforces req.user.patientId === target patientId (anti-IDOR)
│   │   └── staff.controller.js           # Enforces staff RBAC permissions
│   ├── services/                         # BUSINESS LOGIC LAYER: Domain rules, Fapshi API, event emission
│   │   └── *.service.js
│   ├── routes/                           # Segregated Express Routers (mounted on respective gateways)
│   │   ├── patientPortal.routes.js       # Mounted ONLY on Patient Edge Gateway (Port 8080)
│   │   └── staff.routes.js               # Mounted ONLY on Staff API Gateway (Port 8000)
│   └── events/                           # Async Event Subscribers & Outbox Publishers
└── tests/
    ├── unit/
    └── security/                         # Automated cross-gateway & IDOR penetration test suite
```
````

CONFIDENTIAL — NovaCode Solutions | Bamenda, Cameroon | Strict Black & White Engineering Specification
