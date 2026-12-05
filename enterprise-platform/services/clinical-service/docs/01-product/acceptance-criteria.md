# Acceptance Criteria — Clinical/EMR Service (M3)

> Source: Derived from SRS §4.3 FR-CLN-01..09 and TC-CLN-001..009

---

## AC-CLN-01 — Create Encounter

1. Given a valid `patientId` for an active patient, when a Doctor POSTs to `/api/encounters`, then the system returns HTTP 201 with a new `encounterId` (UUID v4), `status = OPEN`, and `startedAt` set to the current timestamp.
2. Given a `patientId` that does not exist or belongs to an inactive patient, when a Doctor attempts to create an encounter, then the system returns HTTP 422 with error code `PATIENT_NOT_ACTIVE`.
3. Given an `encounterType` not in `{OPD, ANC, EMERGENCY, FOLLOW_UP, PROCEDURE}`, when a Doctor attempts to create an encounter, then the system returns HTTP 400.
4. Given a valid `appointmentId`, when linked at encounter creation, then the encounter record stores the `appointmentId` as a foreign key reference.

---

## AC-CLN-02 — SOAP Note Entry

1. Given an `OPEN` encounter, when a Doctor PUTs SOAP sections via `/api/encounters/{id}/soap`, then the system saves the content and returns HTTP 200.
2. Given a SOAP section exceeding 4 000 characters, when submitted, then the system returns HTTP 400 with field-level validation error.
3. Given a `FINALIZED` encounter, when any user attempts to update SOAP notes, then the system returns HTTP 409 with error code `ENCOUNTER_FINALIZED`.
4. Given a clinical data entry form, when a user attempts to submit, then a warning dialogue is presented before the submit completes (SRS-INT-05).

---

## AC-CLN-03 — ICD-10 Diagnosis Recording

1. Given a prefix search string, when a Doctor queries the ICD-10 catalogue, then the system returns matching codes and descriptions from the bundled catalogue without an internet connection.
2. Given a valid ICD-10 code, when a Doctor attaches it to an encounter, then the diagnosis is stored with `isPrimary` flag and displayed in the encounter view.
3. Given multiple diagnoses, when attached to an encounter, then exactly one must be marked `isPrimary = true`; the system enforces this constraint.

---

## AC-CLN-04 — Vital Signs Recording

1. Given valid vital-signs values, when a Doctor or Nurse submits them, then the system stores the values with `recordedAt` timestamp and `recordedBy` user ID.
2. Given a BMI calculation request, when weight (kg) and height (cm) are provided, then the system computes and stores `BMI = weight / (height/100)²` to two decimal places.
3. Given a second vital-signs entry for the same encounter, when submitted, then it is stored as an additional record (not overwriting the first).

---

## AC-CLN-05 — Prescription Creation

1. Given valid prescription data with at least one item, when a Doctor POSTs to `/api/encounters/{id}/prescriptions`, then the system returns HTTP 201, stores the prescription with `status = PENDING`, and publishes `prescription.created.v1` to the event bus.
2. Given the `prescription.created.v1` event is published, when the Pharmacy Service consumes it, then the prescription is visible in the Pharmacy worklist without manual refresh.
3. Given an item missing a required field (`drugName`, `dosage`, `frequency`), when submitted, then the system returns HTTP 400 with field-level validation.

---

## AC-CLN-06 — Lab Test Request

1. Given valid lab request data (test name + clinical notes), when a Doctor POSTs to `/api/encounters/{id}/lab-requests`, then the system returns HTTP 201 and publishes `lab.request.created.v1`.
2. Given the `lab.request.created.v1` event is published, when the Laboratory Service consumes it, then the request appears in the Lab worklist without manual refresh.
3. Given a missing test name, when submitted, then the system returns HTTP 400.

---

## AC-CLN-07 — Referral Recording

1. Given valid referral data (referred-to + reason + urgency), when a Doctor saves a referral, then it is stored against the encounter and readable in the encounter view.
2. Given missing `referredTo` or `reason`, when submitted, then the system returns HTTP 400.

---

## AC-CLN-08 — Lab Result Visibility

1. Given a lab result with `status = AVAILABLE`, when it is associated with a lab request from this encounter, then the result is visible in the encounter view.
2. Given a result becoming `AVAILABLE`, when the Notification Service processes `lab.result.validated.v1`, then the treating doctor receives an in-app notification (FR-NOT-02).
3. Given a result with `status` other than `AVAILABLE`, when the encounter view is loaded, then that result is NOT displayed.

---

## AC-CLN-09 — Encounter Finalisation

1. Given an `OPEN` encounter with at least one ICD-10 code in `soapAssessment`, when a Doctor POSTs finalise, then `status` → `FINALIZED`, `finalizedAt` = now, `finalizedBy` = Doctor's user ID; HTTP 200.
2. Given an `OPEN` encounter with no ICD-10 code in `soapAssessment`, when a Doctor attempts finalisation, then the system returns HTTP 422 with error code `ASSESSMENT_MISSING_DIAGNOSIS`.
3. Given a `FINALIZED` encounter, when any user (non-Admin) attempts to edit SOAP or diagnoses, then the system returns HTTP 409 with error code `ENCOUNTER_FINALIZED`.
4. Given an Admin provides a non-empty unlock reason, when Admin POSTs unlock, then `status` → `OPEN`, the reason is stored in the audit log entry, and an audit event `encounter.unlocked` is emitted.
5. Given an Admin attempts unlock with an empty reason, then the system returns HTTP 400.
