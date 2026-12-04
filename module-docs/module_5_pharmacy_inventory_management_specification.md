# Module 5: Pharmacy & Inventory Management

**System:** ClinicCare — Patient Management System

**Client:** Santé Plus Polyclinic, Bamenda, Cameroon

**Responsible Microservice:** Pharmacy Service (`pharmacy-service`)

**Target Delivery:** Sprint 5

**Baseline Sources:** ClinicCare FRS v1.0 (§5.5) & ClinicCare SRS v1.0 (§4.5, §5.2, §6.2, §7.1, §8.6, §14, §15, §16, §17)

---

## 1. Module Overview & Objectives

### 1.1 Module Overview
The Pharmacy & Inventory Management module digitizes medication dispensing, batch-level stock control, and pharmaceutical procurement tracking at Santé Plus Polyclinic. Electronic prescriptions issued by doctors in the Clinical/EMR module arrive automatically on the dispensary queue within 30 seconds (`prescription.created`). Pharmacists dispense medications using First-Expired, First-Out (FEFO) batch selection, strictly enforce non-negative stock and expiry date rules, execute complete or partial dispensing, receive automated low-stock and near-expiry alerts, and trigger automated billing line items for dispensed medications (`medication.dispensed`).

### 1.2 Objectives
* **Real-Time Prescription Queue:** Receive electronic prescriptions from the Clinical Service within 30 seconds of physician order creation without manual paper transcription.
* **FEFO Batch & Expiry Governance:** Track medicine stock by supplier batch number and expiration date, enforcing First-Expired, First-Out (FEFO) dispensing and blocking expired stock.
* **Atomic Inventory Integrity:** Decrement batch stock atomically at dispensing confirmation, preventing negative balances and handling partial dispensing gracefully.
* **Proactive Reorder & Expiry Alerts:** Trigger real-time alerts when medicine stock falls at or below configured reorder thresholds or when batches approach expiry within a configurable window (default: 60 days).
* **Automated Revenue & Audit Traceability:** Publish dispensed medication items directly to Billing Service for invoice generation while maintaining an immutable stock movement ledger.

---

## 2. Actors, Consumers & Preconditions

### 2.1 Actors & Service Consumers
* **Primary Actor:** **Pharmacist** — Views incoming prescription queue, inspects available FEFO batches, executes full or partial dispensing, records incoming supplier stock deliveries, conducts stock adjustments/write-offs, and reviews inventory valuation and expiry reports.
* **Secondary Actor:** **Doctor** — Issues electronic prescriptions during open consultations; may view real-time formulary availability if configured.
* **Administrative Actor:** **Admin** — Maintains the master drug formulary/catalogue (generic/brand names, forms, strengths, unit prices, reorder thresholds, expiry warning lead times) and approves major stock adjustments.
* **Upstream & Downstream Services:**
  * **Clinical / EMR Service (`clinical-service`):** Publishes `prescription.created` events.
  * **Billing Service (`billing-service`):** Consumes `medication.dispensed` events to append pharmacy charges (in XAF) to patient invoices.
  * **Notification Service (`notification-service`):** Dispatches low-stock and near-expiry alerts to Pharmacy and Admin staff.
  * **Reporting Service (`reporting-service`):** Aggregates dispensing volume, drug consumption, and inventory valuation reports.

### 2.2 Preconditions

| Operation | Required Precondition | Authorized Role(s) |
| :--- | :--- | :--- |
| **View Prescription Queue** | Prescription exists in Pharmacy Service (`status = PENDING` or `PARTIALLY_DISPENSED`). | `Pharmacist` (authenticated) |
| **Dispense Medication** | Prescription status is `PENDING` or `PARTIALLY_DISPENSED`; non-expired batch stock $> 0$. | `Pharmacist` |
| **Record Stock Receipt** | Medicine exists in master drug catalogue; valid supplier batch & future expiry date provided. | `Pharmacist`, `Admin` |
| **Adjust / Write-Off Stock** | Batch exists; mandatory adjustment reason code (`DAMAGED`, `EXPIRED`, `AUDIT_CORRECTION`) supplied. | `Pharmacist`, `Admin` |
| **Manage Drug Catalogue** | User is authenticated with `Admin` role (or authorized Pharmacy Lead). | `Admin` |

---

## 3. Functional Requirements (Consolidated FRS & SRS)

> **Preservation & Traceability Note:** Both original FRS identifiers (`FR-PHM-01` through `FR-PHM-13`) and formalized SRS identifiers (`FR-PHM-01` through `FR-PHM-08`, `SRS-BRL-05`, `SRS-BRL-06`) are preserved below to guarantee 100% requirements traceability.

### 3.1 FRS Baseline Requirements (`FR-PHM-01` to `FR-PHM-13`)

| Req. ID | Requirement Description | Actor | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| **FR-PHM-01** (FRS) | Display a real-time queue of pending prescriptions received from Clinical Service, ordered by creation time. | Pharmacist | Must Have | Queue updates within 30 seconds of prescription creation in EMR. |
| **FR-PHM-02** (FRS) | Display patient name, patient ID, prescribing doctor, and full medicine list (dose, frequency, duration, notes) per prescription. | Pharmacist | Must Have | All prescription header and line-item details clearly displayed. |
| **FR-PHM-03** (FRS) | Allow Pharmacist to dispense prescribed medicines in full or partially (recording exact quantity dispensed per item). | Pharmacist | Must Have | Status transitions to `DISPENSED` (all items fulfilled) or `PARTIALLY_DISPENSED`. |
| **FR-PHM-04** (FRS) | Automatically decrement available batch stock by the exact quantity dispensed upon dispensing confirmation. | System | Must Have | Stock balance reduced atomically; stock movement ledger entry created. |
| **FR-PHM-05** (FRS) | Prevent dispensing when available non-expired stock is zero or less than the requested dispense quantity. | System | Must Have | System blocks dispensing with clear insufficient-stock warning; negative stock impossible. |
| **FR-PHM-06** (FRS) | Prevent dispensing from any batch whose expiration date has passed (`expiryDate <= currentDate`). | System | Must Have | Expired batches are locked from dispensing selection and flagged as `EXPIRED`. |
| **FR-PHM-07** (FRS) | Support First-Expired, First-Out (FEFO) batch recommendation and selection during dispensing. | Pharmacist, System | Must Have | System auto-suggests earliest non-expired batch; manual override logged if used. |
| **FR-PHM-08** (FRS) | Maintain a master medicine/drug catalogue with generic name, brand name, dosage form, strength, unit of measure, unit price, and reorder level. | Admin, Pharmacist | Must Have | Catalogue items searchable by generic or brand name; unit prices feed Billing. |
| **FR-PHM-09** (FRS) | Record incoming stock deliveries with batch number, expiry date, quantity received, unit cost, supplier name, and receipt timestamp. | Pharmacist, Admin | Must Have | New batch record created; total available stock incremented immediately. |
| **FR-PHM-10** (FRS) | Support manual stock adjustments (damaged, expired write-off, physical count correction) with mandatory reason and user attribution. | Pharmacist, Admin | Should Have | Adjustment recorded in immutable ledger with `userId`, timestamp, delta, and reason. |
| **FR-PHM-11** (FRS) | Generate automated low-stock alerts when a medicine's total non-expired stock falls at or below its configured reorder level. | System, Notification Svc | Must Have | Alert triggered immediately upon stock falling $\le \text{reorderLevel}$; visible on Pharmacy dashboard. |
| **FR-PHM-12** (FRS) | Generate automated near-expiry alerts for batches expiring within a configurable threshold (default: 60 days). | System, Notification Svc | Must Have | Scheduled daily check flags batches within expiry window on Pharmacy dashboard. |
| **FR-PHM-13** (FRS) | Record dispensing user ID, timestamp, batch numbers, and quantities for every dispensing transaction. | System | Must Have | Dispensing record is immutable and linked to `prescriptionId` and `patientId`. |

### 3.2 SRS Formalized & Expanded Specifications (`FR-PHM-01` to `FR-PHM-08`)

| SRS ID | Capability | Owning Service | Detailed SRS Specification & Constraints |
| :--- | :--- | :--- | :--- |
| **FR-PHM-01** (SRS) | Receive Electronic Prescriptions | Pharmacy Svc | Consumes `prescription.created.v1` events from Clinical Service idempotently. Displays incoming orders on dispensary queue within 30s with patient demographics, prescriber, and medication instructions. |
| **FR-PHM-02** (SRS) | FEFO Dispensing & Partial Fulfillment | Pharmacy Svc | Auto-selects earliest expiring valid batch (FEFO). Supports full dispensing (`DISPENSED`) and partial dispensing (`PARTIALLY_DISPENSED`) when stock is limited or patient elects partial purchase, keeping remaining balance open. |
| **FR-PHM-03** (SRS) | Expired Stock Hard Block | Pharmacy Svc | Enforces hard server-side and UI validation preventing selection or dispensing of any batch where `expiryDate <= current UTC date`. |
| **FR-PHM-04** (SRS) | Atomic Stock Decrement & Ledger | Pharmacy Svc | Executes database-transactional stock decrement on dispensing confirmation and writes an append-only `StockMovement` record (`RECEIPT`, `DISPENSE`, `ADJUSTMENT`, `WRITE_OFF`) for full auditability. |
| **FR-PHM-05** (SRS) | Batch-Tracked Stock Receiving | Pharmacy Svc | Captures supplier delivery details: `drugId`, `batchNumber`, `expiryDate` (must be future date), `quantityReceived`, `unitCost`, `supplierName`, and `receivedBy`. |
| **FR-PHM-06** (SRS) | Controlled Stock Adjustments | Pharmacy Svc | Allows authorized staff to adjust batch quantities for physical count variance, breakage, or expiry disposal with mandatory reason code and notes. |
| **FR-PHM-07** (SRS) | Low-Stock & Expiry Alert Engine | Pharmacy Svc | Evaluates $\text{stock} \le \text{reorderThreshold}$ on every decrement and runs daily expiry scans (default 60-day lookahead), emitting `inventory.alert.triggered` events to Notification Service. |
| **FR-PHM-08** (SRS) | Dispensing Event to Billing | Pharmacy Svc | Publishes `medication.dispensed.v1` upon dispensing confirmation containing dispensed items, batch numbers, quantities, and unit prices so Billing Service automatically appends charges to the patient's invoice. |

---

## 4. Primary Use Case: `UC-PHM-01` — Dispense Electronic Prescription

| Attribute | Specification Detail |
| :--- | :--- |
| **Use Case ID & Name** | `UC-PHM-01`: Dispense Electronic Prescription |
| **Primary Actor** | Pharmacist |
| **Secondary Actors** | Doctor, Clinical Service, Pharmacy Service, Billing Service, Notification Service |
| **Description** | A pharmacist receives an electronic prescription from the Clinical module, verifies FEFO batch availability, dispenses medications in full or partially, decrements inventory atomically, and triggers billing charges. |
| **Preconditions** | Prescription exists in Pharmacy Service with status `PENDING` or `PARTIALLY_DISPENSED`. Pharmacist is authenticated with a valid JWT. |
| **Trigger** | Pharmacist selects an incoming prescription from the dispensary queue. |
| **Main Success Flow** | 1. Pharmacist opens the dispensary queue and selects a patient's prescription.<br>2. System displays prescribed medicines alongside non-expired batches sorted by earliest expiry date (FEFO).<br>3. Pharmacist verifies physical stock and confirms quantities to dispense per medication item.<br>4. System validates that requested quantity $\le$ available non-expired batch quantity and `expiryDate > today`.<br>5. Pharmacist clicks **Confirm Dispense**.<br>6. System executes an atomic transaction: decrements batch `quantityOnHand`, creates immutable `StockMovement` and `DispenseRecord` entries, and updates prescription status to `DISPENSED` (or `PARTIALLY_DISPENSED`).<br>7. System publishes `medication.dispensed.v1` to Billing Service to append medication charges to the patient's invoice.<br>8. If post-dispense stock $\le \text{reorderLevel}$, system emits `inventory.alert.triggered`. |
| **Alternative Flows** | **Alt-A (Partial Dispensing):** Available stock is less than prescribed quantity (or patient requests partial fill); Pharmacist dispenses available units, system marks prescription `PARTIALLY_DISPENSED` with remaining balance.<br>**Alt-B (Out-of-Stock Item):** Stock is zero; Pharmacist marks item *Out of Stock — External Purchase* and prints an external prescription slip. |
| **Exception Flows** | **Exc-1 (Concurrent Dispense Race Condition):** Optimistic/row-level lock prevents two pharmacists from overselling the last units; second request receives `409` / `422` insufficient stock error.<br>**Exc-2 (Offline Mode / LAN Interruption):** Dispensing transaction is recorded locally in encrypted SQLite storage and reconciled upon reconnection (Module 10). |
| **Postconditions** | Batch stock is decremented accurately. Dispensing audit record is immutable. Billing Service invoice reflects dispensed items. Low-stock alert triggered if threshold breached. |

---

## 5. Pharmacy & Inventory Business Rules

| Rule ID | Rule Name | Rule Definition | Status |
| :--- | :--- | :--- | :--- |
| **BR-PHM-01 / SRS-BRL-05** | Non-Negative Stock | Available quantity on hand for any medicine batch SHALL NEVER drop below zero under any concurrent or offline operation. | Confirmed |
| **BR-PHM-02 / SRS-BRL-06** | Expired Stock Prohibition | Any batch with `expiryDate <= current date` SHALL be strictly blocked from dispensing. | Confirmed |
| **BR-PHM-03** | FEFO Dispensing Order | Batches must be presented and prioritized in First-Expired, First-Out (FEFO) order during dispensing. | Confirmed |
| **BR-PHM-04** | Immutable Stock Ledger | Every stock addition, dispensing decrement, and manual adjustment must write an append-only ledger entry with `userId` and timestamp. | Confirmed |
| **BR-PHM-05** | Formulary Substitution Policy | Rules governing whether a Pharmacist may substitute an equivalent generic brand without Doctor re-approval. | Open Decision (`OD-09`) |
| **BR-PHM-06** | Reorder & Expiry Thresholds | Default near-expiry warning window is 60 days; per-drug reorder levels are configured by Admin in the drug catalogue. | Confirmed |

---

## 6. Logical Data Dictionary (Pharmacy Service Owned Entities)

The Pharmacy Service exclusively owns the `DrugCatalogue`, `StockBatch`, `DispenseRecord`, and `StockMovement` entities, as well as its local read-model projection of incoming prescriptions.

| Field Name | Entity | Type | Mand. | Sens. | Validation & Business Constraints |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `drugId` | `DrugCatalogue` | UUID | Yes | No | System-generated UUID v4; primary key. |
| `genericName` / `brandName` | `DrugCatalogue` | String | Yes | No | WHO INN generic name and commercial brand name (max 200 chars). |
| `dosageForm` / `strength` | `DrugCatalogue` | String | Yes | No | e.g., `Tablet 500mg`, `Syrup 100ml`, `Injection`. |
| `unitPriceXaf` | `DrugCatalogue` | Decimal | Yes | No | Selling price per dispensing unit in XAF (FCFA); $\ge 0$. |
| `reorderLevel` | `DrugCatalogue` | Integer | Yes | No | Minimum total non-expired stock threshold triggering low-stock alert. |
| `batchId` | `StockBatch` | UUID | Yes | No | System-generated UUID v4; primary key. |
| `batchNumber` | `StockBatch` | String | Yes | No | Manufacturer/supplier lot number (max 100 chars). |
| `expiryDate` | `StockBatch` | Date | Yes | No | ISO 8601 Date (`YYYY-MM-DD`); must be $>$ receipt date. |
| `quantityOnHand` | `StockBatch` | Integer | Yes | No | Current remaining units in batch; strictly $\ge 0$. |
| `dispenseId` | `DispenseRecord` | UUID | Yes | No | System-generated UUID v4; immutable dispensing transaction ID. |
| `prescriptionId` | `DispenseRecord` | UUID | Yes | No | Logical FK $\rightarrow$ Clinical Service `Prescription` entity. |
| `dispensedItems` | `DispenseRecord` | JSON[] | Yes | Yes | Array of `{ drugId, batchId, batchNumber, qtyDispensed, unitPriceXaf }`. |
| `dispensedBy` / `dispensedAt` | `DispenseRecord` | UUID/DT | Yes | No | Dispensing Pharmacist `userId` and ISO 8601 UTC timestamp. |
| `movementType` / `delta` | `StockMovement` | Enum/Int | Yes | No | `RECEIPT` (`+`), `DISPENSE` (`-`), `ADJUSTMENT` (`+/-`), `WRITE_OFF` (`-`). |

---

## 7. REST API & Domain Event Contracts

### 7.1 REST API Endpoints (`/api/v1`)

| Method | Endpoint Path `[PROPOSED]` | Caller / Consumer | Purpose & Behavior |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pharmacy/prescriptions?status=PENDING` | Pharmacist | Retrieve pending and partially dispensed prescription queue. |
| `POST` | `/api/v1/pharmacy/prescriptions/{id}/dispense` | Pharmacist | Execute FEFO dispensing, decrement batch stock, emit `medication.dispensed.v1`. |
| `GET` | `/api/v1/pharmacy/inventory` | Pharmacist, Admin | List drugs, active batches, expiry dates, and stock alerts. |
| `POST` | `/api/v1/pharmacy/inventory/receipts` | Pharmacist, Admin | Record incoming supplier delivery and create new `StockBatch`. |
| `POST` | `/api/v1/pharmacy/inventory/adjustments` | Pharmacist, Admin | Record stock write-off or physical count adjustment with reason. |

### 7.2 Asynchronous Domain Events Consumed & Published

| Event Type & Direction | Counterparty Service(s) | Payload & Behavioral Contract |
| :--- | :--- | :--- |
| **`prescription.created.v1`** *(Consumed)* | Clinical Service $\rightarrow$ Pharmacy Service | Consumed idempotently to populate the dispensary queue within 30 seconds of Doctor order save. |
| **`medication.dispensed.v1`** *(Published)* | Pharmacy Service $\rightarrow$ Billing Service, Reporting Service | Published upon dispensing confirmation. Carries `dispenseId`, `prescriptionId`, `patientId`, and `dispensedItems[]` with unit prices so Billing appends pharmacy line items to the patient's invoice. |
| **`inventory.alert.triggered.v1`** *(Published)* | Pharmacy Service $\rightarrow$ Notification Service | Published when $\text{stock} \le \text{reorderLevel}$ or batch expiry $\le 60\text{ days}$, generating an actionable alert for Pharmacy/Admin. |

---

## 8. User Interface, Error Handling & Verification

### 8.1 User Interface Requirements
* **Dispensary Queue Screen:** Displays pending and partially dispensed prescriptions ordered by arrival time, showing patient ID, patient name, prescriber, and status badges (`PENDING`, `PARTIALLY_DISPENSED`).
* **Dispensing Execution Screen:** Displays each prescribed medication with auto-selected FEFO batch number, batch expiry date, available units, editable dispense quantity, and real-time line total in XAF.
* **Inventory & Batch Management Dashboard:** Displays sortable medicine stock table with red/amber badges for Low Stock ($\le \text{reorderLevel}$), Near Expiry ($\le 60\text{ days}$), and Expired batches, plus quick modals for Stock Receipt and Stock Adjustment.

### 8.2 Validation & Error Handling Matrix

| Error / Exception Scenario | HTTP / Error Code | System Response & Recovery |
| :--- | :--- | :--- |
| Dispense quantity exceeds available batch stock | `422 ERR_BUSINESS_RULE` | Block transaction; display exact available quantity and offer partial dispense. |
| Selected batch is expired (`expiryDate <= today`) | `422 ERR_BUSINESS_RULE` | Block dispense; highlight batch as `EXPIRED` and auto-select next valid FEFO batch. |
| Concurrent dispense depletes batch before commit | `409 ERR_CONFLICT` | Rollback transaction safely; refresh batch quantities and notify Pharmacist. |
| Stock receipt entered with past expiry date | `422 ERR_VALIDATION` | Reject entry; require future expiration date. |
| Stock adjustment submitted without reason | `422 ERR_VALIDATION` | Block adjustment; require selection of reason code and explanatory note. |

### 8.3 Dependencies & Open Decisions
* **Upstream & Downstream Dependencies:** Clinical Service (originates `prescription.created`), Billing Service (consumes `medication.dispensed` to generate pharmacy charges), Notification Service (delivers low-stock and near-expiry alerts), Sync Service (offline SQLite stock queue reconciliation).
* **`OD-09` (Medium) — Generic Brand Substitution Policy:** Confirm whether Pharmacists are permitted to substitute an equivalent generic brand in stock when the prescribed brand is out of stock, or whether Doctor authorization is mandatory.
* **Initial Formulary Import `[Admin/Pharmacy]`:** Confirm initial master drug list, XAF unit selling prices, and per-item reorder levels prior to Sprint 5 deployment.

### 8.4 Verification & Acceptance Test Coverage

| Test Case ID | Target Requirement(s) | Verification Method & Expected Outcome |
| :--- | :--- | :--- |
| **`TC-PHM-001`** | `FR-PHM-01`, `FR-PHM-02` | **Integration Test (T):** Doctor creates prescription in EMR; verify appearance in Pharmacy queue within 30s with all medicine details. |
| **`TC-PHM-002`** | `FR-PHM-03`, `FR-PHM-04`, `FR-PHM-07` | **Test (T):** Dispense from multi-batch drug; verify earliest expiry batch (FEFO) is selected, stock decrements atomically, and ledger entry is created. |
| **`TC-PHM-003`** | `FR-PHM-05`, `FR-PHM-06` | **Negative Test (T):** Attempt to dispense $>$ available stock or from an expired batch; verify system blocks transaction with `422` error. |
| **`TC-PHM-004`** | `FR-PHM-11`, `FR-PHM-12` | **Test (T):** Dispense down to $\le \text{reorderLevel}$ and seed batch expiring in 30 days; verify low-stock and near-expiry alerts trigger. |
| **`TC-PHM-005`** | `FR-PHM-08` (SRS) | **Integration Test (T):** Complete dispensing; verify Billing Service automatically appends medication line items to patient's open invoice. |