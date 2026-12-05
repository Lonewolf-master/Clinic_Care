# Data Integrity — Clinical/EMR Service (M3)

> Source: SRS §4.3, §8.4, §8.5, SRS-BRL-02, SRS-BRL-03

---

## Integrity Constraints

| Constraint | Enforcement Layer | Description |
|---|---|---|
| Encounter FK → Patient | App layer (API guard) | Patient must exist and be active before encounter is created (SRS-BRL-02) |
| `encounterType` enum | DB CHECK | Only `OPD`, `ANC`, `EMERGENCY`, `FOLLOW_UP`, `PROCEDURE` |
| `status` enum | DB CHECK | Only `OPEN`, `FINALIZED` |
| `finalizedAt` / `finalizedBy` consistency | DB CHECK | Both NULL when `OPEN`; both NOT NULL when `FINALIZED` |
| SOAP field max length | DB CHECK | Each SOAP field ≤ 4 000 chars |
| SOAP immutability on FINALIZED | DB trigger | `trg_encounter_finalized_lock` raises exception on edit attempt |
| ICD-10 required at finalise | App layer | Pre-condition checked before setting `status = FINALIZED` |
| Exactly one primary diagnosis | DB partial unique index | `uix_one_primary_diagnosis` on `(encounter_id) WHERE is_primary = TRUE` |
| Prescription items non-empty | DB CHECK | `jsonb_array_length(items) > 0` |
| FK → Encounter on all child tables | DB FOREIGN KEY | `ON DELETE RESTRICT` prevents orphaned records |
| Prescription status enum | DB CHECK | Only `PENDING`, `DISPENSED`, `PARTIALLY_DISPENSED`, `CANCELLED` |

---

## Status Transition Control

### Encounter

| Transition | Actor | Validation | DB side-effect |
|---|---|---|---|
| `OPEN` → `FINALIZED` | Doctor | App checks ≥1 ICD-10 in `soapAssessment` | Sets `finalized_at`, `finalized_by` |
| `FINALIZED` → `OPEN` | Admin | App requires non-empty `unlockReason` | Clears `finalized_at`, `finalized_by`; writes audit entry |

---

## Referential Integrity Policy

| Table | Referenced Table | On Delete |
|---|---|---|
| `vital_signs` | `encounter` | `RESTRICT` |
| `diagnosis` | `encounter` | `RESTRICT` |
| `prescription` | `encounter` | `RESTRICT` |
| `lab_request` | `encounter` | `RESTRICT` |
| `referral` | `encounter` | `RESTRICT` |

Encounters are **never deleted**; they are retained as a permanent audit record. RESTRICT prevents accidental cascade deletion.

---

## PHI Encryption at Application Layer

The following fields are sensitive (PHI) and are encrypted using AES-256 at the application layer **before** being written to the database:

| Field | Table | Encryption |
|---|---|---|
| `soap_subjective` | `encounter` | AES-256 |
| `soap_objective` | `encounter` | AES-256 |
| `soap_assessment` | `encounter` | AES-256 |
| `soap_plan` | `encounter` | AES-256 |

The DB column stores the ciphertext. The application decrypts on read. The DB constraints on length apply to the **plaintext**; the app must validate length before encrypting.

---

## Idempotency Requirements

All sync operations (offline write replay) must be idempotent:

- Each offline operation record carries a client-generated `operationId` (UUID).
- The server deduplicates by `operationId` before applying.
- Duplicate operations are acknowledged as `200 OK` without re-applying the write.

---

## Audit Completeness

Every state-changing operation on an encounter must produce an audit event (see audit-and-observability.md):

| Operation | Audit Event |
|---|---|
| Encounter created | `encounter.created` |
| SOAP note saved | `encounter.soap.updated` |
| Encounter finalized | `encounter.finalized` |
| Encounter unlocked | `encounter.unlocked` (includes unlock reason) |
| Prescription created | `prescription.created` |
| Lab request created | `lab_request.created` |
| Referral created | `referral.created` |
