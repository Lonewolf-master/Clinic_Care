# Module 6: Billing, Invoicing & Payments

**System:** ClinicCare — Patient Management System

**Client:** Santé Plus Polyclinic, Bamenda, Cameroon

**Responsible Microservice:** Billing & Revenue Service (`billing-service`)

**Target Delivery:** Sprint 6

**Baseline Sources:** ClinicCare FRS v1.0 (§5.6) & ClinicCare SRS v1.0 (§4.6, §5.2, §6.2, §7.1, §8.6, §14, §15, §16, §17)

## 1. Module Overview & Objectives

### 1.1 Module Overview

The Billing, Invoicing & Payments module automates patient financial accounting, multi-departmental charge aggregation, payment collection, and receipt issuance at Santé Plus Polyclinic. Rather than relying on manual paper charge slips across departments, the Billing Service consumes real-time domain events from Clinical (`consultation.completed`), Laboratory (`lab.results.validated`), and Pharmacy (`medication.dispensed`), automatically compiling itemized patient invoices denominated in Central African CFA Francs ($\text{XAF}$). Cashiers record full or partial settlements across Cash, Mobile Money (MTN MoMo / Orange Money), and Insurance/Corporate accounts, issuing sequentially numbered, tamper-evident receipts and tracking outstanding balances.

### 1.2 Objectives

* **Automated Multi-Departmental Charge Aggregation:** Automatically capture billable line items from consultations, validated laboratory investigations, and dispensed pharmacy medications without manual re-entry.

* **$\text{XAF}$ Currency Precision & Pricing Governance:** Calculate all subtotals, discounts, insurance co-payments, and totals strictly in Central African CFA Francs ($\text{XAF}$) using integer/zero-decimal precision.

* **Flexible Multi-Mode Payment Collection:** Support full and partial settlements via Cash ($\text{XAF}$), Mobile Money (MTN MoMo / Orange Money transaction reference capture), and Corporate/Insurance billing.

* **Sequential Receipt Generation & Immutability:** Issue unique, sequentially numbered printable/PDF receipts for every payment transaction and lock settled invoices against unauthorized modification.

* **Daily Cashier Reconciliation & Auditability:** Provide end-of-shift cash-up and payment reconciliation summaries with complete audit trails for discounts, voids, and credit notes.

## 2. Actors, Consumers & Preconditions

### 2.1 Actors & Service Consumers

* **Primary Actor:** **Cashier / Billing Officer** — Reviews open patient invoices, adds approved ad-hoc service/procedure charges, applies authorized discounts, records payments across supported tender types, issues official receipts, and performs end-of-day cash reconciliation.

* **Secondary Actor:** **Receptionist** — May view patient outstanding balance status at check-in or checkout and direct patients to the cashier desk.

* **Administrative Actor:** **Admin / Accountant** — Configures the master service tariff/price catalogue (`ServiceTariff`), approves high-value discounts or invoice voids/credit notes, and exports financial revenue reports.

* **Upstream & Downstream Services:**

  * **Clinical / EMR Service (`clinical-service`):** Publishes `consultation.completed` events triggering consultation fee line items.

  * **Laboratory Service (`laboratory-service`):** Publishes `lab.results.validated` events triggering laboratory investigation charges.

  * **Pharmacy Service (`pharmacy-service`):** Publishes `medication.dispensed` events triggering dispensed medication charges.

  * **Reporting Service (`reporting-service`):** Consumes `payment.recorded` and `invoice.settled` events for daily revenue, collection efficiency, and receivables reporting.

### 2.2 Preconditions

| Operation | Required Precondition | Authorized Role(s) | 
| ----- | ----- | ----- | 
| **Auto-Generate / Append Invoice Line** | Valid `patientId` exists; domain event (`consultation.completed`, `lab.results.validated`, or `medication.dispensed`) received with valid tariff/unit price. | System (`Billing Service`) | 
| **View Patient Invoice & Balance** | Patient record exists in Patient Service. | `Cashier`, `Receptionist` (balance summary), `Admin` | 
| **Add Manual Service / Procedure Charge** | Open invoice (`DRAFT` or `UNPAID`) exists; service item exists in `ServiceTariff`. | `Cashier`, `Admin` | 
| **Apply Discount** | Open invoice exists; discount percentage/amount within role threshold (or Admin PIN/approval provided). | `Cashier` (capped), `Admin` | 
| **Record Payment & Issue Receipt** | Open invoice (`UNPAID` or `PARTIALLY_PAID`) exists with $\text{balanceDue} > 0$; payment amount $> 0$ and $\le \text{balanceDue}$. | `Cashier` | 
| **Void Invoice / Issue Credit Note** | Invoice exists; mandatory reversal reason provided. | `Admin` only | 

## 3. Functional Requirements (Consolidated FRS & SRS)

> **Preservation & Traceability Note:** Both original FRS identifiers (`FR-BIL-01` through `FR-BIL-12`) and formalized SRS identifiers (`FR-BIL-01` through `FR-BIL-08`, `SRS-BRL-07`, `SRS-BRL-08`) are preserved below to maintain 100% traceability across both specification baselines.

### 3.1 FRS Baseline Requirements (`FR-BIL-01` to `FR-BIL-12`)

| Req. ID | Requirement Description | Actor | Priority | Acceptance Criteria | 
| ----- | ----- | ----- | ----- | ----- | 
| **FR-BIL-01** (FRS) | Automatically create or append to an open patient encounter invoice when consultation, laboratory, or pharmacy billable events occur. | System | Must Have | Line items appear on patient invoice within 15 seconds of upstream event completion. | 
| **FR-BIL-02** (FRS) | Display itemized invoice breakdown showing service category (Consultation, Lab, Pharmacy, Procedure), item description, quantity, unit price ($\text{XAF}$), and line total. | Cashier | Must Have | All line items, subtotals, discounts, paid amount, and balance due are clearly displayed. | 
| **FR-BIL-03** (FRS) | Allow Cashier to manually add billable clinical procedures or nursing consumables from a configured service tariff list. | Cashier | Must Have | Selected tariff item appended to open invoice with unit price auto-populated from catalogue. | 
| **FR-BIL-04** (FRS) | Calculate all monetary values strictly in Central African CFA Francs ($\text{XAF}$) formatted with thousand separators and zero decimal places. | System | Must Have | All currency displays and calculations use $\text{XAF}$ integer arithmetic (no floating-point rounding drift). | 
| **FR-BIL-05** (FRS) | Support recording full or partial payments against an invoice, automatically updating invoice status (`UNPAID`, `PARTIALLY_PAID`, `PAID`). | Cashier, System | Must Have | Partial payment sets status to `PARTIALLY_PAID` and updates $\text{balanceDue}$; full settlement sets `PAID`. | 
| **FR-BIL-06** (FRS) | Support multiple payment methods: Cash ($\text{XAF}$), Mobile Money (MTN MoMo, Orange Money) with mandatory transaction reference ID, and Insurance/Corporate credit. | Cashier | Must Have | Payment method captured; Mobile Money requires external transaction reference number. | 
| **FR-BIL-07** (FRS) | Generate a unique, sequentially numbered official receipt (`REC-YYYY-NNNNNN`) for every recorded payment, formatted for thermal (80mm) or A4 printing. | System, Cashier | Must Have | Receipt contains clinic header, receipt number, invoice ID, patient details, itemized charges, amount paid, balance due, payment method, and cashier ID. | 
| **FR-BIL-08** (FRS) | Prevent editing or deletion of line items or payment amounts once an invoice is marked `PAID` or a payment is committed. | System | Must Have | Settled invoices and committed payments are immutable; corrections require an Admin-authorized Credit Note. | 
| **FR-BIL-09** (FRS) | Support applying fixed-amount or percentage discounts to an invoice with mandatory reason entry and role-based authorization limits. | Cashier, Admin | Should Have | Discount recorded with `discountReason` and `approvedBy`; discounts exceeding Cashier threshold require Admin approval. | 
| **FR-BIL-10** (FRS) | Provide an end-of-shift / daily cashier reconciliation view summarizing total collections grouped by payment method (Cash, MTN MoMo, Orange Money, Insurance). | Cashier, Admin | Must Have | Report accurately reconciles system-recorded payments per cashier per shift/date. | 
| **FR-BIL-11** (FRS) | Maintain a complete chronological billing and payment ledger per patient, highlighting any unpaid historical balances. | Cashier, Receptionist | Must Have | Patient financial history displays all invoices, receipts, and cumulative outstanding debt. | 
| **FR-BIL-12** (FRS) | Support generating a formal Credit Note / Void workflow (Admin only) to reverse erroneous charges without deleting financial records. | Admin | Must Have `[PO]` | Original invoice/payment retained in ledger; offsetting Credit Note generated with mandatory audit reason. | 

### 3.2 SRS Formalized & Expanded Specifications (`FR-BIL-01` to `FR-BIL-08`)

| SRS ID | Capability | Owning Service | Detailed SRS Specification & Constraints | 
| ----- | ----- | ----- | ----- | 
| **FR-BIL-01** (SRS) | Event-Driven Charge Aggregation | Billing Svc | Idempotently consumes `consultation.completed.v1`, `lab.results.validated.v1`, and `medication.dispensed.v1` events, consolidating same-visit charges onto an active encounter invoice (`INV-YYYY-NNNNNN`). | 
| **FR-BIL-02** (SRS) | Master Service Tariff Catalogue | Billing Svc | Admin-managed tariff table defining `serviceCode`, `category` (`CONSULTATION`, `LABORATORY`, `PROCEDURE`, `CONSUMABLE`), `nameEn`, `nameFr`, `unitPriceXaf`, and `isActive`. | 
| **FR-BIL-03** (SRS) | Multi-Tender & Split Payment Engine | Billing Svc | Supports single or split-tender settlements across `CASH_XAF`, `MTN_MOMO`, `ORANGE_MONEY`, and `INSURANCE_CORPORATE`. Enforces $\sum \text{payments} \le \text{netTotalXaf}$. | 
| **FR-BIL-04** (SRS) | Tamper-Evident Receipt Generation | Billing Svc | Generates sequential receipt numbers (`REC-YYYY-NNNNNN`) with deterministic printable HTML/PDF templates (80mm thermal POS & A4) in English or French. | 
| **FR-BIL-05** (SRS) | Invoice Immutability & Credit Notes | Billing Svc | Locks invoice line items upon first payment or `PAID` transition. Any post-payment adjustment requires an Admin-authorized `CreditNote` entity linked to the original `invoiceId`. | 
| **FR-BIL-06** (SRS) | Discount Governance & Audit | Billing Svc | Enforces configurable discount caps (e.g., Cashier $\le 10\%$, Admin unlimited) and logs `discountAmountXaf`, `discountReason`, and `authorizedBy` in the immutable audit trail. | 
| **FR-BIL-07** (SRS) | Cashier Shift Close & Reconciliation | Billing Svc | Computes expected tender totals per cashier session (`expectedCashXaf`, `expectedMomoXaf`, `expectedOrangeXaf`) and captures declared cash count and variance notes. | 
| **FR-BIL-08** (SRS) | Financial Domain Event Emission | Billing Svc | Publishes `payment.recorded.v1` and `invoice.settled.v1` events to Reporting Service and Notification Service upon payment commitment. | 

## 4. Primary Use Case: `UC-BIL-01` — Consolidate Charges & Settle Patient Invoice

| Attribute | Specification Detail | 
| ----- | ----- | 
| **Use Case ID & Name** | `UC-BIL-01`: Consolidate Charges & Settle Patient Invoice | 
| **Primary Actor** | Cashier | 
| **Secondary Actors** | Patient, Clinical Service, Laboratory Service, Pharmacy Service, Billing Service, Reporting Service | 
| **Description** | The Billing Service aggregates consultation, laboratory, and pharmacy charges onto an encounter invoice; the Cashier reviews the itemized bill, records full or partial payment in $\text{XAF}$, and issues a sequentially numbered official receipt. | 
| **Preconditions** | Patient has an active invoice generated from at least one billable event or manual tariff entry. Cashier is authenticated with a valid JWT. | 
| **Trigger** | Patient presents at the cashier counter for checkout/payment. | 
| **Main Success Flow** | 1. Cashier searches for patient by Clinic ID, name, or phone number and opens their active invoice (`UNPAID` or `PARTIALLY_PAID`).<br>2. System displays all aggregated line items (Consultation fee, validated Lab tests, dispensed Pharmacy drugs) with unit prices and total in $\text{XAF}$.<br>3. Cashier optionally adds any ad-hoc nursing/procedure tariff items or applies an authorized discount.<br>4. Cashier selects payment method (`CASH_XAF`, `MTN_MOMO`, `ORANGE_MONEY`, or `INSURANCE_CORPORATE`), enters the amount tendered (and MoMo/Orange transaction ID if applicable), and clicks **Record Payment**.<br>5. System validates $\text{amountPaid} > 0$ and $\text{amountPaid} \le \text{balanceDue}$, persists an immutable `Payment` record, generates sequential receipt number `REC-YYYY-NNNNNN`, and updates invoice status (`PARTIALLY_PAID` or `PAID`).<br>6. System renders printable receipt (80mm thermal / A4) and publishes `payment.recorded.v1` (and `invoice.settled.v1` if balance reaches $0$). | 
| **Alternative Flows** | **Alt-A (Partial Payment):** Patient pays a portion of the bill; system records partial payment, updates `balanceDue`, sets status to `PARTIALLY_PAID`, and prints receipt showing remaining balance.<br>**Alt-B (Split Payment):** Patient pays part in Cash ($\text{XAF}$) and part via MTN MoMo; Cashier records two sequential payment entries against the same invoice. | 
| **Exception Flows** | **Exc-1 (Overpayment Attempt):** Entered amount exceeds `balanceDue`; system blocks commit with `422 ERR_VALIDATION` and displays exact balance due.<br>**Exc-2 (Offline Mode / LAN Interruption):** Payment and provisional offline receipt (`REC-OFF-...`) are saved in encrypted local SQLite storage and reconciled upon LAN reconnection (Module 10). | 
| **Postconditions** | Payment is immutably recorded. Receipt is issued. Invoice balance and status are updated accurately. Reporting Service reflects collected revenue. | 

## 5. Financial & Billing Business Rules

| Rule ID | Rule Name | Rule Definition | Status | 
| ----- | ----- | ----- | ----- | 
| **BR-BIL-01 / SRS-BRL-07** | No Overpayment | Total cumulative payments recorded against an invoice SHALL NEVER exceed the invoice's net payable total ($\sum \text{payments} \le \text{netTotalXaf}$). | Confirmed | 
| **BR-BIL-02 / SRS-BRL-08** | Settled Invoice Immutability | Once a payment is recorded or an invoice reaches `PAID` status, line items and committed payment amounts SHALL NOT be edited or deleted. Reversals require an Admin-approved Credit Note. | Confirmed | 
| **BR-BIL-03** | $\text{XAF}$ Integer Precision | All prices, discounts, payments, and balances must be stored and calculated as whole $\text{XAF}$ integers (no fractional centimes). | Confirmed | 
| **BR-BIL-04** | Idempotent Event Billing | Duplicate delivery of upstream events (`consultation.completed`, `lab.results.validated`, `medication.dispensed`) must never create duplicate invoice line items (enforced via `sourceEventId` / `sourceEntityId` uniqueness). | Confirmed | 
| **BR-BIL-05** | Mobile Money Reference Mandatory | Any payment recorded under `MTN_MOMO` or `ORANGE_MONEY` must capture a non-empty external transaction reference code. | Confirmed | 
| **BR-BIL-06** | Discount & Insurance Policy | Exact Cashier discount percentage ceiling and corporate/insurance co-payment split rules must be confirmed by clinic management. | Open Decision (`OD-12`) | 

## 6. Logical Data Dictionary (Billing Service Owned Entities)

The Billing Service exclusively owns `ServiceTariff`, `Invoice`, `InvoiceLineItem`, `Payment`, and `CreditNote`. Financial records are strictly protected against deletion and audited on every state change.

| Field Name | Entity | Type | Mand. | Sens. | Validation & Business Constraints | 
| ----- | ----- | ----- | ----- | ----- | ----- | 
| `invoiceId` | `Invoice` | UUID | Yes | No | System-generated UUID v4; primary key. | 
| `invoiceNumber` | `Invoice` | String | Yes | No | Sequential human-readable identifier: `INV-YYYY-NNNNNN`. | 
| `patientId` | `Invoice` | UUID | Yes | No | Logical FK $\rightarrow$ Patient Service `Patient` entity. | 
| `encounterId` | `Invoice` | UUID | No | No | Logical FK $\rightarrow$ Clinical Service `Encounter` entity (null for standalone walk-in lab/pharmacy). | 
| `subtotalXaf` | `Invoice` | BigInt | Yes | No | Sum of all `lineTotalXaf` values in $\text{XAF}$; $\ge 0$. | 
| `discountXaf` | `Invoice` | BigInt | Yes | No | Total approved discount in $\text{XAF}$; $0 \le \text{discountXaf} \le \text{subtotalXaf}$. | 
| `netTotalXaf` | `Invoice` | BigInt | Yes | No | Computed: $\text{subtotalXaf} - \text{discountXaf}$. | 
| `amountPaidXaf` | `Invoice` | BigInt | Yes | No | Sum of committed payments minus credit notes; $\ge 0$. | 
| `balanceDueXaf` | `Invoice` | BigInt | Yes | No | Computed: $\text{netTotalXaf} - \text{amountPaidXaf}$; $\ge 0$. | 
| `status` | `Invoice` | Enum | Yes | No | `UNPAID`, `PARTIALLY_PAID`, `PAID`, `VOIDED`. | 
| `lineItemId` | `InvoiceLineItem` | UUID | Yes | No | Primary key; paired with unique `(sourceService, sourceEntityId)` for idempotency. | 
| `category` | `InvoiceLineItem` | Enum | Yes | No | `CONSULTATION`, `LABORATORY`, `PHARMACY`, `PROCEDURE`, `CONSUMABLE`. | 
| `description` | `InvoiceLineItem` | String | Yes | No | Service, test, or medication name (max 250 chars). | 
| `quantity` / `unitPriceXaf` | `InvoiceLineItem` | Int/BigInt | Yes | No | Quantity ($\ge 1$) and unit price in $\text{XAF}$ ($\ge 0$). | 
| `paymentId` | `Payment` | UUID | Yes | No | System-generated UUID v4; immutable payment record ID. | 
| `receiptNumber` | `Payment` | String | Yes | No | Sequential official receipt number: `REC-YYYY-NNNNNN`. | 
| `amountXaf` | `Payment` | BigInt | Yes | No | Payment amount in $\text{XAF}$; strictly $> 0$. | 
| `paymentMethod` | `Payment` | Enum | Yes | No | `CASH_XAF`, `MTN_MOMO`, `ORANGE_MONEY`, `INSURANCE_CORPORATE`. | 
| `externalRef` | `Payment` | String | Cond. | No | Mandatory for `MTN_MOMO` / `ORANGE_MONEY` / `INSURANCE_CORPORATE` (max 100 chars). | 
| `collectedBy` / `paidAt` | `Payment` | UUID/DT | Yes | No | Collecting `Cashier` `userId` and ISO 8601 UTC timestamp. | 

## 7. REST API & Domain Event Contracts

| Method | Endpoint Path `[PROPOSED]` | Caller / Consumer | Purpose & Behavior | 
| ----- | ----- | ----- | ----- | 
| `GET` | `/api/v1/billing/invoices?patientId={id}&status={s}` | Cashier, Receptionist, Admin | Retrieve patient invoices or filter clinic-wide open/unpaid bills. | 
| `GET` | `/api/v1/billing/invoices/{id}` | Cashier, Admin | Retrieve full itemized invoice, applied discounts, and payment history. | 
| `POST` | `/api/v1/billing/invoices/{id}/items` | Cashier, Admin | Append manual tariff service/procedure line item to an `UNPAID` invoice. | 
| `POST` | `/api/v1/billing/invoices/{id}/discount` | Cashier, Admin | Apply validated discount with mandatory reason and authorization check. | 
| `POST` | `/api/v1/billing/invoices/{id}/payments` | Cashier | Record payment, generate sequential receipt `REC-YYYY-NNNNNN`, emit `payment.recorded.v1`. | 
| `POST` | `/api/v1/billing/invoices/{id}/credit-notes` | Admin | Issue formal credit note/void reversal with mandatory audit reason. | 
| `GET` | `/api/v1/billing/reconciliation?date={YYYY-MM-DD}` | Cashier, Admin | Retrieve daily/shift payment breakdown by cashier and payment method. | 

### Asynchronous Domain Events Consumed & Published

| Event Type & Direction | Counterparty Service(s) | Payload & Behavioral Contract | 
| ----- | ----- | ----- | 
| `consultation.completed.v1` *(Consumed)* | Clinical Service $\rightarrow$ Billing Service | Consumed idempotently to append the encounter consultation fee (from `ServiceTariff`) onto the patient's active invoice. | 
| `lab.results.validated.v1` *(Consumed)* | Laboratory Service $\rightarrow$ Billing Service | Consumed idempotently to append validated laboratory investigation charges onto the patient's active invoice. | 
| `medication.dispensed.v1` *(Consumed)* | Pharmacy Service $\rightarrow$ Billing Service | Consumed idempotently to append dispensed medication quantities and unit prices onto the patient's active invoice. | 
| `payment.recorded.v1` & `invoice.settled.v1` *(Published)* | Billing Service $\rightarrow$ Reporting Service | Published upon payment commitment to update real-time revenue dashboards, daily collection totals, and accounts receivable metrics. | 

## 8. User Interface, Error Handling & Verification

### 8.1 User Interface Requirements

* **Cashier Billing Queue & Search:** Displays patients with `UNPAID` or `PARTIALLY_PAID` invoices, total amount due in $\text{XAF}$, and quick lookup by Clinic ID or name.

* **Itemized Invoice & Payment Screen:** Groups charges clearly by department (Consultation, Lab, Pharmacy, Procedures), displays live balance calculation in $\text{XAF}$, provides quick tender buttons (`Cash XAF`, `MTN MoMo`, `Orange Money`, `Insurance`), and triggers one-click receipt printing (80mm POS thermal or A4).

* **Daily Cashier Cash-Up View:** Summarizes total transactions and $\text{XAF}$ totals per payment channel for the active cashier's shift.

### 8.2 Validation & Error Handling Matrix

| Error / Exception Scenario | HTTP / Error Code | System Response & Recovery | 
| ----- | ----- | ----- | 
| Payment amount exceeds `balanceDueXaf` or $\le 0$ | `422 ERR_VALIDATION` | Reject payment; display exact `balanceDueXaf` in $\text{XAF}$. | 
| Mobile Money payment submitted without transaction reference | `422 ERR_VALIDATION` | Block submission; highlight external transaction reference field as required. | 
| Attempt to modify line items on a `PAID` or partially paid invoice | `409 / 422 Locked` | Reject edit; instruct user that an Admin Credit Note is required for adjustments. | 
| Cashier attempts discount above role ceiling | `403 ERR_FORBIDDEN` | Prompt for Admin authorization override or reject request. | 
| Duplicate upstream domain event received | `200 Idempotent No-Op` | Deduplicate by `(sourceService, sourceEntityId)`; prevent double-billing patient. | 

### 8.3 Dependencies & Open Decisions

* **Upstream & Downstream Dependencies:** Clinical Service (`consultation.completed`), Laboratory Service (`lab.results.validated`), Pharmacy Service (`medication.dispensed`), Reporting Service (`payment.recorded`), and Sync Service (offline payment/receipt reconciliation).

* **Open Decision `OD-12` (Medium):** Confirm Cashier discount ceiling percentage, approved Corporate/Insurance payer list, and whether laboratory/pharmacy charges are billed prior to service execution (pre-pay) or upon validation/dispensing (post-service) for outpatient visits.

* **Tariff Seed Data `[Admin/Finance]`:** Confirm master $\text{XAF}$ consultation fees, procedure tariffs, and laboratory test prices prior to Sprint 6 deployment.

### 8.4 Verification & Acceptance Test Coverage

| Test Case ID | Target Requirement(s) | Verification Method & Expected Outcome | 
| ----- | ----- | ----- | 
| **TC-BIL-001** | `FR-BIL-01`, `BR-BIL-04` | **Integration Test (T):** Complete consultation, validate lab test, and dispense drug; verify single consolidated invoice with 3 department line items and no duplicates on replay. | 
| **TC-BIL-002** | `FR-BIL-04`, `FR-BIL-05`, `FR-BIL-06` | **Test (T):** Record partial Cash payment followed by MTN MoMo payment; verify status transitions `UNPAID` $\rightarrow$ `PARTIALLY_PAID` $\rightarrow$ `PAID` with exact $\text{XAF}$ math. | 
| **TC-BIL-003** | `BR-BIL-01`, `FR-BIL-06` | **Negative Test (T):** Attempt overpayment ($> \text{balanceDue}$) and MoMo payment without reference ID; verify `422` validation errors. | 
| **TC-BIL-004** | `FR-BIL-07`, `FR-BIL-08` | **Demonstration & Security Test (D + T):** Print sequential receipt `REC-YYYY-NNNNNN`; attempt to edit settled invoice; verify lock enforcement. | 
| **TC-BIL-005** | `FR-BIL-10`, `FR-BIL-12` | **Test (T):** Issue Admin Credit Note and run daily cashier reconciliation; verify net totals per payment method match ledger exactly. | 