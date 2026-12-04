# Module 10: Offline Synchronization & Resilience

**System:** ClinicCare — Patient Management System

**Client:** Santé Plus Polyclinic, Bamenda, Cameroon

**Responsible Microservices:** Sync & Conflict Resolution Service (`sync-service`) & Client Local Offline Storage Engine (SQLite / SQLCipher)

**Target Delivery:** Sprint 2 (Core Local Cache) & Sprint 8 (Full Bi-Directional Delta Sync & Conflict Resolution)

**Baseline Sources:** ClinicCare FRS v1.0 (§5.10) & ClinicCare SRS v1.0 (§4.10, §5.2, §6.2, §7.1, §8.6, §10.1–10.4, §12.1–12.3, §14, §15, §16, §17)

## 1. Module Overview & Objectives

### 1.1 Module Overview

The Offline Synchronization & Resilience module guarantees uninterrupted clinical and operational continuity at Santé Plus Polyclinic during power outages, UPS/generator switchovers, local Wi-Fi dead zones, or temporary clinic LAN server disruptions in Bamenda, Cameroon. Built on an offline-first local storage architecture, Android tablets ($\ge 10\text{"}$) and desktop browsers persist operational data locally in an encrypted SQLite / SQLCipher database (or encrypted IndexedDB fallback on desktop), queue all offline write mutations in an ordered, idempotent Outbox (`SyncOutbox`), and synchronize bi-directionally with the on-premise LAN server within $\le 5$ minutes of connectivity restoration—while protecting clinical and inventory invariants through deterministic conflict resolution.

### 1.2 Objectives

* **Zero-Downtime Clinical Continuity (Offline-First):** Enable reception, triage, consultations, lab result entry, pharmacy dispensing, and billing operations to continue seamlessly for up to $8+$ hours when the LAN server is unreachable.

* **Encrypted Local Data Cache & Outbox:** Protect all locally cached Protected Health Information (PHI) and queued transactions at rest using AES-256 / SQLCipher encryption tied to authenticated user sessions.

* **Provisional Local ID Generation & Deterministic Reconciliation:** Issue collision-free UUID v4 identifiers (and provisional `TMP-*` clinic IDs) offline, reconciling them seamlessly with canonical server identifiers upon sync without breaking relational foreign keys.

* **Idempotent Delta Synchronization & Backoff:** Synchronize queued outbox mutations and pull server deltas within $\le 5$ minutes of reconnection using idempotency keys (`clientMutationId`) and exponential backoff without saturating clinic Wi-Fi bandwidth.

* **Clinical & Inventory Conflict Safety:** Automatically resolve safe non-overlapping updates while flagging high-risk conflicts (e.g., concurrent SOAP note edits or stock depletion below zero) for explicit human/clinical review (`CONFLICT_PENDING`) rather than silently overwriting patient records.

## 2. Actors, Consumers & Preconditions

### 2.1 Actors & Service Consumers

* **Primary End-User Actors:** **All Clinical & Operational Staff (`Receptionist`, `Nurse`, `Doctor`, `Laboratory`, `Pharmacist`, `Cashier`)** — Perform normal clinical and administrative workflows transparently during online and offline states, monitor persistent sync status indicators (`SYNCED`, `SYNCING`, `OFFLINE`, `CONFLICT_PENDING`), and resolve flagged conflicts when authorized.

* **Administrative Actor:** **System Administrator (`Admin`)** — Monitors active offline client nodes, inspects sync lag and conflict queues across clinic tablets, and resolves escalated structural/inventory sync conflicts.

* **Platform & Microservice Consumers:**

  * **Client Offline Engine (Tablet / Desktop):** Local SQLCipher database, local reference caches (WHO ICD-10 database, Drug Formulary, Lab Test Catalogue, Service Tariffs, Active Patient Index), and background `SyncWorker`.

  * **Sync & Conflict Resolution Service (`sync-service`):** Central LAN server orchestrator accepting batched client outbox payloads (`/api/v1/sync/push`), distributing incremental delta streams (`/api/v1/sync/pull`), enforcing idempotency, and routing domain mutations to target microservices.

  * **All Domain Microservices (`patient`, `appointment`, `clinical`, `laboratory`, `pharmacy`, `billing`, `audit`):** Execute validated domain commands forwarded by `sync-service` and publish delta events.

### 2.2 Preconditions

| Operation | Required Precondition | Authorized Role(s) | 
| ----- | ----- | ----- | 
| **Operate in Offline Mode** | User has authenticated at least once while online on the device (cached encrypted credentials/session valid for current shift). | All Authenticated Staff Roles | 
| **Queue Offline Write Mutation** | Local SQLCipher database initialized; mutation passes local schema and business rule validation. | All Authenticated Staff Roles | 
| **Execute Automated Background Sync** | Device detects reachable ClinicCare LAN server health endpoint (`/api/v1/health`) and holds valid sync token. | System (`Client SyncWorker` & `Sync Service`) | 
| **Trigger Manual Force-Sync** | User is authenticated on the client device and LAN connectivity is restored. | All Authenticated Staff Roles | 
| **Resolve `CONFLICT_PENDING` Record** | Conflict record exists in `SyncConflict` queue; user holds clinical/departmental authority for the conflicting entity. | `Doctor` (SOAP/clinical), `Pharmacist` (stock), `Admin` (all) | 

## 3. Functional Requirements (Consolidated FRS & SRS)

> **Preservation & Traceability Note:** Both original FRS identifiers (`FR-SYN-01` through `FR-SYN-10`) and formalized SRS identifiers (`FR-SYN-01` through `FR-SYN-08`, `SRS-OFF-01` through `SRS-OFF-06`) are preserved below to maintain 100% requirements traceability across both specification baselines.

### 3.1 FRS Baseline Requirements (`FR-SYN-01` to `FR-SYN-10`)

| Req. ID | Requirement Description | Actor | Priority | Acceptance Criteria | 
| ----- | ----- | ----- | ----- | ----- | 
| **FR-SYN-01** (FRS) | Automatically detect LAN server connectivity loss and switch client devices seamlessly into Offline Mode without interrupting active user workflows or losing unsaved form inputs. | System | Must Have | Transition occurs within $\le 3$ seconds of network drop; zero data loss on active screens. | 
| **FR-SYN-02** (FRS) | Display a persistent, color-coded synchronization status badge (`SYNCED`, `SYNCING`, `OFFLINE`, `CONFLICT_PENDING`) along with pending outbox item count across all application screens. | All Staff | Must Have | Badge accurately reflects connection state and queued mutation count in real time. | 
| **FR-SYN-03** (FRS) | Cache essential reference data locally on client devices: active patient demographics, bundled WHO ICD-10 codes, drug formulary & batch levels, lab test catalogue, and billing service tariffs. | System | Must Have | Offline search and selection for patients, ICD-10, drugs, tests, and tariffs work with zero LAN access. | 
| **FR-SYN-04** (FRS) | Persist all offline create/update actions (patient registrations, queue check-ins, vitals, SOAP notes, prescriptions, lab orders/results, dispensing, payments) in an encrypted local outbox queue. | System, All Staff | Must Have | All offline transactions survive app restart, screen lock, or tablet power cycle. | 
| **FR-SYN-05** (FRS) | Generate globally unique UUID v4 identifiers (and provisional `TMP-*` patient clinic IDs) offline so relational links (e.g., Encounter $\rightarrow$ Prescription $\rightarrow$ Dispense) remain intact before server sync. | System | Must Have | Child records created offline link cleanly to parent records before and after server reconciliation. | 
| **FR-SYN-06** (FRS) | Automatically initiate background delta synchronization within 30 seconds of LAN reconnection and complete full queue flush within $\le 5$ minutes under normal clinic loads. | System | Must Have | Outbox drains automatically in FIFO causal order without manual user intervention. | 
| **FR-SYN-07** (FRS) | Guarantee strict idempotency during synchronization so network retries or duplicate batch transmissions never create duplicate patients, prescriptions, stock decrements, or invoices. | System | Must Have | Re-sending the same `clientMutationId` returns original server acknowledgment without duplicate side effects. | 
| **FR-SYN-08** (FRS) | Detect data version conflicts upon sync and prevent silent overwrites of clinical SOAP notes or negative pharmacy stock; flag conflicting records as `CONFLICT_PENDING`. | System | Must Have | Concurrent edits on the same record version trigger explicit conflict flag rather than blind overwrite. | 
| **FR-SYN-09** (FRS) | Provide a Conflict Resolution UI allowing authorized staff (`Doctor`, `Pharmacist`, `Admin`) to compare local vs. server versions side-by-side and merge or accept the authoritative record. | Doctor, Pharmacist, Admin | Must Have | Resolved conflict updates canonical record, clears `CONFLICT_PENDING` badge, and logs resolution in audit trail. | 
| **FR-SYN-10** (FRS) | Encrypt all locally cached clinical and financial records at rest using AES-256 (SQLCipher) and purge cached PHI automatically upon user deactivation or remote device wipe. | System, Admin | Must Have | Unencrypted SQLite inspection cannot read PHI; deactivated user cache is wiped on next check. | 

### 3.2 SRS Formalized & Expanded Specifications (`FR-SYN-01` to `FR-SYN-08`)

| SRS ID | Capability | Owning Service | Detailed SRS Specification & Constraints | 
| ----- | ----- | ----- | ----- | 
| **FR-SYN-01** (SRS) | Seamless Offline Mode Failover | Client Offline Engine | Monitors LAN heartbeat (`/api/v1/health` every 10s). Transitions to `OFFLINE` state on timeout/failure without disrupting open forms, preserving active session up to 8 hours. | 
| **FR-SYN-02** (SRS) | Encrypted Local Storage & Reference Cache | Client Offline Engine | Uses SQLCipher (AES-256) on Android tablets and WebCrypto-encrypted IndexedDB on desktop browsers to store offline mutations and reference catalogues (ICD-10, drugs, tariffs, lab tests, recent patients). | 
| **FR-SYN-03** (SRS) | Causal FIFO Outbox & Provisional ID Mapping | Client / Sync Svc | Orders queued mutations by dependency graph (`Patient` $\rightarrow$ `Encounter` $\rightarrow$ `Prescription` $\rightarrow$ `Dispense` $\rightarrow$ `Invoice`), translating provisional `TMP-*` IDs to canonical server IDs (`SPC-YYYY-NNNNN`). | 
| **FR-SYN-04** (SRS) | Idempotent Batch Push & Delta Pull Protocol | Sync Svc | Exposes `/api/v1/sync/push` (accepting batches of up to 100 mutations with unique `clientMutationId` UUIDs) and `/api/v1/sync/pull?since={cursor}` (returning incremental server changes since last sync watermark). | 
| **FR-SYN-05** (SRS) | Deterministic Conflict Detection Engine | Sync Svc | Compares `baseVersion` (ETag/Lamport vector) of each incoming mutation against current server entity version. Auto-merges append-only events (new vitals, new lab orders, payments) while flagging mutable collisions (`SOAP` notes, demographics, stock underflow). | 
| **FR-SYN-06** (SRS) | Clinical & Inventory Conflict Resolution Workbench | Sync Svc / Client UI | Surfaces side-by-side diff viewer for `CONFLICT_PENDING` items: requires `Doctor` review for clinical SOAP collisions and `Pharmacist`/`Admin` review if offline dispensing causes physical stock discrepancy. | 
| **FR-SYN-07** (SRS) | Adaptive Bandwidth & Retry Backoff | Client Offline Engine | Compresses sync payloads (`gzip`) and applies jittered exponential backoff ($5\text{s} \rightarrow 15\text{s} \rightarrow 30\text{s} \rightarrow 60\text{s}$) so multiple reconnecting tablets do not overwhelm the local LAN server. | 
| **FR-SYN-08** (SRS) | Sync Telemetry & Admin Node Monitor | Sync Svc / Audit Svc | Records per-device sync watermarks, failed mutation diagnostics, and conflict resolution audit trails visible on the `Admin` System Health dashboard (`FR-ADM-11`). | 

## 4. Primary Use Case: `UC-SYN-01` — Offline Consultation Capture & Post-Outage Synchronization

| Attribute | Specification Detail | 
| ----- | ----- | 
| **Use Case ID & Name** | `UC-SYN-01`: Offline Consultation Capture & Post-Outage Synchronization | 
| **Primary Actor** | Doctor (and Client Offline Sync Engine) | 
| **Secondary Actors** | Pharmacist, Cashier, Sync Service, Clinical Service, Pharmacy Service, Billing Service | 
| **Description** | During a local Wi-Fi or LAN server outage, a doctor conducts a consultation offline using cached patient history and bundled ICD-10 codes, issues a prescription, and finalizes the encounter; upon LAN restoration, the tablet automatically synchronizes all queued mutations to the server within $\le 5$ minutes. | 
| **Preconditions** | Doctor authenticated on the Android tablet prior to outage; local SQLCipher cache contains active patient list and ICD-10 catalogue. | 
| **Trigger** | Clinic LAN server becomes unreachable (`OFFLINE` badge displayed) while clinical operations continue. | 
| **Main Success Flow** | 1\. Client detects heartbeat timeout and switches status badge to `OFFLINE`. <br>2\. Doctor opens queued patient record from local encrypted cache, records vital signs, SOAP notes, and offline ICD-10 diagnosis, issues prescription, and clicks **Finalize Consultation**. <br>3\. Client validates rules locally, stores records in SQLCipher DB, and appends causal mutations (`encounter.created`, `encounter.soapUpdated`, `prescription.created`, `encounter.finalized`) to `SyncOutbox` with unique `clientMutationId` UUIDs (badge updates to `OFFLINE (4 pending)`). <br>4\. Clinic power/Wi-Fi is restored; client heartbeat detects LAN server availability within 10–30 seconds and transitions badge to `SYNCING`. <br>5\. Client `SyncWorker` pushes compressed batch to `POST /api/v1/sync/push` in causal order. <br>6\. `Sync Service` validates `clientMutationId` idempotency, checks `baseVersion` (no conflict), commits records to Clinical, Pharmacy, and Billing services, and returns server acknowledgments. <br>7\. Client pulls incremental server updates via `GET /api/v1/sync/pull`, marks outbox items `SYNCED`, and transitions badge to `SYNCED` within $\le 5$ minutes. | 
| **Alternative Flows** | **Alt-A (Provisional Patient Sync):** If patient was registered offline with `TMP-2026-0042`, `Sync Service` assigns canonical `SPC-2026-01894` and returns mapping table so all linked encounters/invoices update automatically. <br>**Alt-B (Concurrent SOAP Edit Detected):** Another clinician modified the same open encounter on a different terminal while offline; `Sync Service` flags record as `CONFLICT_PENDING` and notifies the Doctor to perform a side-by-side merge. | 
| **Exception Flows** | **Exc-1 (Offline Dispense Exceeds Server Stock):** Tablet dispensed 20 tablets offline while another terminal dispensed the remaining stock; `Sync Service` flags `INVENTORY_UNDERFLOW_CONFLICT` for `Pharmacist`/`Admin` physical shelf reconciliation without losing the patient dispensing record. <br>**Exc-2 (Transient Retry Timeout):** Network drops mid-sync; `SyncWorker` retries with exponential backoff, and `Sync Service` deduplicates previously committed mutations via `clientMutationId`. | 
| **Postconditions** | All offline clinical, pharmacy, and billing records are persisted on the central LAN server with full audit attribution. Local outbox queue is empty (`SYNCED`). | 

## 5. Synchronization & Resilience Business Rules

| Rule ID | Rule Name | Rule Definition | Status | 
| ----- | ----- | ----- | ----- | 
| **BR-SYN-01 / SRS-OFF-01** | Offline Continuity Window | Client devices SHALL support full offline clinical and billing operation for at least $8$ continuous hours following initial shift authentication. | Confirmed | 
| **BR-SYN-02 / SRS-OFF-02** | Strict Idempotency Guarantee | Every offline write mutation SHALL carry a client-generated UUID v4 `clientMutationId`; server endpoints MUST treat duplicate submissions as idempotent no-ops returning the original result. | Confirmed | 
| **BR-SYN-03 / SRS-OFF-03** | Causal Dependency Ordering | Outbox synchronization SHALL process parent entities (`Patient`, `Encounter`) strictly before dependent child entities (`Prescription`, `LabRequest`, `DispenseRecord`, `Invoice`, `Payment`). | Confirmed | 
| **BR-SYN-04 / SRS-OFF-04** | Zero Silent Clinical Overwrite | Mutable clinical documents (`SOAP` notes, diagnoses) with diverging `baseVersion` values SHALL NEVER be overwritten via last-write-wins; they MUST enter `CONFLICT_PENDING` for clinician resolution. | Confirmed | 
| **BR-SYN-05 / SRS-OFF-05** | Append-Only Safe Auto-Merge | Non-conflicting append-only events (new vital sign readings, additional lab requests, separate payment receipts) SHALL auto-merge cleanly onto their parent entity upon sync. | Confirmed | 
| **BR-SYN-06 / SRS-OFF-06** | Local PHI Encryption & Wipe | Locally cached PHI MUST be encrypted with AES-256 (SQLCipher) and automatically purged upon user account deactivation or logout after full sync completion. | Confirmed | 
| **BR-SYN-07** | Post-Outage Convergence SLA | Under standard clinic load ($\le 500$ queued mutations across $\le 15$ terminals), full bi-directional sync SHALL complete within $\le 5$ minutes of LAN restoration. | Confirmed | 

## 6. Logical Data Dictionary (Sync & Offline Storage Entities)

The `Sync Service` and Client Offline Engine manage the `SyncOutbox`, `SyncCheckpoint`, `IdMapping`, and `SyncConflict` entities to coordinate deterministic offline-to-online convergence.

| Field Name | Entity | Type | Mand. | Sens. | Validation & Business Constraints | 
| ----- | ----- | ----- | ----- | ----- | ----- | 
| `clientMutationId` | `SyncOutbox` | UUID | Yes | No | Client-generated UUID v4 idempotency key; unique primary key. | 
| `deviceId` | `SyncOutbox` | String | Yes | No | Unique terminal/tablet installation identifier (max 64 chars). | 
| `entityType` | `SyncOutbox` | Enum | Yes | No | `PATIENT`, `QUEUE_ENTRY`, `ENCOUNTER`, `VITALS`, `PRESCRIPTION`, `LAB_REQUEST`, `LAB_RESULT`, `DISPENSE`, `INVOICE`, `PAYMENT`. | 
| `entityId` | `SyncOutbox` | UUID | Yes | No | Target record UUID v4 (provisional or canonical). | 
| `operation` | `SyncOutbox` | Enum | Yes | No | `CREATE`, `UPDATE`, `STATE_TRANSITION`. | 
| `baseVersion` | `SyncOutbox` | Integer | Yes | No | Entity version number read by client prior to offline edit (`0` for `CREATE`). | 
| `payloadEncrypted` | `SyncOutbox` | Text/JSON | Yes | Yes | Serialized domain mutation payload (encrypted at rest in SQLCipher). | 
| `createdAtClient` | `SyncOutbox` | DateTime | Yes | No | Client device ISO 8601 UTC timestamp when action occurred offline. | 
| `syncStatus` | `SyncOutbox` | Enum | Yes | No | `PENDING`, `IN_FLIGHT`, `SYNCED`, `CONFLICT_PENDING`, `FAILED_VALIDATION`. | 
| `provisionalId / canonicalId` | `IdMapping` | String | Yes | No | Maps offline `TMP-YYYY-NNNN` clinic IDs to server-assigned `SPC-YYYY-NNNNN`. | 
| `conflictId` | `SyncConflict` | UUID | Yes | No | System-generated UUID v4 for unresolved version/business-rule collisions. | 
| `localSnapshot / serverSnapshot` | `SyncConflict` | JSON | Yes | Yes | Side-by-side field comparison payloads for clinical/admin conflict UI. | 
| `resolvedBy / resolvedAt` | `SyncConflict` | UUID/DT | No | No | Authorizing resolver `userId` and ISO 8601 UTC resolution timestamp. | 

## 7. REST API & Domain Event Contracts

| Method | Endpoint Path `[PROPOSED]` | Caller / Consumer | Purpose & Behavior | 
| ----- | ----- | ----- | ----- | 
| `GET` | `/api/v1/health` | Client Offline Engine | Lightweight heartbeat check ($< 50\text{ms}$) used to detect LAN reachability. | 
| `POST` | `/api/v1/sync/push` | Client `SyncWorker` | Submit ordered batch of offline outbox mutations; returns per-mutation status (`SYNCED`, `DUPLICATE_IGNORED`, `CONFLICT_PENDING`) and ID mappings. | 
| `GET` | `/api/v1/sync/pull?since={cursor}&deviceId={id}` | Client `SyncWorker` | Fetch incremental server delta changes (patients, queue, lab results, stock levels, tariffs) since last sync cursor. | 
| `GET` | `/api/v1/sync/conflicts` | `Doctor`, `Pharmacist`, `Admin` | Retrieve pending synchronization conflicts scoped to the user's clinical/operational role. | 
| `POST` | `/api/v1/sync/conflicts/{conflictId}/resolve` | `Doctor`, `Pharmacist`, `Admin` | Commit merged or authoritative resolution payload, clear `CONFLICT_PENDING`, and record audit event. | 
| `GET` | `/api/v1/sync/nodes` | `Admin` | View connected clinic terminals, last sync timestamps, pending queue counts, and sync health telemetry. | 

### Asynchronous Domain Events Published

| Event Type & Direction | Counterparty Service(s) | Payload & Behavioral Contract | 
| ----- | ----- | ----- | 
| `sync.conflict.detected.v1` (Published) | Sync Service $\rightarrow$ Notification Service, Audit Service | Published whenever an incoming offline mutation triggers `CONFLICT_PENDING`, alerting the responsible `Doctor`, `Pharmacist`, or `Admin` in real time. | 
| `sync.conflict.resolved.v1` (Published) | Sync Service $\rightarrow$ Audit Service | Published upon human conflict resolution, preserving both pre-resolution snapshots and the final merged state in the immutable audit log. | 

## 8. User Interface, Error Handling & Verification

### 8.1 User Interface Requirements

* **Global Sync Status Pill:** Persistent header indicator on all desktop and Android tablet screens displaying real-time state with distinct color and icon signifiers:
  * **Green (`SYNCED`):** Connected to LAN server; all local changes committed.
  * **Blue Animated (`SYNCING — N items`):** Actively pushing outbox mutations and pulling deltas.
  * **Amber (`OFFLINE — N queued`):** Operating on local SQLCipher cache; mutations safely queued.
  * **Red (`CONFLICT_PENDING — N`):** Action required; clicking opens the Conflict Resolution Drawer.

* **Manual "Sync Now" & Outbox Inspector:** Allows staff to inspect queued offline items (patient name, action type, timestamp) and trigger immediate synchronization once LAN connectivity returns.

* **Side-by-Side Conflict Resolution Modal:** Highlights differing fields between the offline terminal version and server version in contrasting colors, allowing a `Doctor` or `Pharmacist` to merge clinical notes or accept the authoritative record with a single tap.

### 8.2 Validation & Error Handling Matrix

| Error / Exception Scenario | HTTP / Error Code | System Response & Recovery | 
| ----- | ----- | ----- | 
| LAN server unreachable during clinical workflow | `Client Offline Mode` | Switch seamlessly to SQLCipher DB; queue mutation in `SyncOutbox` without error modal interruption. | 
| Duplicate `clientMutationId` sent during retry | `200 OK (Idempotent)` | Return original server acknowledgment and ID mapping; do not re-execute business logic. | 
| Concurrent modification of same `SOAP` note version | `200 Batch / CONFLICT_PENDING` | Store server conflict record without overwriting server `SOAP` note; alert authoring `Doctor` to merge. | 
| Offline dispense causes negative server batch stock | `200 Batch / CONFLICT_PENDING` | Flag `INVENTORY_UNDERFLOW_CONFLICT` for `Pharmacist`/`Admin` reconciliation; preserve patient dispense audit. | 
| Local SQLCipher database reaches 80% storage quota | `Client Warning Banner` | Alert user to connect to LAN to flush synced cache and prune historical read-models older than 30 days. | 

### 8.3 Dependencies & Open Decisions

* **Upstream & Downstream Dependencies:** `Identity Service` (cached offline JWT/shift credentials), `Patient Service` (provisional `TMP-*` to canonical `SPC-*` ID reconciliation), `Clinical`, `Laboratory`, `Pharmacy`, and `Billing` services (idempotent mutation handlers), and `Notification Service` (conflict alerts).

* **Offline Shift Window Policy (`SRS-OFF-01`):** Confirmed 8-hour offline operational window per authenticated shift; if a device remains offline beyond 24 hours without LAN check-in, cached PHI requires fresh online Admin/user re-authentication.

* **Client Hardware Baseline:** Android tablets must provide $\ge 32\text{ GB}$ internal storage and $\ge 4\text{ GB}$ RAM to support smooth SQLCipher encryption and bundled WHO ICD-10 indexing.

### 8.4 Verification & Acceptance Test Coverage

| Test Case ID | Target Requirement(s) | Verification Method & Expected Outcome | 
| ----- | ----- | ----- | 
| **TC-SYN-001** | `FR-SYN-01`, `FR-SYN-02`, `FR-SYN-03` | **Offline Functional Test (T):** Disconnect tablet Wi-Fi; register new patient (`TMP-*`), record vitals, search offline ICD-10, save SOAP note, issue prescription, and record payment; verify zero errors and `OFFLINE` badge count increments accurately. | 
| **TC-SYN-002** | `FR-SYN-04`, `FR-SYN-05`, `FR-SYN-06` | **Reconnection & Convergence Test (T):** Reconnect tablet to clinic LAN; verify automatic sync completes within $\le 5$ minutes, provisional `TMP-*` ID maps cleanly to `SPC-*`, and Pharmacy/Billing reflect synced records. | 
| **TC-SYN-003** | `FR-SYN-07` | **Idempotency Stress Test (T):** Replay identical `/api/v1/sync/push` payload 5 times; verify exactly 1 encounter, 1 stock decrement, and 1 invoice exist on server. | 
| **TC-SYN-004** | `FR-SYN-08`, `FR-SYN-09` | **Conflict Resolution Test (T):** Edit the same open encounter's `SOAP` note on two offline terminals and reconnect both; verify second terminal is flagged `CONFLICT_PENDING` (no silent overwrite) and side-by-side Doctor merge succeeds. | 
| **TC-SYN-005** | `FR-SYN-10` | **Security Inspection Test (I + T):** Extract raw SQLite database file from test tablet; verify file header and tables are unreadable without SQLCipher decryption key. | 