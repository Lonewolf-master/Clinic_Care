# ClinicCare --- Offline Reconciliation Rules

**Document type:** Implementation README\
**Applies to:** Sync Service, Billing Service, Pharmacy Service,
Appointment & Queue Service\
**Project:** ClinicCare --- Santé Plus Polyclinic\
**Status:** Proposed implementation policy; approval required for
conditional workflows\
**Timezone:** `Africa/Douala`

## 1. Purpose

This document defines how ClinicCare should reconcile three types of
operations created while a device is disconnected:

1.  Payment recording.
2.  Medicine dispensing.
3.  Queue-number issuance.

Reconciliation means uploading offline operations, validating them
against authoritative server records, preventing duplicates, detecting
conflicts, and recording the outcome.

**Core safety principle:** Synchronisation must not silently create
duplicate payments, dispense more medicine than available stock, or
issue conflicting official queue numbers.

## 2. Source requirements and interpretation

The ClinicCare FRS and SRS establish the following baseline:

-   Offline queue-number issuance is required by FRS FR-SYN-02.
-   Mobile Money and Orange Money payments must not be processed offline
    under FRS FR-SYN-05.
-   Offline cash recording is conditional on Product Owner confirmation
    in the FRS.
-   Synchronisation should start within 60 seconds after connectivity is
    restored under FRS FR-SYN-06.
-   Offline transactions must be synchronised in creation-timestamp
    order, preserving causal ordering, under FRS FR-SYN-07.
-   Idempotency keys must prevent duplicate processing under FRS
    FR-SYN-08.
-   Conflicts must be detected and flagged for review; neither version
    may be silently overwritten, under FRS FR-SYN-09.
-   The SRS offline workflow list does not explicitly include Pharmacy
    dispensing. The FRS pharmacy use case does allow local dispensing
    and synchronisation. This is an unresolved scope conflict documented
    as OD-PHA-08.
-   The SRS requires stock integrity, including prevention of
    zero/negative stock dispensing and support for partial dispensing
    when stock is available.

This README distinguishes source requirements from recommended
implementation details. Any recommendation marked as proposed must be
approved by the relevant clinic decision owners before it is treated as
a binding business rule.

## 3. Reconciliation rules --- Offline payments

### 3.1 Approved baseline

Mobile Money and Orange Money payments require an active server
connection. ClinicCare must block attempts to process these payment
types while offline.

Offline cash recording is in scope per the recorded user clarification.
However, SRS-INT-32 still prohibits local storage of payment transactions,
and the reconciliation safeguards are unresolved. Until the source
conflict is resolved through the authorized requirements process and the
operational controls are approved, ClinicCare must not persist an offline
cash payment as a confirmed payment transaction.

### 3.2 Exact behaviour

| Situation | Required system behaviour |
| --- | --- |
| MTN Mobile Money attempted offline | Block the transaction and tell the cashier to reconnect. |
| Orange Money attempted offline | Block the transaction and tell the cashier to reconnect. |
| Cash payment entered in ClinicCare while offline, before SRS-INT-32 and reconciliation controls are resolved | Do not create a confirmed ClinicCare payment record or persist a local payment transaction. |
| Cash physically received while offline | Follow the clinic's separately approved manual receipt procedure, if one exists. Re-enter the payment in ClinicCare when online. |
| Same payment operation uploaded more than once | Process one logical payment only, using the same idempotency key. |
| Server cannot confirm the payment | Keep it pending or failed; do not mark the invoice as paid. |
| Payment amount differs from the outstanding invoice balance | Flag for cashier review; do not silently change the invoice or payment amount. |
| Payment has already been recorded on the server | Return the existing payment outcome; do not create a second payment. |

### 3.3 Example

A patient owes 15,000 FCFA. Connectivity is lost and the patient pays
cash.

-   ClinicCare must not present an unverified offline entry as a
    completed electronic payment.
-   If offline cash recording has not been approved, the cashier follows
    the clinic's manual receipt process.
-   When connectivity returns, the cashier records the payment in
    ClinicCare.
-   The invoice is marked paid only after the server accepts the payment
    record.

### 3.4 Approval required

The recorded scope decision includes offline cash recording. The
authorized requirements owners must resolve the conflict with SRS-INT-32;
the Product Owner and Finance/Cashier lead must approve local data
protection, receipt numbering, duplicate checks, reconciliation
permissions, and the procedure for discrepancies before local persistence
is enabled.

## 4. Reconciliation rules --- Medicine dispensing

### 4.1 Current scope decision

The FRS pharmacy use case allows local dispensing and synchronisation.
The SRS offline workflow list does not explicitly include Pharmacy
dispensing. Because offline dispensing changes stock balances, this
conflict must be resolved before enabling the feature.

**Recommended first-release policy: Do not allow offline medicine
dispensing.** Pharmacy dispensing should require an active connection
until the Product Owner, Pharmacy Lead and Architect formally approve an
offline dispensing model.

### 4.2 Rules if offline dispensing is later approved

| Situation | Proposed reconciliation rule |
| --- | --- |
| Prescription is not available in the device's approved offline cache | Do not dispense offline. |
| Prescription is available and valid in the local cache | Permit dispensing only if the approved offline policy allows it. |
| Local stock quantity is insufficient | Do not dispense more than the locally recorded available quantity. Partial dispensing may be allowed according to the prescription and approved pharmacy rules. |
| Two devices dispense the same stock while disconnected | Detect the combined stock conflict. Do not silently accept both operations. Flag for Pharmacy review. |
| Same dispense operation is uploaded twice | Apply it once using its idempotency key. |
| Dispense references an expired or invalid batch | Reject or flag for review. Do not silently substitute another batch. |
| Server stock differs from the offline stock | Preserve the original dispense event for audit, but do not force the server stock to a negative quantity. Require reconciliation. |
| Prescription was cancelled or changed on the server while the device was offline | Flag the dispense for Pharmacy review before final acceptance. |

### 4.3 Example --- competing offline dispenses

The server has 10 tablets in stock.

-   Pharmacy device A disconnects and records a dispense of 7 tablets.
-   Pharmacy device B also disconnects and records a dispense of 6
    tablets.
-   Both devices reconnect and upload their operations.
-   The combined requested quantity is 13 tablets, which exceeds the 10
    tablets recorded by the server.

ClinicCare must:

1.  Upload both operations with their unique identifiers, original
    timestamps and idempotency keys.
2.  Detect that the combined quantity exceeds the available stock.
3.  Mark the affected operations as requiring Pharmacy review.
4.  Display the medicine, batch, prescription, quantities and
    originating devices.
5.  Require an authorised Pharmacy user to resolve the discrepancy.
6.  Record the resolution, reason, user and timestamp in the audit
    trail.

The review must not erase the fact that medicine was physically handed
to a patient. Preserve the original dispense event and record the
reconciliation decision separately.

### 4.4 Approval required

Product Owner, Pharmacy Lead and Architect must approve:

-   Whether offline dispensing is supported at all.
-   Which prescriptions and reference data can be cached.
-   Whether stock can be reserved for a device before disconnection.
-   How batches and expiry are validated offline.
-   How concurrent dispensing conflicts are resolved.
-   Which Pharmacy roles can approve adjustments or reconciliation
    decisions.

## 5. Reconciliation rules --- Queue-number issuance

### 5.1 Source requirement

The FRS explicitly requires queue numbers to be generated locally while
offline and synchronised to the server after reconnection (FR-SYN-02).

The FRS also requires timestamp-ordered synchronisation, idempotency and
conflict detection. It does not fully specify the global numbering
strategy for multiple disconnected devices. The strategy below is
recommended.

### 5.2 Recommended identifier model

Use two identifiers:

-   **Provisional ticket ID:** generated locally and globally unique
    through a device identifier plus local sequence.
-   **Official queue number:** generated by the server after successful
    reconciliation.

Example provisional format:

`OFF-D02-20261207-004`

Where: - `OFF` identifies an offline-issued ticket. - `D02` identifies
the issuing device. - `20261207` is the clinic date. - `004` is that
device's local sequence.

Example official server number:

`Q-027`

The exact format is configurable and requires clinic approval.

### 5.3 Exact behaviour

| Situation | Proposed reconciliation rule |
| --- | --- |
| Patient checks in while offline | Issue a provisional local queue ticket. |
| Same device issues another ticket | Increment that device's local sequence. |
| Two devices issue tickets while offline | Keep device-specific provisional IDs. Do not assume local sequence numbers are globally unique. |
| Device reconnects | Upload provisional IDs, device IDs, creation timestamps, appointment/check-in references and idempotency keys. |
| Same ticket is uploaded twice | Recognise the idempotency key and retain one logical ticket. |
| Provisional number conflicts with an existing official number | Assign a unique official server number and preserve the provisional ID as an alias. |
| Tickets arrive out of order | Preserve original creation timestamps and causal relationships. Do not reorder solely by upload arrival time. |
| Patient already has an active ticket for the same appointment or check-in | Detect the duplicate and flag it for review instead of creating a second active queue entry. |
| Ticket references a cancelled appointment or invalid check-in | Flag for review; do not silently convert it into a valid active queue entry. |

### 5.4 Example --- two devices

While disconnected:

-   Device A issues provisional ticket `OFF-D01-20261207-004`.
-   Device B issues provisional ticket `OFF-D02-20261207-004`.

The matching local sequence (`004`) is not a collision because the
device identifiers differ.

After reconnecting, the server may allocate:

| Device | Provisional ID | Official queue number |
| --- | --- | --- |
| Device A | `OFF-D01-20261207-004` | `Q-027` |
| Device B | `OFF-D02-20261207-004` | `Q-028` |

Both original provisional identifiers remain linked to their official
tickets for traceability.

The server allocates official numbers. Original timestamps remain
preserved for audit and ordering decisions. A queue number must not
automatically determine clinical priority or override emergency triage.

## 6. Common synchronisation procedure

The Sync Service should apply the following procedure to all supported
offline operations:

1.  **Detect connectivity:** Detect restoration of connectivity and
    initiate synchronisation within 60 seconds, as required by the FRS.
2.  **Upload pending operations:** Send each operation with its unique
    operation ID, idempotency key, device ID, original creation
    timestamp and required business references.
3.  **Preserve order:** Process operations in creation-timestamp order
    while respecting causal dependencies. For example, a patient
    registration must be accepted before a queue ticket referencing that
    patient.
4.  **Check duplicates:** If an idempotency key has already been
    processed, return the previous outcome instead of creating another
    record.
5.  **Validate current server state:** Validate the operation against
    current patient, appointment, prescription, payment and inventory
    state as applicable.
6.  **Detect conflicts:** Do not silently overwrite either the server
    record or the offline operation.
7.  **Resolve safely:** Automatically resolve only deterministic,
    non-business-critical cases. Route financial, stock and clinical
    conflicts to authorised staff.
8.  **Record the outcome:** Mark each operation as accepted, rejected,
    requiring review or temporarily failed.
9.  **Update the user interface:** Show online/offline status and counts
    of pending, successful, failed and conflicted operations.

## 7. Standard synchronisation statuses

| Status | Meaning |
| --- | --- |
| `PENDING_SYNC` | Recorded locally and waiting for connectivity. |
| `SYNCING` | Upload or reconciliation is in progress. |
| `SYNCED` | Accepted by the server. |
| `DUPLICATE_IGNORED` | Already processed; no duplicate record was created. |
| `CONFLICT_REVIEW` | Requires an authorised person to resolve it. |
| `REJECTED` | Failed validation or violated an approved business rule. |
| `SYNC_FAILED` | Temporary technical failure; safe retry may be possible. |

Statuses must be visible to users in a way appropriate to their role. A
retry must reuse the original idempotency key for the same logical
operation.

## 8. Ownership and authority

| Responsibility | Proposed owner |
| --- | --- |
| Offline operation envelope, upload ordering, idempotency and retry | Sync Service |
| Payment validation and payment ledger | Billing Service |
| Medicine dispense records, batches and stock balances | Pharmacy Service |
| Provisional and official queue tickets | Appointment & Queue Service |
| Resolve offline cash policy | Product Owner + Finance/Cashier Lead |
| Approve offline dispensing and stock-conflict policy | Product Owner + Pharmacy Lead + Architect |
| Approve queue-number format and duplicate check-in handling | Product Owner + Appointment/Queue Lead |
| Resolve financial discrepancies | Authorised Finance/Cashier role |
| Resolve dispensing and stock discrepancies | Authorised Pharmacy role |
| Review audit trail and access controls | Admin/Security role, according to approved permissions |

A service must remain the authoritative owner of its records. The Sync
Service coordinates delivery and reconciliation; it must not
independently modify another service's business ledger or stock balance.

## 9. Acceptance criteria

### 9.1 Payments

-   [ ] MTN Mobile Money and Orange Money attempts are blocked while
    offline.
-   [ ] Offline cash recording remains non-persistent until SRS-INT-32 and the reconciliation controls are approved.
-   [ ] An unconfirmed payment never marks an invoice as paid.
-   [ ] Replaying the same payment operation does not create a
    duplicate.
-   [ ] Amount discrepancies are flagged for review.

### 9.2 Medicine dispensing

-   [ ] Offline dispensing is disabled until the OD-PHA-08 decision is
    approved.
-   [ ] If enabled later, offline operations carry unique IDs and
    idempotency keys.
-   [ ] The system detects combined offline dispensing that exceeds
    authoritative stock.
-   [ ] The system does not silently create negative stock.
-   [ ] Original dispense events remain auditable after conflict
    resolution.
-   [ ] Only authorised Pharmacy users can resolve dispensing conflicts.

### 9.3 Queue numbers

-   [ ] A queue ticket can be issued locally while offline.
-   [ ] Provisional ticket IDs are unique across devices.
-   [ ] The server assigns an official number during reconciliation.
-   [ ] The provisional ID remains linked to the official ticket.
-   [ ] Replaying the same ticket operation does not create a duplicate.
-   [ ] Duplicate active check-ins are detected.
-   [ ] Original timestamps and causal relationships are preserved.
-   [ ] Queue numbers do not override clinical triage priority.

### 9.4 Synchronisation

-   [ ] Synchronisation starts within 60 seconds of connectivity
    restoration.
-   [ ] Operations are processed in creation-timestamp order, subject to
    causal dependencies.
-   [ ] Idempotency keys prevent duplicate processing.
-   [ ] Conflicts are flagged; neither version is silently overwritten.
-   [ ] Each operation receives a visible outcome status.
-   [ ] Temporary failures can be retried safely using the same
    idempotency key.
-   [ ] Reconciliation decisions are auditable.

## 10. Decisions that must be approved

| Decision ID | Decision | Decision owner | Until approved |
| --- | --- | --- | --- |
| `OD-SYN-PAY-01` | How the approved offline-cash scope is secured and reconciled, and how the FRS/SRS constraint is resolved. | Product Owner + Finance/Cashier Lead + authorized requirements owner | Do not persist an offline cash payment until the SRS-INT-32 conflict and controls are resolved. |
| `OD-PHA-08` | Whether offline Pharmacy dispensing is supported and its stock-reconciliation model. | Product Owner + Pharmacy Lead + Architect | Keep offline dispensing disabled. |
| `OD-SYN-QUEUE-01` | Provisional ticket format, official numbering and duplicate check-in policy. | Product Owner + Appointment/Queue Lead | Use device-specific provisional IDs in the implementation design; obtain approval before production. |
| `OD-SYN-CONFLICT-01` | Which roles may resolve each conflict type and what evidence/reasons are mandatory. | Product Owner + Service Leads + Security | Keep conflicts pending; do not auto-approve business discrepancies. |

## 11. Release recommendation

For the first production release, the recommended policy is:

-   **Payments:** Mobile Money and Orange Money remain online-only. Offline cash is in scope, but do not persist a local payment transaction until SRS-INT-32 and reconciliation controls are resolved and approved.
-   **Medicine dispensing:** Online only. Do not risk inconsistent stock
    across disconnected devices.
-   **Queue numbers:** Support offline issuance using device-specific
    provisional ticket IDs, then allocate official server numbers after
    synchronisation.

This provides useful offline queue capability while avoiding unapproved
financial and inventory risks.

## 12. Source traceability

| Source | Requirement / section | Used for |
| --- | --- | --- |
| ClinicCare FRS v1.0 | Section 5.10, FR-SYN-02 | Offline queue-number issuance. |
| ClinicCare FRS v1.0 | Section 5.10, FR-SYN-05 | Offline electronic-payment restriction and conditional cash recording. |
| ClinicCare FRS v1.0 | Section 5.10, FR-SYN-06 | Synchronisation within 60 seconds after connectivity restoration. |
| ClinicCare FRS v1.0 | Section 5.10, FR-SYN-07 | Timestamp order and causal ordering. |
| ClinicCare FRS v1.0 | Section 5.10, FR-SYN-08 | Idempotency. |
| ClinicCare FRS v1.0 | Section 5.10, FR-SYN-09 | Conflict detection and no silent overwrite. |
| ClinicCare SRS v1.0 | Section 7 | Offline storage, synchronisation and conflict handling. |
| ClinicCare SRS v1.0 | Section 14, SRS-BRL-05 | Pharmacy stock protection and partial dispensing. |
| ClinicCare Pharmacy consolidated specification | OD-PHA-08 | Unresolved offline dispensing scope and reconciliation decision. |

------------------------------------------------------------------------

**Document control:** This README contains a mixture of source
requirements and proposed implementation rules. Proposed rules are not
approved business policy until the decision owners listed above formally
accept them.
