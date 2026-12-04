# Module 7: Reporting, Analytics & Dashboards

**System:** ClinicCare — Patient Management System

**Client:** Santé Plus Polyclinic, Bamenda, Cameroon

**Responsible Microservice:** Reporting & Analytics Service (`reporting-service`)

**Target Delivery:** Sprint 7

**Baseline Sources:** ClinicCare FRS v1.0 (§5.7) & ClinicCare SRS v1.0 (§4.7, §5.2, §6.2, §7.1, §8.6, §14, §15, §16, §17)

## 1. Module Overview & Objectives

### 1.1 Module Overview

The Reporting, Analytics & Dashboards module provides Santé Plus Polyclinic leadership, clinical department leads, and administrative staff with real-time operational visibility, financial analytics, and standardized epidemiological reporting. Built on a read-optimized CQRS (Command Query Responsibility Segregation) aggregation store, the Reporting Service subscribes asynchronously to domain events across Patient, Appointment, Clinical/EMR, Laboratory, Pharmacy, and Billing services. It powers role-scoped operational dashboards and generates exportable reports (`PDF`, `CSV`, `Excel/XLSX`) including Cameroon Ministry of Public Health (MINSANTE) / District Health Service (DHIS2-aligned) morbidity summaries.

### 1.2 Objectives

* **Event-Driven Analytical Read Models:** Consume domain events across all clinical and operational microservices without imposing analytical query load on transactional OLTP databases.

* **Role-Scoped Operational Dashboards:** Deliver real-time KPI dashboards tailored by user role (Admin/Director executive overview, Clinical/ICD-10 trends, Laboratory turnaround times, Pharmacy stock valuation, and Financial revenue).

* **Standardized Regulatory & MINSANTE Morbidity Reporting:** Aggregate outpatient attendance, age/sex demographics, and ICD-10 diagnosis distributions formatted for Cameroon District Health Service monthly submissions.

* **Multi-Format Export & Bilingual Output:** Enable one-click export of all standard reports to `PDF` (with clinic letterhead), `CSV`, and `XLSX` in English or French.

* **Strict Privacy & De-Identification Controls:** Enforce role-based access to financial versus clinical data and suppress/de-identify patient-level PII in aggregate statistical reports.

## 2. Actors, Consumers & Preconditions

### 2.1 Actors & Service Producers

* **Primary Actor:** **Admin / Clinic Director / Accountant** — Views executive KPI dashboards, generates financial revenue and receivables reports, reviews departmental productivity, and exports regulatory/operational reports.

* **Secondary Actor:** **Clinical Lead / Senior Doctor** — Views anonymized clinical morbidity reports, ICD-10 diagnosis trends, and consultation volume statistics.

* **Departmental Actors:** **Pharmacist & Laboratory Lead** — View department-specific inventory valuation/consumption and laboratory test volume/turnaround time (TAT) summaries.

* **Upstream Event Producers:**

  * **Patient Service (`patient-service`):** Publishes `patient.registered` events for new vs. returning patient metrics.

  * **Appointment & Queue Service (`appointment-service`):** Publishes `appointment.checkedIn` and `queue.completed` events for wait-time and attendance KPIs.

  * **Clinical / EMR Service (`clinical-service`):** Publishes `consultation.completed` events carrying anonymized age-group, sex, encounter type, and ICD-10 codes.

  * **Laboratory Service (`laboratory-service`):** Publishes `labRequest.created` and `lab.results.validated` events for test volume and TAT calculations.

  * **Pharmacy Service (`pharmacy-service`):** Publishes `medication.dispensed` and `inventory.alert.triggered` events for top-dispensed drugs and stock valuation.

  * **Billing Service (`billing-service`):** Publishes `payment.recorded` and `invoice.settled` events for $\text{XAF}$ revenue and tender breakdown analytics.

### 2.2 Preconditions

| Operation | Required Precondition | Authorized Role(s) | 
| ----- | ----- | ----- | 
| **View Executive Dashboard** | User is authenticated with `Admin` role; read-model projections active. | `Admin` | 
| **View Financial & Revenue Reports** | User is authenticated with `Admin` role (or authorized Accountant profile). | `Admin` | 
| **View Clinical & ICD-10 Morbidity Reports** | User is authenticated with `Admin` or `Doctor` (Clinical Lead) role. | `Admin`, `Doctor` | 
| **View Departmental Operational Reports** | User is authenticated with corresponding departmental role (`Laboratory`, `Pharmacist`, `Admin`). | `Laboratory`, `Pharmacist`, `Admin` | 
| **Export Report (`PDF`, `CSV`, `XLSX`)** | Report query executed with valid date range ($\le 366$ days); export action logged in audit trail. | `Admin`, `Doctor` (clinical only) | 

## 3. Functional Requirements (Consolidated FRS & SRS)

> **Preservation & Traceability Note:** Both original FRS identifiers (`FR-RPT-01` through `FR-RPT-10`) and formalized SRS identifiers (`FR-RPT-01` through `FR-RPT-07`, `SRS-BRL-09`) are preserved below to maintain 100% traceability across both specification baselines.

### 3.1 FRS Baseline Requirements (`FR-RPT-01` to `FR-RPT-10`)

| Req. ID | Requirement Description | Actor | Priority | Acceptance Criteria | 
| ----- | ----- | ----- | ----- | ----- | 
| **FR-RPT-01** (FRS) | Display a real-time executive dashboard showing daily patient visits, active queue length, consultations completed, and daily $\text{XAF}$ revenue collected. | Admin | Must Have | Dashboard loads within $\le 3$ seconds and reflects events within 60 seconds of occurrence. | 
| **FR-RPT-02** (FRS) | Generate a Patient Attendance & Demographics report filterable by date range, encounter type (`OPD`, `ANC`, `EMERGENCY`, `FOLLOW_UP`), sex, and age bracket. | Admin, Doctor | Must Have | Accurate counts of new vs. returning patients and demographic breakdown displayed. | 
| **FR-RPT-03** (FRS) | Generate a Clinical Morbidity & ICD-10 Diagnosis Frequency report ranking top diagnoses by ICD-10 code, age group, and sex. | Admin, Doctor | Must Have | Report aggregates primary and secondary ICD-10 diagnoses across selected date range. | 
| **FR-RPT-04** (FRS) | Generate a Financial Revenue & Collections report summarizing billed amounts, discounts, net collections ($\text{XAF}$), and outstanding balances by payment method. | Admin | Must Have | Totals reconcile 100% against Billing Service committed payment transactions. | 
| **FR-RPT-05** (FRS) | Generate a Departmental Revenue Breakdown report attributing gross and collected $\text{XAF}$ revenue across Consultation, Laboratory, Pharmacy, and Procedures. | Admin | Must Have | Line-item revenue accurately grouped by service category. | 
| **FR-RPT-06** (FRS) | Generate a Laboratory Performance & Turnaround Time (TAT) report showing test volumes by type and average/median time from specimen receipt to validation. | Admin, Laboratory | Should Have | Displays test counts, abnormal rate, and mean/median TAT in minutes/hours. | 
| **FR-RPT-07** (FRS) | Generate a Pharmacy Consumption & Inventory Valuation report listing top dispensed medications, current stock value ($\text{XAF}$), low-stock items, and near-expiry batches. | Admin, Pharmacist | Should Have | Displays dispensed quantities, unit cost/selling valuation, and expiry risk summary. | 
| **FR-RPT-08** (FRS) | Generate a Queue & Consultation Wait-Time report measuring average time from patient check-in to consultation start and consultation duration. | Admin | Should Have | Computes average and 90th-percentile wait times per day/department. | 
| **FR-RPT-09** (FRS) | Allow authorized users to export any tabular report in `PDF` (formatted with Santé Plus Polyclinic header), `CSV`, and `XLSX` formats. | Admin, Doctor | Must Have | Exported files download cleanly with accurate totals, filters applied, and generation timestamp. | 
| **FR-RPT-10** (FRS) | Enforce role-based access control on all dashboards and reports, preventing non-financial roles from viewing $\text{XAF}$ revenue reports and stripping PII from statistical exports. | System | Must Have | Unauthorized report requests return HTTP `403 Forbidden`; audit log records all report exports. | 

### 3.2 SRS Formalized & Expanded Specifications (`FR-RPT-01` to `FR-RPT-07`)

| SRS ID | Capability | Owning Service | Detailed SRS Specification & Constraints | 
| ----- | ----- | ----- | ----- | 
| **FR-RPT-01** (SRS) | Asynchronous Event-Driven Projection | Reporting Svc | Subscribes idempotently to domain events (`patient.registered.v1`, `consultation.completed.v1`, `lab.results.validated.v1`, `medication.dispensed.v1`, `payment.recorded.v1`) to maintain pre-aggregated daily/monthly fact tables. | 
| **FR-RPT-02** (SRS) | Role-Scoped Executive & Clinical Dashboards | Reporting Svc | Renders interactive KPI cards and trend charts (daily visits, revenue trend, top 10 ICD-10 diagnoses, queue wait times) scoped strictly by JWT user role. | 
| **FR-RPT-03** (SRS) | MINSANTE / District Health Morbidity Report | Reporting Svc | Generates standardized monthly outpatient morbidity tables stratified by WHO ICD-10 chapters/codes and standard MINSANTE age cohorts ($<1\text{ yr}$, $1\text{–}4$, $5\text{–}14$, $15\text{–}24$, $25\text{–}49$, $50+$) and sex. | 
| **FR-RPT-04** (SRS) | Financial Revenue, Receivables & Tender Analytics | Reporting Svc | Aggregates $\text{XAF}$ gross billing, discounts, net receipts by payment mode (`CASH_XAF`, `MTN_MOMO`, `ORANGE_MONEY`, `INSURANCE_CORPORATE`), and aged unpaid balances. | 
| **FR-RPT-05** (SRS) | Laboratory & Pharmacy Operational KPIs | Reporting Svc | Tracks laboratory test throughput, validation turnaround time (TAT), pharmaceutical dispensing volume, stock-out incidents, and near-expiry valuation. | 
| **FR-RPT-06** (SRS) | Bilingual Multi-Format Report Exporter | Reporting Svc | Generates print-ready `PDF`, `CSV`, and `XLSX` files localized in the user's active language (`EN` or `FR`) containing clinic header, filter parameters, generator identity, and UTC timestamp. | 
| **FR-RPT-07** (SRS) | De-Identification & Export Audit Logging | Reporting Svc | Strips direct patient identifiers (names, phone numbers, national IDs) from epidemiological/statistical reports and writes an immutable `AuditEvent` for every report generation or export. | 

## 4. Primary Use Case: `UC-RPT-01` — Generate & Export Monthly Clinical & Financial Report

| Attribute | Specification Detail | 
| ----- | ----- | 
| **Use Case ID & Name** | `UC-RPT-01`: Generate & Export Monthly Clinical & Financial Report | 
| **Primary Actor** | Admin (Clinic Director / Accountant) | 
| **Secondary Actors** | Reporting Service, Audit Service | 
| **Description** | An administrator opens the Reporting & Analytics workspace, selects a report template (e.g., Monthly Financial Revenue or MINSANTE ICD-10 Morbidity Report), configures date range and department filters, reviews on-screen KPIs, and exports the report as `PDF` or `XLSX`. | 
| **Preconditions** | User is authenticated with the `Admin` role and holds a valid JWT. | 
| **Trigger** | Admin navigates to the Reports & Analytics module and selects a report category. | 
| **Main Success Flow** | 1. Admin selects the desired report type (e.g., *Monthly Revenue & Collections* or *ICD-10 Morbidity Summary*). <br>2. Admin specifies start date, end date, and optional filters (department, payment method, encounter type). <br>3. System validates date range ($\text{startDate} \le \text{endDate}$ and span $\le 366$ days) and queries pre-aggregated read models. <br>4. System renders summary KPI cards, interactive charts, and itemized breakdown tables within $\le 3$ seconds. <br>5. Admin clicks **Export PDF** (or **Export XLSX / CSV**). <br>6. System generates the localized document stamped with Santé Plus Polyclinic branding, filter metadata, generator `userId`, and timestamp, initiates download, and writes an entry to the immutable audit log. | 
| **Alternative Flows** | **Alt-A (Zero records in selected period):** System displays an informative "No records found for the selected filter criteria" state with zeroed summary cards. <br>**Alt-B (Clinical Lead access):** A user with `Doctor` role accesses *Clinical Morbidity* reports; financial revenue widgets and export options are hidden/blocked (`403 Forbidden`). | 
| **Exception Flows** | **Exc-1 (Invalid date range > 366 days):** System returns `422 ERR_VALIDATION` prompting user to narrow the reporting window. <br>**Exc-2 (Event stream lag during LAN reconnection):** Dashboard displays a subtle "Last synced at [timestamp]" indicator reflecting offline batch sync status. | 
| **Postconditions** | Accurate, reproducible report displayed and exported; export event immutably logged in Audit Service. | 

## 5. Reporting Business Rules

| Rule ID | Rule Name | Rule Definition | Status | 
| ----- | ----- | ----- | ----- | 
| **BR-RPT-01 / SRS-BRL-09** | Read-Model Isolation | Analytical queries SHALL execute exclusively against Reporting Service read-model tables and SHALL NEVER query operational OLTP databases directly. | Confirmed | 
| **BR-RPT-02** | Financial Reconciliation Parity | Daily and monthly $\text{XAF}$ revenue totals in Reporting Service must reconcile identically with committed payments and credit notes in Billing Service. | Confirmed | 
| **BR-RPT-03** | PII De-Identification in Analytics | Epidemiological, morbidity, and operational productivity reports must aggregate counts by cohort and must not expose patient names, phone numbers, or addresses. | Confirmed | 
| **BR-RPT-04** | Role-Based Report Segregation | Financial revenue reports are restricted to `Admin`; `Doctor` users may access clinical/morbidity metrics; `Laboratory` and `Pharmacist` users are scoped to their respective operational metrics. | Confirmed | 
| **BR-RPT-05** | Mandatory Export Audit | Every export (`PDF`, `CSV`, `XLSX`) of any clinical or financial report must record `userId`, `reportType`, `filterParams`, `format`, and UTC timestamp in the audit log. | Confirmed | 
| **BR-RPT-06** | MINSANTE Template Alignment | Exact column layout and age-group stratification for the Cameroon District Health Service monthly report must be validated with the Clinic Director. | Open Decision (`OD-12`) | 

## 6. Logical Data Dictionary (Reporting Service Read-Model Entities)

The Reporting Service owns pre-aggregated analytical fact and summary entities populated via idempotent event consumers.

| Field Name | Entity | Type | Mand. | Sens. | Validation & Business Constraints | 
| ----- | ----- | ----- | ----- | ----- | ----- | 
| `factId` | `DailyClinicalFact` | `UUID` | Yes | No | Primary key; derived idempotently from source `encounterId`. | 
| `reportDate` | `DailyClinicalFact` | `Date` | Yes | No | UTC/WAT calendar date (`YYYY-MM-DD`) of encounter finalization. | 
| `encounterType` | `DailyClinicalFact` | `Enum` | Yes | No | `OPD`, `ANC`, `EMERGENCY`, `FOLLOW_UP`, `PROCEDURE`. | 
| `patientSex` / `ageCohort` | `DailyClinicalFact` | `String` | Yes | No | De-identified cohort (`<1`, `1-4`, `5-14`, `15-24`, `25-49`, `50+`). | 
| `icd10Codes` | `DailyClinicalFact` | `JSON[]` | Yes | No | Array of `{ code, description, isPrimary }` for morbidity aggregation. | 
| `waitTimeMinutes` | `DailyClinicalFact` | `Integer` | No | No | Elapsed minutes from queue check-in to consultation start ($\ge 0$). | 
| `revenueFactId` | `DailyRevenueFact` | `UUID` | Yes | No | Primary key; derived idempotently from source `paymentId` / `invoiceId`. | 
| `reportDate` | `DailyRevenueFact` | `Date` | Yes | No | Calendar date (`YYYY-MM-DD`) of financial transaction. | 
| `serviceCategory` | `DailyRevenueFact` | `Enum` | Yes | No | `CONSULTATION`, `LABORATORY`, `PHARMACY`, `PROCEDURE`, `OTHER`. | 
| `paymentMethod` | `DailyRevenueFact` | `Enum` | No | No | `CASH_XAF`, `MTN_MOMO`, `ORANGE_MONEY`, `INSURANCE_CORPORATE`. | 
| `billedXaf` / `collectedXaf` | `DailyRevenueFact` | `BigInt` | Yes | No | Integer $\text{XAF}$ amounts ($\ge 0$); zero decimal places. | 
| `exportLogId` | `ReportExportLog` | `UUID` | Yes | No | Immutable record of report generation (`userId`, `reportType`, `format`, `exportedAt`). | 

## 7. REST API & Domain Event Contracts

| Method | Endpoint Path `[PROPOSED]` | Caller / Consumer | Purpose & Behavior | 
| ----- | ----- | ----- | ----- | 
| `GET` | `/api/v1/reports/dashboard` | `Admin`, `Doctor`, `Lab`, `Pharmacist` | Retrieve role-scoped real-time KPI summary cards and 7/30-day trend series. | 
| `GET` | `/api/v1/reports/clinical/morbidity` | `Admin`, `Doctor` | Query ICD-10 diagnosis frequencies stratified by age cohort, sex, and date range. | 
| `GET` | `/api/v1/reports/financial/revenue` | `Admin` | Query $\text{XAF}$ billed vs. collected revenue by service category and payment method. | 
| `GET` | `/api/v1/reports/operations/lab-tat` | `Admin`, `Laboratory` | Query laboratory test volumes and average/median turnaround times. | 
| `GET` | `/api/v1/reports/operations/pharmacy` | `Admin`, `Pharmacist` | Query top dispensed drugs, stock valuation ($\text{XAF}$), and expiry/low-stock counts. | 
| `POST` | `/api/v1/reports/export` | `Admin`, `Doctor` | Generate and stream localized `PDF`, `CSV`, or `XLSX` report file and write audit log. | 

### Asynchronous Domain Events Consumed

| Event Type (Consumed) | Source Service | Analytical Projection Updated | 
| ----- | ----- | ----- | 
| `patient.registered.v1` | Patient Service | Increments daily new patient registration counters by demographic cohort. | 
| `consultation.completed.v1` | Clinical Service | Populates `DailyClinicalFact` (encounter type, ICD-10 codes, consultation duration). | 
| `lab.results.validated.v1` | Laboratory Service | Updates daily lab test volume, abnormal result counts, and specimen-to-validation TAT. | 
| `medication.dispensed.v1` | Pharmacy Service | Updates top-dispensed medication quantities and pharmaceutical consumption metrics. | 
| `payment.recorded.v1` / `invoice.settled.v1` | Billing Service | Populates `DailyRevenueFact` ($\text{XAF}$ collections by tender type and department). | 

## 8. User Interface, Error Handling & Verification

### 8.1 User Interface Requirements

* **Executive & Departmental Dashboard:** Displays clean KPI summary cards (Today's Visits, Average Wait Time, Validated Lab Tests, Today's Revenue in $\text{XAF}$), responsive bar/line charts, and a "Data fresh as of [timestamp]" badge.

* **Report Builder & Filter Bar:** Standardized filter header supporting preset ranges (*Today*, *This Week*, *This Month*, *Custom Range*), department/category dropdowns, and prominent **Export PDF**, **Export Excel (.xlsx)**, and **Export CSV** action buttons.

* **Bilingual Print Templates:** `PDF` exports render with Santé Plus Polyclinic Bamenda header, report title, active filter summary, formatted tables with $\text{XAF}$ thousand separators, and footer showing generator name and UTC/WAT timestamp.

### 8.2 Validation & Error Handling Matrix

| Error / Exception Scenario | HTTP / Error Code | System Response & Recovery | 
| ----- | ----- | ----- | 
| Non-Admin attempts to access financial revenue report | `403 ERR_FORBIDDEN` | Reject request at API Gateway & Reporting Service; log unauthorized attempt. | 
| `startDate` is after `endDate` or range $> 366$ days | `422 ERR_VALIDATION` | Return localized field validation error; prompt user to select valid range. | 
| Unsupported export format requested | `400 ERR_BAD_REQUEST` | Reject request; allow only `PDF`, `CSV`, or `XLSX`. | 
| PDF/XLSX rendering timeout on large dataset | `504 / Async Fallback` | Notify user cleanly and offer narrowed date filter or asynchronous export retry. | 

### 8.3 Dependencies & Open Decisions

* **Upstream Dependencies:** Event-bus reliability from Patient, Appointment, Clinical, Laboratory, Pharmacy, and Billing services; Identity Service JWT role claims; Audit Service immutable logging.

* **Open Decision `OD-12` (Medium):** Confirm exact column structure and disease grouping codes required by Santé Plus Polyclinic for monthly Cameroon District Health Service / MINSANTE reporting.

* **Open Decision `OD-13` (Low):** Confirm whether individual doctor productivity comparisons (consultations per physician) should be visible to all doctors or restricted strictly to the Clinic Director (`Admin`).

### 8.4 Verification & Acceptance Test Coverage

| Test Case ID | Target Requirement(s) | Verification Method & Expected Outcome | 
| ----- | ----- | ----- | 
| **TC-RPT-001** | `FR-RPT-01`, `FR-RPT-01 (SRS)` | Integration Test (`T`): Complete a consultation, lab validation, pharmacy dispense, and $\text{XAF}$ payment; verify dashboard KPIs update within 60s and load in $\le 3\text{s}$. | 
| **TC-RPT-002** | `FR-RPT-03`, `FR-RPT-03 (SRS)` | Test (`T`): Query ICD-10 morbidity report across multi-age/sex encounters; verify accurate cohort stratification and absence of patient PII. | 
| **TC-RPT-003** | `FR-RPT-04`, `FR-RPT-05` | Reconciliation Test (`T`): Compare Reporting Service $\text{XAF}$ revenue totals by tender and department against Billing Service ledger; verify 0 $\text{XAF}$ variance. | 
| **TC-RPT-004** | `FR-RPT-09`, `FR-RPT-06 (SRS)` | Demonstration & Test (`D + T`): Export reports to `PDF`, `CSV`, and `XLSX` in both English and French; verify formatting, clinic header, and audit log entry. | 
| **TC-RPT-005** | `FR-RPT-10`, `FR-RPT-07 (SRS)` | Security Test (`T`): Attempt to call `/api/v1/reports/financial/revenue` using a `Nurse` or `Doctor` JWT; verify HTTP `403 Forbidden`. | 