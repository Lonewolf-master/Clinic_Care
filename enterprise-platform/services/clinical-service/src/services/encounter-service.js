import { decryptPhi, encryptPhi } from '../crypto/phi.js';
import { withTransaction } from '../db/pool.js';
import { enqueueAudit } from '../events/outbox.js';
import { AppError, businessRule, duplicate, notFound } from '../http/errors.js';
import { toDiagnosis, toEncounter, toEncounterSummary, toVitalSigns } from '../models/encounter.js';
import {
  NOW, deleteDiagnosis, demotePrimary, findEncounter, insertDiagnosis, insertEncounter, insertVitalSigns, listDiagnoses,
  listEncounters as listEncounterRows, listVitalSigns, promoteOldest, updateEncounter,
} from '../repositories/encounter-repository.js';
import { icd10CodesIn } from './icd10-service.js';

export const encounterNotFound = () => notFound('ENCOUNTER_NOT_FOUND');
/** SRS-BRL-03: 409 ENCOUNTER_FINALIZED for any write to a finalized encounter. */
export const encounterFinalized = () => new AppError(409, 'ERR_CONFLICT', 'ENCOUNTER_FINALIZED', { details: { reason: 'ENCOUNTER_FINALIZED', rule: 'SRS-BRL-03' } });

/** Locks the encounter row for a write and requires it OPEN (SM-CLN-01). */
export async function openEncounterForWrite(client, id) {
  const row = await findEncounter(client, id, { forUpdate: true });
  if (!row) throw encounterNotFound();
  if (row.status !== 'OPEN') throw encounterFinalized();
  return row;
}

const SOAP_FIELDS = ['soapSubjective', 'soapObjective', 'soapAssessment', 'soapPlan'];

/**
 * INT-CLN-01 / FR-CLN-01. SRS-BRL-02: the patient must be active in the Patient Service (422
 * PATIENT_NOT_ACTIVE; 503 if it cannot be reached). The acting doctor is the encounter's doctor.
 * appointmentId is stored as given: the Appointment Service has no lookup by id yet (OD-CLN-007);
 * one encounter per appointment is enforced here.
 */
export async function createEncounter({ pool, patients }, input, actor, ctx) {
  const patientStatus = await patients.patientStatus(input.patientId, ctx);
  if (patientStatus === 'NOT_FOUND' || patientStatus === 'INACTIVE') {
    throw businessRule('PATIENT_NOT_ACTIVE', { details: { reason: 'PATIENT_NOT_ACTIVE', rule: 'SRS-BRL-02', patientStatus } });
  }
  return withTransaction(pool, async (client) => {
    let row;
    try {
      row = await insertEncounter(client, { ...input, doctorId: actor.userId });
    } catch (err) {
      if (err.code === '23505') throw duplicate('APPOINTMENT_HAS_ENCOUNTER');
      throw err;
    }
    await enqueueAudit(client, {
      actor, action: 'ENCOUNTER_CREATED', resourceType: 'ENCOUNTER', resourceId: row.encounter_id,
      details: { patientId: row.patient_id, encounterType: row.encounter_type, appointmentId: row.appointment_id, patientVerified: patientStatus === 'ACTIVE' },
    });
    return toEncounterSummary(row);
  });
}

export async function listEncounters({ pool }, filter) {
  const { rows, total } = await listEncounterRows(pool, filter);
  return { items: rows.map(toEncounterSummary), page: filter.page, pageSize: filter.pageSize, total };
}

/**
 * Encounter view: SOAP, vital signs, diagnoses, plus whatever `extras` adds (orders, batch 2).
 * Reading SOAP is a PHI access and is audited (security-privacy.md).
 */
export async function getEncounter(deps, id, actor, { extras } = {}) {
  const { pool, config } = deps;
  return withTransaction(pool, async (client) => {
    const row = await findEncounter(client, id);
    if (!row) throw encounterNotFound();
    const [vitals, diagnoses, more] = await Promise.all([
      listVitalSigns(client, id), listDiagnoses(client, id), extras ? extras(client, row) : {},
    ]);
    await enqueueAudit(client, { actor, action: 'ENCOUNTER_VIEWED', resourceType: 'ENCOUNTER', resourceId: id });
    return { ...toEncounter(row, config.phiKey), vitalSigns: vitals.map(toVitalSigns), diagnoses: diagnoses.map(toDiagnosis), ...more };
  });
}

/**
 * INT-CLN-02 / FR-CLN-02: fields present in the body replace the stored text (null clears it);
 * absent fields are kept. Encrypted before storage; the audit entry names the sections, never the text.
 */
export async function saveSoap({ pool, config }, id, input, actor) {
  return withTransaction(pool, async (client) => {
    await openEncounterForWrite(client, id);
    const changes = { soapUpdatedAt: NOW, soapUpdatedBy: actor.userId };
    for (const field of SOAP_FIELDS) if (field in input) changes[field] = encryptPhi(config.phiKey, input[field]);
    const row = await updateEncounter(client, id, changes);
    await enqueueAudit(client, {
      actor, action: 'ENCOUNTER_SOAP_UPDATED', resourceType: 'ENCOUNTER', resourceId: id,
      details: { sections: SOAP_FIELDS.filter((f) => f in input) },
    });
    return { encounterId: row.encounter_id, status: row.status, updatedAt: row.soap_updated_at.toISOString() };
  });
}

/** FR-CLN-04: one more vital-signs entry (BMI computed by the database). */
export async function recordVitals({ pool }, id, input, actor) {
  return withTransaction(pool, async (client) => {
    await openEncounterForWrite(client, id);
    const row = await insertVitalSigns(client, id, input, actor.userId);
    await enqueueAudit(client, { actor, action: 'VITAL_SIGNS_RECORDED', resourceType: 'ENCOUNTER', resourceId: id, details: { vitalSignsId: row.vital_signs_id } });
    return toVitalSigns(row);
  });
}

/**
 * FR-CLN-03 / BR-CLN-02: exactly one primary. The first diagnosis is primary whatever was asked;
 * a new primary demotes the previous one (open-decisions.md, BR-CLN-02 "demote" option).
 */
export async function addDiagnosis({ pool }, id, input, actor) {
  return withTransaction(pool, async (client) => {
    await openEncounterForWrite(client, id);
    const existing = await listDiagnoses(client, id);
    const isPrimary = existing.length === 0 || input.isPrimary;
    if (isPrimary && existing.length) await demotePrimary(client, id);
    let row;
    try {
      row = await insertDiagnosis(client, id, { ...input, isPrimary }, actor.userId);
    } catch (err) {
      if (err.code === '23505') throw duplicate('DUPLICATE_DIAGNOSIS');
      throw err;
    }
    await enqueueAudit(client, {
      actor, action: 'DIAGNOSIS_ADDED', resourceType: 'ENCOUNTER', resourceId: id, details: { diagnosisId: row.diagnosis_id, isPrimary },
    });
    return toDiagnosis(row);
  });
}

/** Removing the primary promotes the oldest remaining diagnosis, so one primary always remains. */
export async function removeDiagnosis({ pool }, id, diagnosisId, actor) {
  return withTransaction(pool, async (client) => {
    await openEncounterForWrite(client, id);
    const removed = await deleteDiagnosis(client, id, diagnosisId);
    if (!removed) throw notFound('DIAGNOSIS_NOT_FOUND');
    const promoted = removed.is_primary ? await promoteOldest(client, id) : null;
    await enqueueAudit(client, {
      actor, action: 'DIAGNOSIS_REMOVED', resourceType: 'ENCOUNTER', resourceId: id,
      details: { diagnosisId, wasPrimary: removed.is_primary, promotedDiagnosisId: promoted?.diagnosis_id ?? null },
    });
    return { diagnosisId, removed: true, promotedDiagnosisId: promoted?.diagnosis_id ?? null };
  });
}

/**
 * FR-CLN-09 / BR-CLN-01: OPEN → FINALIZED when soapAssessment contains an ICD-10 code. Locks SOAP and
 * diagnoses (and, here, every other write) until an admin unlocks it. Audit ENCOUNTER_FINALIZED.
 */
export async function finaliseEncounter({ pool, config }, id, actor) {
  return withTransaction(pool, async (client) => {
    const row = await openEncounterForWrite(client, id);
    const codes = icd10CodesIn(decryptPhi(config.phiKey, row.soap_assessment));
    if (codes.length === 0) {
      throw businessRule('ASSESSMENT_MISSING_DIAGNOSIS', { details: { reason: 'ASSESSMENT_MISSING_DIAGNOSIS', rule: 'BR-CLN-01' } });
    }
    const updated = await updateEncounter(client, id, { status: 'FINALIZED', finalizedAt: NOW, finalizedBy: actor.userId });
    await enqueueAudit(client, { actor, action: 'ENCOUNTER_FINALIZED', resourceType: 'ENCOUNTER', resourceId: id, details: { icd10CodeCount: codes.length } });
    return { encounterId: id, status: updated.status, finalizedAt: updated.finalized_at.toISOString(), finalizedBy: updated.finalized_by };
  });
}

/** SRS-BRL-03 admin unlock: FINALIZED → OPEN with a mandatory reason, recorded in the audit log only. */
export async function unlockEncounter({ pool }, id, { unlockReason }, actor) {
  return withTransaction(pool, async (client) => {
    const row = await findEncounter(client, id, { forUpdate: true });
    if (!row) throw encounterNotFound();
    if (row.status !== 'FINALIZED') {
      throw new AppError(409, 'ERR_CONFLICT', 'NOT_FINALIZED', { details: { reason: 'NOT_FINALIZED', status: row.status } });
    }
    const updated = await updateEncounter(client, id, {
      status: 'OPEN', finalizedAt: null, finalizedBy: null, unlockedAt: NOW, unlockedBy: actor.userId,
    });
    await enqueueAudit(client, {
      actor, action: 'ENCOUNTER_UNLOCKED', resourceType: 'ENCOUNTER', resourceId: id,
      details: { unlockReason, previouslyFinalizedBy: row.finalized_by, previouslyFinalizedAt: row.finalized_at.toISOString() },
    });
    return { encounterId: id, status: updated.status, unlockedAt: updated.unlocked_at.toISOString(), unlockedBy: updated.unlocked_by };
  });
}
