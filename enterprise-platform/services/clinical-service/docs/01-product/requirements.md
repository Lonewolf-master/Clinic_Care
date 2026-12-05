# Functional Requirements — Clinical/EMR Service (M3)

> Source: SRS §4.3 — Module M3: Clinical Consultation & EMR

---

## FR-CLN-01 — Create Encounter

**SHALL** The system SHALL allow a Doctor to create a new clinical encounter for a patient.

- Encounter must be linked to a valid, active patient record (SRS-BRL-02).
- Encounter may optionally be linked to an existing appointment.
- Required fields on creation: `patientId`, `doctorId`, `encounterType`.
- `encounterType` values: `OPD`, `ANC`, `EMERGENCY`, `FOLLOW_UP`, `PROCEDURE`.
- `startedAt` defaults to current server timestamp.
- Initial `status` = `OPEN`.
- `encounterId` generated as UUID v4.

---

## FR-CLN-02 — SOAP Note Entry

**SHALL** The system SHALL allow a Doctor to record and edit SOAP notes for an `OPEN` encounter.

- Four sections: **Subjective**, **Objective**, **Assessment**, **Plan**.
- Each section is free text, maximum 4 000 characters.
- All four sections are optional during drafting; only Assessment requires at least one ICD-10 code at finalisation (FR-CLN-09).
- SOAP notes are locked once encounter is `FINALIZED` (SRS-BRL-03).
- All clinical data entry forms SHALL warn the user before submission (SRS-INT-05).

---

## FR-CLN-03 — ICD-10 Diagnosis Recording

**SHALL** The system SHALL provide ICD-10 diagnosis search and allow recording of diagnoses against an encounter.

- ICD-10 catalogue is bundled with the application (no internet dependency).
- Search supports prefix matching by code or by description text.
- Multiple diagnoses per encounter are supported.
- One diagnosis per encounter must be designated as **primary**; additional diagnoses are **secondary**.
- Diagnoses are linked to the encounter and displayed in the encounter view.

---

## FR-CLN-04 — Vital Signs Recording

**SHALL** The system SHALL allow vital signs to be recorded against an encounter.

Vital signs fields:

| Field | Unit | Notes |
|---|---|---|
| Temperature | °C | — |
| Blood pressure (systolic) | mmHg | — |
| Blood pressure (diastolic) | mmHg | — |
| Pulse rate | bpm | — |
| Respiratory rate | breaths/min | — |
| Oxygen saturation (O2 sat) | % | — |
| Weight | kg | — |
| Height | cm | — |
| BMI | computed | Calculated: weight(kg) / (height(m))² |

- Each vital-signs entry records the timestamp of recording and the user ID of the recorder.
- Multiple vital-signs entries may be recorded per encounter (e.g., at admission and during review).

---

## FR-CLN-05 — Prescription Creation

**SHALL** The system SHALL allow a Doctor to create prescriptions within an encounter.

- Prescription is linked to the encounter and to the patient.
- Each prescription contains one or more items: `{drugId, drugName, dosage, frequency, duration, route, notes}`.
- On save, prescription is automatically visible to the Pharmacy Service (event `prescription.created.v1`).
- Initial status = `PENDING` (Pharmacy Service owns status transitions).

---

## FR-CLN-06 — Lab Test Request

**SHALL** The system SHALL allow a Doctor to create lab test requests within an encounter.

- Lab request is linked to the encounter and to the patient.
- Required fields: test name, clinical notes.
- On save, lab request is automatically visible to the Laboratory Service (event `lab.request.created.v1`).

---

## FR-CLN-07 — Referral Recording

**SHALL** The system SHALL allow a Doctor to record referrals within an encounter.

- Fields: referred-to (department or external provider), reason, urgency, notes.
- Referral is stored as part of the encounter record.

---

## FR-CLN-08 — Lab Result Visibility

**SHALL** The system SHALL display lab results within the encounter view once the result status is `AVAILABLE`.

- Lab results are posted back by the Laboratory Service via event `lab.result.validated.v1`.
- The treating doctor receives an in-app notification when a lab result becomes available (FR-NOT-02).
- Results are read-only in the encounter view; they are owned and edited by the Laboratory Service.

---

## FR-CLN-09 — Encounter Finalisation

**SHALL** The system SHALL allow a Doctor to finalise an encounter, locking all clinical data.

- Finalisation is irreversible unless unlocked by an Admin (SRS-BRL-03).
- Pre-conditions for finalisation:
  - Encounter `status` = `OPEN`.
  - `soapAssessment` contains at least one valid ICD-10 code.
- On finalisation:
  - `status` → `FINALIZED`.
  - `finalizedAt` = current timestamp.
  - `finalizedBy` = acting Doctor's user ID.
  - SOAP notes and diagnoses become read-only for all roles.
- **Admin unlock**: An Admin may unlock a finalised encounter by setting `status` back to `OPEN`; a mandatory reason must be provided and recorded in the audit log.
