# Service Overview — Clinical/EMR Service (M3)

> Source: SRS §1 (Introduction), §4.3 (Module M3), §3.1 (Actors)

---

## Purpose

The Clinical/EMR Service manages the complete clinical encounter workflow for ClinicCare. It is the authoritative store for patient SOAP notes, diagnoses, vital signs, prescriptions, lab requests, and referrals. All clinical documentation for an encounter is owned by this service; downstream services (Pharmacy, Laboratory, Notification) consume events it emits.

---

## Actors

| Actor | Role in this module |
|---|---|
| **Doctor** | Creates encounters; writes SOAP notes; records diagnoses, vitals, prescriptions, lab requests, referrals; finalises encounters |
| **Nurse** | Read-only view of encounters and clinical data |
| **Admin** | Unlocks finalised encounters (with mandatory audit entry) |
| **Pharmacy Service** | Receives `prescription.created.v1` events; updates prescription status (DISPENSED, etc.) — status ownership stays with Pharmacy |
| **Laboratory Service** | Receives `lab.request.created.v1` events; posts results back |
| **Notification Service** | Relays `lab.result.validated.v1` to the treating doctor as an in-app alert |

---

## Key Capabilities

1. **Encounter management** — create, view, and track encounters linked to a patient and an optional appointment.
2. **SOAP documentation** — four free-text sections (Subjective, Objective, Assessment, Plan) each up to 4 000 characters, editable while encounter is `OPEN`.
3. **ICD-10 diagnosis search** — prefix search on bundled ICD-10 catalogue (offline-capable); multiple diagnoses per encounter (primary + secondary).
4. **Vital signs capture** — temperature, BP, pulse, respiratory rate, O2 saturation, weight, height, BMI (auto-computed); timestamped per recording.
5. **Prescription creation** — structured prescription items (drug, dosage, frequency, duration, route, notes); auto-visible to Pharmacy on save.
6. **Lab test requests** — test name + clinical notes; auto-visible to Lab on save.
7. **Referral recording** — referred-to department or external, reason, urgency, free-text notes.
8. **Lab result display** — lab results appear in the encounter view once status is `AVAILABLE`; doctor receives in-app notification.
9. **Encounter finalisation** — locks all clinical fields; reversible only by Admin with mandatory reason in audit log.

---

## Service Boundaries

The Clinical/EMR Service:

- **Owns** encounter, prescription, vital-signs, and referral records.
- **Does NOT own** prescription dispensing status (Pharmacy Service owns that).
- **Does NOT own** lab result data (Laboratory Service owns that).
- **Does NOT own** patient demographics (Patient Service owns that).
- **Does NOT own** appointment scheduling (Appointment Service owns that).

---

## Technology Stack

| Component | Choice |
|---|---|
| Runtime | Node.js ≥ 18 LTS |
| Database | PostgreSQL (`clinical_db`) |
| Offline storage | Android SQLite with SQLCipher encryption |
| Event bus | Internal async message bus (at-least-once delivery) |
| Deployment | On-premises server (SRS-CON-01) |
| API style | REST over HTTPS, URL-versioned (`/api/v1/`) |
