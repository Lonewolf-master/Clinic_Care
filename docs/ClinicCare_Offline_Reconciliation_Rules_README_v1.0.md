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

Offline cash recording is not yet approved. The FRS makes it conditional
on Product Owner confirmation, while the SRS excludes payment
transactions from local device storage. Until this conflict is resolved,
ClinicCare must not persist an offline cash payment as a confirmed
payment transaction.

### 3.2 Exact behaviour

  -----------------------------------------------------------------------
  Situation                           Required system behaviour
  ----------------------------------- -----------------------------------
  MTN Mobile Money attempted offline  Block the transaction and tell the
                                      cashier to reconnect.

  Orange Money attempted offline      Block the transaction and tell the
                                      cashier to reconnect.

  Cash payment entered in ClinicCare  Do not create a confirmed
  while offline, before approval      ClinicCare payment record.

  Cash physically received while      Follow the clinic's separately
  offline                             approved manual receipt procedure,
                                      if one exists. Re-enter the payment
                                      in ClinicCare when online.

  Same payment operation uploaded     Process one logical payment only,
  more than once                      using the same idempotency key.

  Server cannot confirm the payment   Keep it pending or failed; do not
                                      mark the invoice as paid.

  Payment amount differs from the     Flag for cashier review; do not
  outstanding invoice balance         silently change the invoice or
                                      payment amount.

  Payment has already been recorded   Return the existing payment
  on the server                       outcome; do not create a second
                                      payment.
  -----------------------------------------------------------------------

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

The Product Owner and Finance/Cashier lead must decide whether offline
cash recording is allowed. If approved, they must also define local data
protection, receipt numbering, duplicate checks, reconciliation
permissions, and the procedure for discrepancies.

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

  -----------------------------------------------------------------------
  Situation                           Proposed reconciliation rule
  ----------------------------------- -----------------------------------
  Prescription is not available in    Do not dispense offline.
  the device's approved offline cache 

  Prescription is available and valid Permit dispensing only if the
  in the local cache                  approved offline policy allows it.

  Local stock quantity is             Do not dispense more than the
  insufficient                        locally recorded available
                                      quantity. Partial dispensing may be
                                      allowed according to the
                                      prescription and approved pharmacy
                                      rules.

  Two devices dispense the same stock Detect the combined stock conflict.
  while disconnected                  Do not silently accept both
                                      operations. Flag for Pharmacy
                                      review.

  Same dispense operation is uploaded Apply it once using its idempotency
  twice                               key.

  Dispense references an expired or   Reject or flag for review. Do not
  invalid batch                       silently substitute another batch.

  Server stock differs from the       Preserve the original dispense
  offline stock                       event for audit, but do not force
                                      the server stock to a negative
                                      quantity. Require reconciliation.

  Prescription was cancelled or       Flag the dispense for Pharmacy
  changed on the server while the     review before final acceptance.
  device was offline                  
  -----------------------------------------------------------------------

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

  -----------------------------------------------------------------------
  Situation                           Proposed reconciliation rule
  ----------------------------------- -----------------------------------
  Patient checks in while offline     Issue a provisional local queue
                                      ticket.

  Same device issues another ticket   Increment that device's local
                                      sequence.

  Two devices issue tickets while     Keep device-specific provisional
  offline                             IDs. Do not assume local sequence
                                      numbers are globally unique.

  Device reconnects                   Upload provisional IDs, device IDs,
                                      creation timestamps,
                                      appointment/check-in references and
                                      idempotency keys.

  Same ticket is uploaded twice       Recognise the idempotency key and
                                      retain one logical ticket.

  Provisional number conflicts with   Assign a unique official server
  an existing official number         number and preserve the provisional
                                      ID as an alias.

  Tickets arrive out of order         Preserve original creation
                                      timestamps and causal
                                      relationships. Do not reorder
                                      solely by upload arrival time.

  Patient already has an active       Detect the duplicate and flag it
  ticket for the same appointment or  for review instead of creating a
  check-in                            second active queue entry.

  Ticket references a cancelled       Flag for review; do not silently
  appointment or invalid check-in     convert it into a valid active
                                      queue entry.
  -----------------------------------------------------------------------

### 5.4 Example --- two devices

While disconnected:

-   Device A issues provisional ticket `OFF-D01-20261207-004`.
-   Device B issues provisional ticket `OFF-D02-20261207-004`.

The matching local sequence (`004`) is not a collision because the
device identifiers differ.

After reconnecting, the server may allocate:

  Device     Provisional ID           Official queue number
  ---------- ------------------------ -----------------------
  Device A   `OFF-D01-20261207-004`   `Q-027`
  Device B   `OFF-D02-20261207-004`   `Q-028`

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

  -----------------------------------------------------------------------
  Status                              Meaning
  ----------------------------------- -----------------------------------
  `PENDING_SYNC`                      Recorded locally and waiting for
                                      connectivity.

  `SYNCING`                           Upload or reconciliation is in
                                      progress.

  `SYNCED`                            Accepted by the server.

  `DUPLICATE_IGNORED`                 Already processed; no duplicate
                                      record was created.

  `CONFLICT_REVIEW`                   Requires an authorised person to
                                      resolve it.

  `REJECTED`                          Failed validation or violated an
                                      approved business rule.

  `SYNC_FAILED`                       Temporary technical failure; safe
                                      retry may be possible.
  -----------------------------------------------------------------------

Statuses must be visible to users in a way appropriate to their role. A
retry must reuse the original idempotency key for the same logical
operation.

## 8. Ownership and authority

  -----------------------------------------------------------------------
  Responsibility                      Proposed owner
  ----------------------------------- -----------------------------------
  Offline operation envelope, upload  Sync Service
  ordering, idempotency and retry     

  Payment validation and payment      Billing Service
  ledger                              

  Medicine dispense records, batches  Pharmacy Service
  and stock balances                  

  Provisional and official queue      Appointment & Queue Service
  tickets                             

  Resolve offline cash policy         Product Owner + Finance/Cashier
                                      Lead

  Approve offline dispensing and      Product Owner + Pharmacy Lead +
  stock-conflict policy               Architect

  Approve queue-number format and     Product Owner + Appointment/Queue
  duplicate check-in handling         Lead

  Resolve financial discrepancies     Authorised Finance/Cashier role

  Resolve dispensing and stock        Authorised Pharmacy role
  discrepancies                       

  Review audit trail and access       Admin/Security role, according to
  controls                            approved permissions
  -----------------------------------------------------------------------

A service must remain the authoritative owner of its records. The Sync
Service coordinates delivery and reconciliation; it must not
independently modify another service's business ledger or stock balance.

## 9. Acceptance criteria

### 9.1 Payments

-   [ ] MTN Mobile Money and Orange Money attempts are blocked while
    offline.
-   [ ] Offline cash recording remains disabled until formally approved.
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

  -------------------------------------------------------------------------------
  Decision ID            Decision           Decision owner      Until approved
  ---------------------- ------------------ ------------------- -----------------
  `OD-SYN-PAY-01`        Whether offline    Product Owner +     Do not record
                         cash recording is  Finance/Cashier     offline cash as a
                         permitted and how  Lead                confirmed
                         it is secured and                      ClinicCare
                         reconciled                             payment

  `OD-PHA-08`            Whether offline    Product Owner +     Keep offline
                         Pharmacy           Pharmacy Lead +     dispensing
                         dispensing is      Architect           disabled
                         supported and its                      
                         stock                                  
                         reconciliation                         
                         model                                  

  `OD-SYN-QUEUE-01`      Provisional ticket Product Owner +     Use
                         format, official   Appointment/Queue   device-specific
                         numbering and      Lead                provisional IDs
                         duplicate check-in                     in the
                         policy                                 implementation
                                                                design; obtain
                                                                approval before
                                                                production

  `OD-SYN-CONFLICT-01`   Which roles may    Product Owner +     Keep conflicts
                         resolve each       Service Leads +     pending; do not
                         conflict type and  Security            auto-approve
                         what                                   business
                         evidence/reasons                       discrepancies
                         are mandatory                          
  -------------------------------------------------------------------------------

## 11. Release recommendation

For the first production release, the recommended policy is:

-   **Payments:** Online only. Do not support offline payment
    transactions until offline cash handling is approved.
-   **Medicine dispensing:** Online only. Do not risk inconsistent stock
    across disconnected devices.
-   **Queue numbers:** Support offline issuance using device-specific
    provisional ticket IDs, then allocate official server numbers after
    synchronisation.

This provides useful offline queue capability while avoiding unapproved
financial and inventory risks.

## 12. Source traceability

  -----------------------------------------------------------------------
  Source                  Requirement / section   Used for
  ----------------------- ----------------------- -----------------------
  ClinicCare FRS v1.0     Section 5.10, FR-SYN-02 Offline queue-number
                                                  issuance

  ClinicCare FRS v1.0     Section 5.10, FR-SYN-05 Offline electronic
                                                  payment restriction and
                                                  conditional cash
                                                  recording

  ClinicCare FRS v1.0     Section 5.10, FR-SYN-06 Synchronisation within
                                                  60 seconds after
                                                  connectivity
                                                  restoration

  ClinicCare FRS v1.0     Section 5.10, FR-SYN-07 Timestamp order and
                                                  causal ordering

  ClinicCare FRS v1.0     Section 5.10, FR-SYN-08 Idempotency

  ClinicCare FRS v1.0     Section 5.10, FR-SYN-09 Conflict detection and
                                                  no silent overwrite

  ClinicCare SRS v1.0     Section 7               Offline storage,
                                                  synchronisation and
                                                  conflict handling

  ClinicCare SRS v1.0     Section 14, SRS-BRL-05  Pharmacy stock
                                                  protection and partial
                                                  dispensing

  ClinicCare Pharmacy     OD-PHA-08               Unresolved offline
  consolidated                                    dispensing scope and
  specification                                   reconciliation decision
  -----------------------------------------------------------------------

------------------------------------------------------------------------

**Document control:** This README contains a mixture of source
requirements and proposed implementation rules. Proposed rules are not
approved business policy until the decision owners listed above formally
accept them.
