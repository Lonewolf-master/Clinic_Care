// WHAT: Provides pure patient lifecycle and update helpers.
// COVERS: CMP-PAT-009, CMP-PAT-020
// USES: Node crypto and errors.js
import { randomUUID } from 'node:crypto';
import { AppError } from './errors.js';

export function createPatient(fields, options = {}) {
  const now = (options.clock?.now?.() ?? new Date()).toISOString();
  return {
    ...fields, patientId: options.patientId ?? randomUUID(), clinicId: options.clinicId,
    status: 'ACTIVE', registrationChannel: options.channel ?? 'CLINIC_DESK',
    registeredBy: options.actorId ?? null, registeredAt: now, updatedAt: now,
    clinicIdAssignedAt: options.clinicIdAssignedAt ?? null,
    provisionalPatientId: options.provisionalPatientId ?? null, photoUrl: null, deactivationReason: null
  };
}
export function applyUpdate(patient, fields, options = {}) {
  const previousValues = {};
  const newValues = {};
  for (const [key, value] of Object.entries(fields)) {
    if (patient[key] !== value) {
      previousValues[key] = patient[key] ?? null;
      newValues[key] = value;
    }
  }
  if (!Object.keys(newValues).length) return { patient, previousValues, newValues, changedFields: [] };
  return {
    patient: { ...patient, ...newValues, updatedAt: (options.clock?.now?.() ?? new Date()).toISOString() },
    previousValues, newValues, changedFields: Object.keys(newValues)
  };
}
export function deactivate(patient, status, reason, options = {}) {
  if (patient.status !== 'ACTIVE') throw new AppError('ERR_ALREADY_INACTIVE', 'Patient is already inactive.');
  if (!['INACTIVE', 'DECEASED'].includes(status) || !String(reason ?? '').trim()) {
    throw new AppError('ERR_VALIDATION', 'A valid status and reason are required.');
  }
  return { ...patient, status, deactivationReason: String(reason).trim(), updatedAt: (options.clock?.now?.() ?? new Date()).toISOString() };
}
