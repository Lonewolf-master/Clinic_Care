import { decryptPhi } from '../crypto/phi.js';

const iso = (d) => (d ? d.toISOString() : null);
const num = (v) => (v === null || v === undefined ? null : Number(v));

/** List item: identifiers and status only, never SOAP text. */
export const toEncounterSummary = (r) => ({
  encounterId: r.encounter_id,
  patientId: r.patient_id,
  doctorId: r.doctor_id,
  appointmentId: r.appointment_id,
  encounterType: r.encounter_type,
  status: r.status,
  startedAt: iso(r.started_at),
  finalizedAt: iso(r.finalized_at),
  updatedAt: iso(r.updated_at),
});

/** Full encounter with decrypted SOAP (PHI). */
export const toEncounter = (r, key) => ({
  ...toEncounterSummary(r),
  soap: {
    soapSubjective: decryptPhi(key, r.soap_subjective),
    soapObjective: decryptPhi(key, r.soap_objective),
    soapAssessment: decryptPhi(key, r.soap_assessment),
    soapPlan: decryptPhi(key, r.soap_plan),
    updatedAt: iso(r.soap_updated_at),
    updatedBy: r.soap_updated_by,
  },
  finalizedBy: r.finalized_by,
  unlockedAt: iso(r.unlocked_at),
  unlockedBy: r.unlocked_by,
});

export const toVitalSigns = (r) => ({
  vitalSignsId: r.vital_signs_id,
  encounterId: r.encounter_id,
  temperature: num(r.temperature),
  bpSystolic: r.bp_systolic,
  bpDiastolic: r.bp_diastolic,
  pulseRate: r.pulse_rate,
  respiratoryRate: r.respiratory_rate,
  o2Saturation: num(r.o2_saturation),
  weightKg: num(r.weight_kg),
  heightCm: num(r.height_cm),
  bmi: num(r.bmi),
  recordedAt: iso(r.recorded_at),
  recordedBy: r.recorded_by,
});

export const toDiagnosis = (r) => ({
  diagnosisId: r.diagnosis_id,
  encounterId: r.encounter_id,
  icd10Code: r.icd10_code,
  icd10Description: r.icd10_description,
  isPrimary: r.is_primary,
  recordedAt: iso(r.recorded_at),
  recordedBy: r.recorded_by,
});
