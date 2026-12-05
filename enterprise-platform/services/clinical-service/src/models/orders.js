import { decryptPhi } from '../crypto/phi.js';

const iso = (d) => (d ? d.toISOString() : null);

export const toPrescription = (r) => ({
  prescriptionId: r.prescription_id,
  encounterId: r.encounter_id,
  patientId: r.patient_id,
  prescribedBy: r.prescribed_by,
  prescribedAt: iso(r.prescribed_at),
  status: r.status,
  items: r.items,
});

/** clinicalNotes is PHI: decrypted for the reader. Result values stay in laboratory-svc (FR-CLN-08). */
export const toLabRequest = (r, key) => ({
  labRequestId: r.lab_request_id,
  encounterId: r.encounter_id,
  patientId: r.patient_id,
  requestedBy: r.requested_by,
  requestedAt: iso(r.requested_at),
  testId: r.test_id,
  testName: r.test_name,
  urgency: r.urgency,
  clinicalNotes: decryptPhi(key, r.clinical_notes),
  status: r.status,
  resultAvailableAt: iso(r.result_available_at),
  validatedBy: r.validated_by,
});

export const toReferral = (r, key) => ({
  referralId: r.referral_id,
  encounterId: r.encounter_id,
  referredTo: r.referred_to,
  reason: decryptPhi(key, r.reason),
  urgency: r.urgency,
  notes: decryptPhi(key, r.notes),
  createdAt: iso(r.created_at),
  createdBy: r.created_by,
});
