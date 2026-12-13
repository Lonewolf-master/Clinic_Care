import { decryptPhi } from '../crypto/phi.js';
import { num } from './test.js';

const iso = (d) => (d ? d.toISOString() : null);

/** Worklist entry (INT-LAB-01): metadata only, never PHI, whatever the role. */
export function toLabRequestSummary(row) {
  return {
    labRequestId: row.lab_request_id,
    encounterId: row.encounter_id,
    patientId: row.patient_id,
    testId: row.test_id,
    testName: row.test_name,
    testCode: row.test_code,
    urgency: row.urgency,
    status: row.status,
    requestedAt: iso(row.requested_at),
    requestedBy: row.requested_by,
    specimenReceivedAt: iso(row.specimen_received_at),
    updatedAt: iso(row.updated_at),
  };
}

/**
 * Full request. `includePhi` is false for ADMIN (metadata only, api.md); PHI fields are decrypted
 * here, at the edge, and nowhere else.
 */
export function toLabRequest(row, { key, includePhi }) {
  const base = {
    ...toLabRequestSummary(row),
    referenceRange: { low: num(row.ref_range_low), high: num(row.ref_range_high), unit: row.ref_range_unit },
    specimenType: row.specimen_type,
    specimenCollectedAt: iso(row.specimen_collected_at),
    collectorId: row.collector_id,
    labTechnicianId: row.lab_technician_id,
    resultEnteredAt: iso(row.result_entered_at),
    resultEnteredBy: row.result_entered_by,
    resultRevision: row.result_revision ?? 0,
    validatedBy: row.validated_by,
    validatedAt: iso(row.validated_at),
    releasedAt: iso(row.released_at),
    cancelledBy: row.cancelled_by,
    cancelledAt: iso(row.cancelled_at),
    cancellationReason: row.cancellation_reason,
    receivedAt: iso(row.received_at),
  };
  if (!includePhi) return base;
  return {
    ...base,
    clinicalNotes: decryptPhi(key, row.clinical_notes),
    resultValue: decryptPhi(key, row.result_value),
    resultFileUrl: decryptPhi(key, row.result_file_url),
    resultNotes: decryptPhi(key, row.result_notes),
    resultFlag: row.result_flag,
    outOfRangeAcknowledged: row.out_of_range_acknowledged,
    validationNotes: decryptPhi(key, row.validation_notes),
  };
}
