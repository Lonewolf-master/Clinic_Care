# Business Rules — Clinical/EMR Service (M3)

> Source: SRS BRL table — SRS-BRL-02, SRS-BRL-03

---

## SRS-BRL-02 — Encounter Requires Active Patient

**Rule:** A new encounter can only be created for a patient who has a valid, active record in the Patient Service.

**Applies to:** FR-CLN-01 (Create Encounter)

**Enforcement:**
- Before creating an encounter, the Clinical/EMR Service must verify that the `patientId` resolves to an active patient record.
- If the patient does not exist or is inactive (e.g., discharged, archived), the encounter creation is rejected.

**Error response:** HTTP 422, error code `PATIENT_NOT_ACTIVE`

**Rationale:** Prevents clinical records being created against invalid or historical patient records; preserves data integrity between Clinical and Patient services.

---

## SRS-BRL-03 — Finalised Encounter Is Locked

**Rule:** Once an encounter is `FINALIZED`, the SOAP note sections and diagnoses become read-only for all users. No role (including Doctor) may modify them except through an Admin-initiated unlock with a mandatory audit entry.

**Applies to:** FR-CLN-02 (SOAP Note Entry), FR-CLN-03 (ICD-10 Diagnosis Recording), FR-CLN-09 (Encounter Finalisation)

**Enforcement:**
- Any attempt to write to `soapSubjective`, `soapObjective`, `soapAssessment`, or `soapPlan` on a `FINALIZED` encounter is rejected.
- Any attempt to add, modify, or delete a diagnosis on a `FINALIZED` encounter is rejected.
- Prescriptions and lab requests remain readable but their own service-level rules govern their lifecycle.
- Admin unlock: sets `status` back to `OPEN`; requires a non-empty `unlockReason`; emits `encounter.unlocked` audit event with the reason, Admin user ID, and timestamp.

**Error response (edit attempt):** HTTP 409, error code `ENCOUNTER_FINALIZED`

**Error response (unlock with empty reason):** HTTP 400

**Rationale:** Clinical record integrity — a finalised encounter represents the treating doctor's signed-off clinical judgement; it must not be silently altered. Admin unlock provides a controlled correction path with full traceability.

---

## Supporting Rules (derived from SRS §4.3)

### BR-CLN-01 — Finalisation Requires ICD-10 in Assessment

Before an encounter can be finalised, `soapAssessment` must contain at least one valid ICD-10 code.

**Error response:** HTTP 422, error code `ASSESSMENT_MISSING_DIAGNOSIS`

### BR-CLN-02 — Single Primary Diagnosis

Each encounter must have exactly one diagnosis designated as `isPrimary = true`. When a second primary diagnosis is submitted, the system either automatically demotes the previous primary to secondary or rejects the request with HTTP 409. (Resolution: see open-decisions.md OD-CLN-001.)

### BR-CLN-03 — Prescription Status Owned by Pharmacy

The Clinical/EMR Service creates prescriptions with `status = PENDING`. It does not update prescription status thereafter. Status transitions (`DISPENSED`, `PARTIALLY_DISPENSED`, `CANCELLED`) are owned exclusively by the Pharmacy Service.

### BR-CLN-04 — Lab Result Visibility Gate

Lab results are visible in the encounter view only when their status is `AVAILABLE` (as reported by the Laboratory Service). Results with any other status are not shown.

### BR-CLN-05 — Warn Before Clinical Submission

All clinical data entry forms (SOAP save, prescription save, lab request save, finalise) must present a confirmation warning to the user before the action is committed (SRS-INT-05).
