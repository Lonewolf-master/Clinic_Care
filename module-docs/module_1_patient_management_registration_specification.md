# Module 1: Patient Management & Registration

**System:** ClinicCare — Patient Management System

**Client:** Santé Plus Polyclinic, Bamenda, Cameroon

**Responsible Microservice:** Patient Management Service (`patient-service`)

**Target Delivery:** Sprint 1 (Core Registration & Search) & Sprint 2 (Offline Provisional IDs & Duplicate Merge)

**Baseline Sources:** ClinicCare FRS v1.0 (§5.1) & ClinicCare SRS v1.0 (§4.1, §5.2, §6.2, §7.1, §8.6, §14, §15, §16, §17)

## 1. Module Overview & Objectives

### 1.1 Module Overview

The Patient Management & Registration module serves as the authoritative Master Patient Index (MPI) for Santé Plus Polyclinic in Bamenda, Cameroon. It enables front-desk receptionists and clinical intake staff to register new patients, capture structured demographics, emergency contacts, blood group, known allergies, and preferred language (`EN` or `FR`), issue a unique lifetime Clinic Identifier (`SPC-YYYY-NNNNN`), prevent duplicate patient records via real-time fuzzy matching, and rapidly retrieve existing patient profiles during repeat visits—even during local network outages using provisional offline identifiers (`TMP-*`).

### 1.2 Objectives

* **Authoritative Master Patient Index (MPI):** Maintain a single, golden demographic record per patient (`patientId` UUID + human-readable `clinicId`) referenced across Appointments, Clinical/EMR, Laboratory, Pharmacy, and Billing services.

* **Sub-Second Patient Lookup:** Enable receptionists and clinical staff to search and retrieve patient records within $\le 500\text{ ms}$ by Clinic ID, full/partial name, Cameroon mobile phone number (`+237 6XX XXX XXX`), or national ID.

* **Proactive Duplicate Prevention & Controlled Merge:** Detect potential duplicate registrations using fuzzy name + date-of-birth + phone number matching before saving, and provide an Admin-authorized merge workflow if duplicates occur offline.

* **Bilingual & Regional Localization (`EN` / `FR`):** Capture each patient's preferred communication language (`EN` or `FR`), Cameroon mobile phone format (`+237`), and local residential quarter/subdivision in Bamenda/North-West Region.

* **Offline-First Registration Continuity:** Allow front-desk staff to register new patients during LAN/Wi-Fi outages using provisional `TMP-*` identifiers that automatically reconcile to canonical `SPC-YYYY-NNNNN` IDs upon sync.

## 2. Actors, Consumers & Preconditions

### 2.1 Actors & Service Consumers

* **Primary Actor:** **Receptionist / Front-Desk Officer** — Registers new patients, updates patient demographics and contact details, captures patient profile photos, verifies insurance/corporate coverage metadata, and checks patients into the daily queue.

* **Secondary Clinical Actors:** **Nurse & Doctor** — View patient demographics, blood group, and critical allergy alerts; may update clinical baseline flags (blood group, allergies) during triage or consultation.

* **Administrative Actor:** **System Administrator (`Admin`)** — Executes duplicate patient record merges, manages patient record archival/deactivation (`ARCHIVED`), and audits demographic modifications.

* **Downstream Consuming Services:**

  * **Appointment & Queue Service (`appointment-service`):** Validates `patientId` status (`ACTIVE`) before scheduling appointments or adding patients to the daily waiting queue.

  * **Clinical / EMR Service (`clinical-service`):** Links encounters to `patientId` and displays banner demographics, blood group, and allergy warnings.

  * **Laboratory & Pharmacy Services (`laboratory-service`, `pharmacy-service`):** Display patient header demographics on worklists, labels, and printed reports.

  * **Billing Service (`billing-service`):** Links invoices and payment ledgers to `patientId` and corporate/insurance payer details.

  * **Reporting Service (`reporting-service`):** Consumes `patient.registered` events for new vs. returning attendance analytics and age/sex cohort statistics.

### 2.2 Preconditions

| Operation | Required Precondition | Authorized Role(s) | 
| ----- | ----- | ----- | 
| **Register New Patient** | User is authenticated; mandatory fields (`firstName`, `lastName`, `sex`, `dateOfBirth` or `estimatedAge`, `phoneNumber`) supplied; duplicate check acknowledged. | `Receptionist`, `Admin` | 
| **Search / View Patient Profile** | User is authenticated with a valid JWT; search query $\ge 2$ characters. | `Receptionist`, `Doctor`, `Nurse`, `Pharmacist`, `Laboratory`, `Cashier`, `Admin` | 
| **Update Patient Demographics** | Patient record exists with `status = ACTIVE`. | `Receptionist`, `Admin` (Clinical flags: `Doctor`, `Nurse`) | 
| **Merge Duplicate Patient Records** | Source and target `patientId` records both exist; mandatory merge justification supplied. | `Admin` only | 
| **Deactivate / Archive Patient Record** | Patient record exists; no open active queue entry or unfinalized encounter. | `Admin` only | 

## 3. Functional Requirements (Consolidated FRS & SRS)

> **Preservation & Traceability Note:** Both original FRS identifiers (`FR-PAT-01` through `FR-PAT-10`) and formalized SRS identifiers (`FR-PAT-01` through `FR-PAT-07`, `SRS-BRL-01`) are preserved below to maintain 100% requirements traceability across both specification baselines.

### 3.1 FRS Baseline Requirements (`FR-PAT-01` to `FR-PAT-10`)

| Req. ID | Requirement Description | Actor | Priority | Acceptance Criteria | 
| ----- | ----- | ----- | ----- | ----- | 
| **FR-PAT-01** (FRS) | Allow Receptionist to register a new patient capturing full name, sex, date of birth (or estimated age in years/months), phone number, residential address/quarter, next-of-kin contact, and preferred language (`EN` or `FR`). | Receptionist | Must Have | Patient record persisted with UTC `createdAt` timestamp and `registeredBy` user ID. | 
| **FR-PAT-02** (FRS) | Automatically generate a unique, sequential, human-readable Clinic ID (`SPC-YYYY-NNNNN`) for every newly registered patient. | System | Must Have | Clinic ID is unique across the system, immutable once assigned, and displayed prominently on patient profile and receipts. | 
| **FR-PAT-03** (FRS) | Provide fast multi-criteria patient search by Clinic ID, first/last name, phone number, or national ID card (CNI) number. | All Staff | Must Have | Search returns ranked matching results within $\le 500\text{ ms}$ on LAN and locally offline. | 
| **FR-PAT-04** (FRS) | Perform automated duplicate detection prior to saving a new patient registration by matching phone number, exact/fuzzy name, and date of birth. | System, Receptionist | Must Have | System displays potential existing matches with side-by-side comparison before allowing creation of a new record. | 
| **FR-PAT-05** (FRS) | Allow Receptionist to view and update patient demographic, contact, next-of-kin, and insurance/corporate sponsor details, logging all changes in the audit trail. | Receptionist, Admin | Must Have | Updates saved immediately; previous and new values recorded in `audit-service`. | 
| **FR-PAT-06** (FRS) | Capture and prominently display critical clinical baseline alerts on the patient banner: known drug/food allergies, blood group / Rh factor, and chronic condition flags. | Nurse, Doctor, Receptionist | Must Have | Allergies and blood group appear in a persistent high-visibility banner across EMR, Lab, and Pharmacy screens. | 
| **FR-PAT-07** (FRS) | Support optional capture/upload of a patient profile photograph (via tablet camera or webcam) to assist visual identity verification at reception, pharmacy, and lab. | Receptionist | Should Have | Photo compressed ($\le 250\text{ KB}$ JPEG/WebP), encrypted at rest, and displayed in patient header. | 
| **FR-PAT-08** (FRS) | Support offline patient registration when the LAN server is unreachable, issuing a provisional local ID (`TMP-YYYY-NNNNN`) reconciled automatically to a canonical `SPC-YYYY-NNNNN` ID upon sync. | System, Receptionist | Must Have | Offline-registered patient can immediately be queued, consulted, and billed; ID maps cleanly post-sync. | 
| **FR-PAT-09** (FRS) | Provide an Admin-restricted duplicate patient merge workflow that consolidates encounters, lab results, prescriptions, and invoices under the surviving primary `patientId`. | Admin | Should Have | Duplicate record marked `MERGED` with pointer to surviving `patientId`; zero orphaned clinical or billing records. | 
| **FR-PAT-10** (FRS) | Enforce soft-archival (`status = ARCHIVED`) rather than hard deletion of patient records, blocking new visits for archived patients while preserving historical audit trails. | System, Admin | Must Have | Hard deletion prohibited; archived patients cannot be added to active consultation queues. | 

### 3.2 SRS Formalized & Expanded Specifications (`FR-PAT-01` to `FR-PAT-07`)

| SRS ID | Capability | Owning Service | Detailed SRS Specification & Constraints | 
| ----- | ----- | ----- | ----- | 
| **FR-PAT-01** (SRS) | Canonical Master Patient Registration | Patient Svc | Captures structured patient demographics, validates Cameroon phone format (`+237 6XXXXXXXX` or 9-digit local format), supports exact DOB or estimated age calculation, and assigns immutable UUID v4 `patientId` + sequential `clinicId` (`SPC-YYYY-NNNNN`). | 
| **FR-PAT-02** (SRS) | Indexed Multi-Field & Fuzzy Search | Patient Svc | Provides trigram/prefix indexed search across `clinicId`, `firstName`, `lastName`, `phoneNumber`, and `nationalIdNumber` returning paginated results in $\le 500\text{ ms}$. | 
| **FR-PAT-03** (SRS) | Pre-Registration Duplicate Screening | Patient Svc | Evaluates phonetic/Levenshtein name similarity combined with `dateOfBirth` or `phoneNumber` match, returning `DUPLICATE_CANDIDATES` warning requiring explicit Receptionist override (`forceCreate = true`) if distinct person. | 
| **FR-PAT-04** (SRS) | Clinical Alert Banner & Allergy Registry | Patient Svc | Stores structured `allergies[]` (`allergen`, `severity`, `reaction`), `bloodGroup` (`A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`, `UNKNOWN`), and `preferredLanguage` (`EN`, `FR`). | 
| **FR-PAT-05** (SRS) | Offline Provisional Registration & Reconciliation | Patient Svc / Sync Svc | Issues `TMP-{deviceShortId}-{seq}` offline; upon `/api/v1/sync/push`, `patient-service` allocates canonical `SPC-YYYY-NNNNN` and publishes `patient.id.reconciled.v1` so downstream services update references. | 
| **FR-PAT-06** (SRS) | Admin Duplicate Merge & Survivorship | Patient Svc | Executes transactional survivorship merge (`targetPatientId` absorbs `sourcePatientId`), emitting `patient.merged.v1` to Clinical, Lab, Pharmacy, and Billing services. | 
| **FR-PAT-07** (SRS) | Patient Domain Event Publication | Patient Svc | Publishes `patient.registered.v1` and `patient.updated.v1` events to Reporting, Notification, and downstream read-model caches. | 

## 4. Primary Use Case: `UC-PAT-01` — Register New Patient & Screen for Duplicates

| Attribute | Specification Detail | 
| ----- | ----- | 
| **Use Case ID & Name** | `UC-PAT-01`: Register New Patient & Screen for Duplicates | 
| **Primary Actor** | Receptionist | 
| **Secondary Actors** | Patient, Patient Service, Audit Service, Reporting Service | 
| **Description** | A receptionist searches for an arriving patient; finding no existing profile, captures their demographics, contact information, preferred language, and next-of-kin, resolves any duplicate warning, and generates a permanent Clinic ID (`SPC-YYYY-NNNNN`). | 
| **Preconditions** | Receptionist is authenticated with a valid JWT. | 
| **Trigger** | Patient arrives at Santé Plus Polyclinic registration desk for their first visit. | 
| **Main Success Flow** | 1\. Receptionist enters patient name or phone number in the global search bar to verify whether the patient already has a record. <br>2. System returns zero exact matches; Receptionist clicks **New Patient Registration**. <br>3. Receptionist enters mandatory demographics (`firstName`, `lastName`, `sex`, `dateOfBirth` or `estimatedAge`, `phoneNumber`, `addressQuarter`, `preferredLanguage`) and optional `nextOfKin`, `bloodGroup`, `allergies`, `insuranceProvider`, and webcam/tablet photo. <br>4. Receptionist clicks **Save & Register**. <br>5. System executes duplicate screening check against existing active patients. <br>6. No conflicting duplicate found; System generates UUID `patientId` and sequential `clinicId` (`SPC-2026-00001`), sets `status = ACTIVE`, and saves encrypted PHI fields. <br>7. System publishes `patient.registered.v1`, logs creation in `audit-service`, and displays the new Patient Summary Card with option to **Check In to Queue**. | 
| **Alternative Flows** | **Alt-A (Potential Duplicate Detected):** Step 5 finds an existing patient with matching phone number or name + DOB. System displays a side-by-side comparison modal; Receptionist either selects the existing patient record (preventing duplication) or clicks **Confirm Distinct Individual** to proceed. <br>**Alt-B (Estimated Age Provided):** Patient does not know exact birth date; Receptionist enters estimated age in years (e.g., `42`), and System computes an approximate `dateOfBirth` flagged with `isDobEstimated = true`. | 
| **Exception Flows** | **Exc-1 (Invalid Phone Format or Missing Mandatory Field):** System highlights invalid fields in active UI language (`EN`/`FR`) and blocks submission (`422 ERR_VALIDATION`). <br>**Exc-2 (Offline Mode / LAN Unreachable):** System persists patient locally in encrypted SQLCipher DB, issues provisional ID `TMP-TAB01-0004`, and queues mutation in `SyncOutbox` for automatic reconciliation upon LAN reconnection. | 
| **Postconditions** | Patient holds an `ACTIVE` record with a unique `clinicId`, ready for immediate queue check-in, clinical consultation, lab orders, pharmacy dispensing, and billing. | 

## 5. Patient Management Business Rules

| Rule ID | Rule Name | Rule Definition | Status | 
| ----- | ----- | ----- | ----- | 
| **BR-PAT-01 / SRS-BRL-01** | Unique Lifetime Clinic ID | Every registered patient SHALL be assigned exactly one immutable `clinicId` (`SPC-YYYY-NNNNN`) upon canonical server persistence. | Confirmed | 
| **BR-PAT-02** | Mandatory Minimum Demographics | A patient record SHALL NOT be created without `firstName`, `lastName`, `sex`, `dateOfBirth` (or `estimatedAge`), and a contact `phoneNumber` (or guardian/next-of-kin phone for minors). | Confirmed | 
| **BR-PAT-03** | Duplicate Screening Gate | The system SHALL execute duplicate detection prior to creating a new patient record and require explicit user confirmation if a probable match is found. | Confirmed | 
| **BR-PAT-04** | Active Status Requirement | Only patients with `status = ACTIVE` may be checked into consultation queues or have new clinical encounters opened. | Confirmed | 
| **BR-PAT-05** | Non-Destructive Archival | Patient records SHALL NEVER be physically deleted; duplicate or inactive records transition to `MERGED` or `ARCHIVED` with full historical preservation. | Confirmed | 
| **BR-PAT-06** | National ID & Photo Governance | Confirm whether Cameroon CNI (National Identity Card) number and patient photograph are optional or mandatory for adult OPD registrations (`OD-01`). | Open Decision (`OD-01`) | 

## 6. Logical Data Dictionary (`Patient Service` Owned Entities)

The Patient Service exclusively owns the `Patient` aggregate root, including embedded contact, allergy, and insurance metadata. Fields marked `Sensitive = Yes` contain Protected Health Information (PHI) and require AES-256 encryption at rest and SQLCipher encryption in local offline caches.

| Field Name | Data Type | Length | Mand. | Sens. | Validation & Business Constraints | 
| ----- | ----- | ----- | ----- | ----- | ----- | 
| `patientId` | `UUID` | 36 | Yes | No | System-generated UUID v4; primary key across all microservices. | 
| `clinicId` | `String` | 20 | Yes | No | Unique human-readable ID: `SPC-YYYY-NNNNN` (or `TMP-*` offline). | 
| `firstName` | `String` | 100 | Yes | Yes | Given name(s); trimmed, minimum 2 characters. | 
| `lastName` | `String` | 100 | Yes | Yes | Family name / surname; trimmed, minimum 2 characters. | 
| `sex` | `Enum` | — | Yes | No | Allowed: `MALE`, `FEMALE`, `OTHER`. | 
| `dateOfBirth` | `Date` | — | Yes | Yes | ISO 8601 Date (`YYYY-MM-DD`); must be $\le$ current date and $\ge 1900-01-01$. | 
| `isDobEstimated` | `Boolean` | — | Yes | No | Default: `false`; `true` when derived from estimated age input. | 
| `phoneNumber` | `String` | 20 | Yes | Yes | Normalized E.164 format (`+2376XXXXXXXX`); indexed for fast lookup. | 
| `nationalIdNumber` | `String` | 50 | No | Yes | Optional Cameroon CNI or passport number. | 
| `addressQuarter` | `String` | 200 | No | Yes | Residential quarter/neighborhood & town (e.g., *Nkwen, Bamenda*). | 
| `preferredLanguage` | `Enum` | — | Yes | No | Default: `EN`. Allowed: `EN` (English), `FR` (French). | 
| `bloodGroup` | `Enum` | — | No | Yes | Default: `UNKNOWN`. Allowed: `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`, `UNKNOWN`. | 
| `allergies` | `JSON Array` | — | No | Yes | Array of `{ allergen, category, severity: 'MILD'|'MODERATE'|'SEVERE', reaction }`. | 
| `nextOfKin` | `JSON` | — | No | Yes | Object `{ fullName, relationship, phoneNumber }`. | 
| `insuranceInfo` | `JSON` | — | No | Yes | Optional `{ providerName, policyNumber, coveragePercent, validUntil }`. | 
| `photoUrl` | `String` | 500 | No | Yes | Internal encrypted object storage path for patient portrait. | 
| `status` | `Enum` | — | Yes | No | Default: `ACTIVE`. Allowed: `ACTIVE`, `ARCHIVED`, `MERGED`. | 
| `mergedIntoPatientId` | `UUID` | 36 | No | No | Populated only when `status = MERGED`; points to surviving `patientId`. | 
| `createdBy` / `createdAt` | `UUID` / `DT` | 36 | Yes | No | Registering staff `userId` and ISO 8601 UTC timestamp. | 

## 7. REST API & Domain Event Contracts

All REST endpoints are exposed under `/api/v1` via the API Gateway, enforcing JWT authentication, RBAC authorization, `X-Correlation-ID` propagation, and the standard ClinicCare JSON response envelope.

| Method | Endpoint Path `[PROPOSED]` | Caller / Consumer | Purpose & Behavior | 
| ----- | ----- | ----- | ----- | 
| `GET` | `/api/v1/patients?q={query}&page={n}` | All Staff Roles | Fast multi-criteria search by `clinicId`, name, phone, or `nationalIdNumber` ($\le 500\text{ ms}$). | 
| `POST` | `/api/v1/patients` | `Receptionist`, `Admin` | Screen for duplicates and create a new `ACTIVE` patient record with canonical `SPC-YYYY-NNNNN` ID. | 
| `GET` | `/api/v1/patients/{patientId}` | All Authorized Staff | Retrieve full patient demographic profile, clinical allergy banner, and insurance info (logged in audit trail). | 
| `PUT` | `/api/v1/patients/{patientId}` | `Receptionist`, `Admin`, `Doctor`, `Nurse` | Update demographic fields (`Receptionist`/`Admin`) or allergy/blood-group flags (`Doctor`/`Nurse`). | 
| `POST` | `/api/v1/patients/{patientId}/photo` | `Receptionist`, `Admin` | Upload/replace compressed patient profile photo ($\le 250\text{ KB}$). | 
| `POST` | `/api/v1/patients/merge` | `Admin` only | Merge duplicate `sourcePatientId` into `targetPatientId` and emit `patient.merged.v1`. | 

### Asynchronous Domain Events Published

| Event Type (Versioned) | Subscribing Services | Payload & Behavioral Contract | 
| ----- | ----- | ----- | 
| `patient.registered.v1` | Reporting Service, Sync Service | Published on new canonical registration. Carries `patientId`, `clinicId`, `sex`, `ageCohort`, `preferredLanguage`, and `registeredAt` (PHI minimized). | 
| `patient.updated.v1` | Clinical, Lab, Pharmacy, Billing, Sync | Published when demographics, allergies, or insurance details change so downstream read models stay current. | 
| `patient.id.reconciled.v1` | Appointment, Clinical, Lab, Pharmacy, Billing | Published when an offline provisional `TMP-*` patient record receives its canonical `SPC-YYYY-NNNNN` Clinic ID. | 
| `patient.merged.v1` | Appointment, Clinical, Lab, Pharmacy, Billing, Reporting | Published upon Admin duplicate merge so all historical encounters, lab results, prescriptions, and invoices re-link to `targetPatientId`. | 

## 8. User Interface, Error Handling & Verification

### 8.1 User Interface Requirements

* **Global Patient Search Bar:** Accessible from the top navigation header across reception and clinical screens; supports instant type-ahead search with keyboard shortcut and barcode/QR scan input for Clinic ID cards.

* **Bilingual Registration Wizard / Form:** Clean single-page form grouped into *Personal Identity*, *Contact & Address*, *Next of Kin*, and *Clinical Alerts & Insurance*, with automatic age-to-DOB helper and `+237` phone mask.

* **Persistent Patient Summary Banner:** Displayed at the top of Queue, Consultation, Lab, Pharmacy, and Billing screens showing patient photo thumbnail, `clinicId`, full name, age/sex, blood group badge, and red/amber allergy chips.

### 8.2 Validation & Error Handling Matrix

| Error / Exception Scenario | HTTP / Error Code | System Response & Recovery | 
| ----- | ----- | ----- | 
| Probable duplicate patient detected on `POST /patients` | `409 ERR_DUPLICATE_CANDIDATE` | Return matching candidate profiles; UI displays side-by-side comparison modal allowing selection or explicit override (`forceCreate = true`). | 
| Missing mandatory demographic field or invalid `+237` phone | `422 ERR_VALIDATION` | Reject save; highlight invalid fields with localized `EN`/`FR` error messages. | 
| Future `dateOfBirth` entered | `422 ERR_VALIDATION` | Reject save; display `'Date of birth cannot be in the future'`. | 
| Non-Admin attempts `POST /patients/merge` or archival | `403 ERR_FORBIDDEN` | Reject request at Gateway & Patient Service; record denied attempt in `audit-service`. | 
| LAN offline during registration | Local SQLCipher Queued | Persist patient locally with `TMP-*` ID; enqueue in `SyncOutbox` and reconcile automatically within $\le 5\text{ min}$ of reconnection. | 

### 8.3 Dependencies & Open Decisions

* **Upstream & Downstream Dependencies:** Identity Service (JWT & RBAC validation), Audit Service (mandatory PHI access logging), Sync Service (offline `TMP-*` reconciliation), and Appointment/Clinical/Lab/Pharmacy/Billing services (`patientId` consumers).

* **OD-01 (Medium):** Confirm whether Cameroon National Identity Card (`CNI`) number and patient profile photo capture are optional or mandatory for adult registrations, and confirm the Clinic ID sequence reset cadence (annual `SPC-YYYY-NNNNN` vs. continuous).

### 8.4 Verification & Acceptance Test Coverage

| Test Case ID | Target Requirement(s) | Verification Method & Expected Outcome | 
| ----- | ----- | ----- | 
| `TC-PAT-001` | `FR-PAT-01`, `FR-PAT-02` | **Test (T):** Register a new patient with valid demographics; verify `SPC-YYYY-NNNNN` generation, UTC timestamp, and audit log entry. | 
| `TC-PAT-002` | `FR-PAT-03` | **Performance Test (T):** Query seeded database of $50,000$ patients by Clinic ID, partial name, and `+237` phone; verify response latency $\le 500\text{ ms}$. | 
| `TC-PAT-003` | `FR-PAT-04` | **Test (T):** Submit registration matching an existing patient's phone and DOB; verify `409` duplicate warning modal appears and prevents accidental duplicate creation. | 
| `TC-PAT-004` | `FR-PAT-06` | **Integration Test (T):** Record severe Penicillin allergy and `O-` blood group; verify high-visibility banner appears in EMR consultation and Pharmacy dispensing views. | 
| `TC-PAT-005` | `FR-PAT-08` | **Offline Sync Test (T):** Disconnect tablet from LAN, register patient (`TMP-*`), reconnect LAN; verify reconciliation to canonical `SPC-YYYY-NNNNN` within $\le 5\text{ min}$. | 
| `TC-PAT-006` | `FR-PAT-09`, `FR-PAT-10` | **Security & Admin Test (T):** Execute Admin merge of two duplicate profiles; verify source profile status becomes `MERGED` and all encounters/invoices transfer cleanly. | 
