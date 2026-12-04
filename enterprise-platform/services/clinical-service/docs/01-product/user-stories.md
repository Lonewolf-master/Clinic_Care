# User Stories — Clinical/EMR Service (M3)

> Source: Derived from SRS §4.3 FR-CLN-01..09

---

## US-CLN-01 — Create Encounter

**As a** Doctor,  
**I want to** create a new clinical encounter for a patient,  
**so that** I can begin documenting the consultation.

**Maps to:** FR-CLN-01  
**Actor:** Doctor

---

## US-CLN-02 — Record SOAP Notes

**As a** Doctor,  
**I want to** write and edit SOAP notes (Subjective, Objective, Assessment, Plan) on an open encounter,  
**so that** I have a structured clinical record of the consultation.

**Maps to:** FR-CLN-02  
**Actor:** Doctor

---

## US-CLN-03 — Search and Record ICD-10 Diagnoses

**As a** Doctor,  
**I want to** search the ICD-10 catalogue by code or description and attach one or more diagnoses to an encounter,  
**so that** the consultation has a standardised, coded clinical record.

**Maps to:** FR-CLN-03  
**Actor:** Doctor

---

## US-CLN-04 — Record Vital Signs

**As a** Doctor or Nurse,  
**I want to** record the patient's vital signs (temperature, BP, pulse, respiratory rate, O2 saturation, weight, height) against an encounter,  
**so that** the clinical record includes objective physiological measurements with their recording timestamp.

**Maps to:** FR-CLN-04  
**Actor:** Doctor, Nurse

---

## US-CLN-05 — Create a Prescription

**As a** Doctor,  
**I want to** prescribe one or more medications within an encounter,  
**so that** the Pharmacy can dispense them without requiring a separate paper prescription.

**Maps to:** FR-CLN-05  
**Actor:** Doctor

---

## US-CLN-06 — Request a Lab Test

**As a** Doctor,  
**I want to** create a lab test request within an encounter,  
**so that** the Laboratory receives the order immediately and can begin processing.

**Maps to:** FR-CLN-06  
**Actor:** Doctor

---

## US-CLN-07 — Record a Referral

**As a** Doctor,  
**I want to** record a referral to another department or external provider within an encounter,  
**so that** the reason, urgency, and destination are documented in the clinical record.

**Maps to:** FR-CLN-07  
**Actor:** Doctor

---

## US-CLN-08 — View Lab Results in Encounter

**As a** Doctor,  
**I want to** see lab results for this encounter displayed in the encounter view once they are available,  
**so that** I can review results in clinical context without switching to a separate module.

**Maps to:** FR-CLN-08  
**Actor:** Doctor

---

## US-CLN-09 — Finalise Encounter

**As a** Doctor,  
**I want to** finalise an encounter when the consultation is complete,  
**so that** the clinical record is locked against accidental modification and forms a permanent audit-safe record.

**Maps to:** FR-CLN-09  
**Actor:** Doctor (finalise), Admin (unlock)

---

## US-CLN-10 — Unlock Finalised Encounter (Admin)

**As an** Admin,  
**I want to** unlock a finalised encounter by providing a mandatory reason,  
**so that** clinical errors can be corrected under full audit control.

**Maps to:** FR-CLN-09 (admin-unlock path)  
**Actor:** Admin
