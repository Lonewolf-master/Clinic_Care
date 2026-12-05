/** Persistence for encounter, vital_signs and diagnosis. SOAP values arrive here already encrypted. */
export const NOW = Symbol('now');

const COLUMNS = {
  status: 'status', soapSubjective: 'soap_subjective', soapObjective: 'soap_objective', soapAssessment: 'soap_assessment',
  soapPlan: 'soap_plan', soapUpdatedAt: 'soap_updated_at', soapUpdatedBy: 'soap_updated_by', finalizedAt: 'finalized_at',
  finalizedBy: 'finalized_by', unlockedAt: 'unlocked_at', unlockedBy: 'unlocked_by',
};

export async function insertEncounter(db, e) {
  const { rows: [row] } = await db.query(
    `INSERT INTO encounter (patient_id, doctor_id, appointment_id, encounter_type) VALUES ($1, $2, $3, $4) RETURNING *`,
    [e.patientId, e.doctorId, e.appointmentId, e.encounterType],
  );
  return row;
}

export async function findEncounter(db, id, { forUpdate = false } = {}) {
  const { rows: [row] } = await db.query(`SELECT * FROM encounter WHERE encounter_id = $1 ${forUpdate ? 'FOR UPDATE' : ''}`, [id]);
  return row ?? null;
}

/** `changes` uses API field names; NOW becomes the transaction time; null clears a column. */
export async function updateEncounter(db, id, changes) {
  const params = [id];
  const sets = Object.entries(changes).map(([field, value]) => {
    const column = COLUMNS[field];
    if (!column) throw new Error(`not an updatable field: ${field}`);
    if (value === NOW) return `${column} = NOW()`;
    params.push(value);
    return `${column} = $${params.length}`;
  });
  const { rows: [row] } = await db.query(`UPDATE encounter SET ${sets.join(', ')} WHERE encounter_id = $1 RETURNING *`, params);
  return row;
}

/** Newest first. */
export async function listEncounters(db, { patientId, doctorId, status, encounterType, from, to, page, pageSize }) {
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replace('?', `$${params.length}`)); };
  if (patientId) add('patient_id = ?', patientId);
  if (doctorId) add('doctor_id = ?', doctorId);
  if (status) add('status = ?', status);
  if (encounterType) add('encounter_type = ?', encounterType);
  if (from) add('started_at >= ?', from);
  if (to) add('started_at < ?', to);
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows: [{ total }] } = await db.query(`SELECT count(*)::int AS total FROM encounter ${clause}`, params);
  const { rows } = await db.query(
    `SELECT * FROM encounter ${clause} ORDER BY started_at DESC, encounter_id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { rows, total };
}

export async function insertVitalSigns(db, encounterId, v, recordedBy) {
  const { rows: [row] } = await db.query(
    `INSERT INTO vital_signs (encounter_id, temperature, bp_systolic, bp_diastolic, pulse_rate, respiratory_rate,
                              o2_saturation, weight_kg, height_cm, recorded_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [encounterId, v.temperature, v.bpSystolic, v.bpDiastolic, v.pulseRate, v.respiratoryRate, v.o2Saturation, v.weightKg, v.heightCm, recordedBy],
  );
  return row;
}

export async function listVitalSigns(db, encounterId) {
  const { rows } = await db.query('SELECT * FROM vital_signs WHERE encounter_id = $1 ORDER BY recorded_at, vital_signs_id', [encounterId]);
  return rows;
}

export async function listDiagnoses(db, encounterId) {
  const { rows } = await db.query(
    'SELECT * FROM diagnosis WHERE encounter_id = $1 ORDER BY is_primary DESC, recorded_at, diagnosis_id', [encounterId],
  );
  return rows;
}

export async function insertDiagnosis(db, encounterId, d, recordedBy) {
  const { rows: [row] } = await db.query(
    `INSERT INTO diagnosis (encounter_id, icd10_code, icd10_description, is_primary, recorded_by)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [encounterId, d.icd10Code, d.icd10Description, d.isPrimary, recordedBy],
  );
  return row;
}

export async function demotePrimary(db, encounterId) {
  await db.query('UPDATE diagnosis SET is_primary = FALSE WHERE encounter_id = $1 AND is_primary', [encounterId]);
}

export async function promoteOldest(db, encounterId) {
  const { rows: [row] } = await db.query(
    `UPDATE diagnosis SET is_primary = TRUE WHERE diagnosis_id = (
       SELECT diagnosis_id FROM diagnosis WHERE encounter_id = $1 ORDER BY recorded_at, diagnosis_id LIMIT 1)
     RETURNING *`, [encounterId],
  );
  return row ?? null;
}

export async function deleteDiagnosis(db, encounterId, diagnosisId) {
  const { rows: [row] } = await db.query('DELETE FROM diagnosis WHERE encounter_id = $1 AND diagnosis_id = $2 RETURNING *', [encounterId, diagnosisId]);
  return row ?? null;
}
