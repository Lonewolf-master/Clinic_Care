/** Persistence for lab_request. PHI columns arrive here already encrypted. */
const COLUMNS = {
  status: 'status', specimenType: 'specimen_type', specimenCollectedAt: 'specimen_collected_at',
  specimenReceivedAt: 'specimen_received_at', collectorId: 'collector_id', labTechnicianId: 'lab_technician_id',
  resultValue: 'result_value', resultFileUrl: 'result_file_url', resultNotes: 'result_notes', resultFlag: 'result_flag',
  outOfRangeAcknowledged: 'out_of_range_acknowledged', resultEnteredAt: 'result_entered_at', resultEnteredBy: 'result_entered_by', resultRevision: 'result_revision',
  validatedBy: 'validated_by', validatedAt: 'validated_at', validationNotes: 'validation_notes', releasedAt: 'released_at',
  cancelledBy: 'cancelled_by', cancelledAt: 'cancelled_at', cancellationReason: 'cancellation_reason',
};

/** Idempotent intake: true when inserted, false when the labRequestId already exists. */
export async function insertLabRequest(db, r) {
  const { rowCount } = await db.query(
    `INSERT INTO lab_request (lab_request_id, encounter_id, patient_id, requested_by, requested_at, test_id, test_code, test_name,
                              ref_range_low, ref_range_high, ref_range_unit, urgency, clinical_notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) ON CONFLICT (lab_request_id) DO NOTHING`,
    [r.labRequestId, r.encounterId, r.patientId, r.requestedBy, r.requestedAt, r.testId, r.testCode, r.testName,
      r.refRangeLow, r.refRangeHigh, r.refRangeUnit, r.urgency, r.clinicalNotes],
  );
  return rowCount === 1;
}

export async function findLabRequest(db, id, { forUpdate = false } = {}) {
  const { rows: [row] } = await db.query(`SELECT * FROM lab_request WHERE lab_request_id = $1 ${forUpdate ? 'FOR UPDATE' : ''}`, [id]);
  return row ?? null;
}

/** `changes` uses API field names; `now: true` values become the transaction time. */
export async function updateLabRequest(client, id, changes) {
  const params = [id];
  const sets = Object.entries(changes).map(([field, value]) => {
    const column = COLUMNS[field];
    if (!column) throw new Error(`not an updatable field: ${field}`);
    if (value === NOW) return `${column} = NOW()`;
    params.push(value);
    return `${column} = $${params.length}`;
  });
  const { rows: [row] } = await client.query(`UPDATE lab_request SET ${sets.join(', ')} WHERE lab_request_id = $1 RETURNING *`, params);
  return row;
}
export const NOW = Symbol('now');

/** Worklist (INT-LAB-01): STAT, then URGENT, then ROUTINE; oldest first within each. */
export async function listLabRequests(db, { statuses, excludeStatuses, urgency, patientId, encounterId, page, pageSize }) {
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replace('?', `$${params.length}`)); };
  if (statuses) add('status = ANY(?::lab_request_status[])', statuses);
  if (excludeStatuses) add('NOT (status = ANY(?::lab_request_status[]))', excludeStatuses);
  if (urgency) add('urgency = ?', urgency);
  if (patientId) add('patient_id = ?', patientId);
  if (encounterId) add('encounter_id = ?', encounterId);
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows: [{ total }] } = await db.query(`SELECT count(*)::int AS total FROM lab_request ${clause}`, params);
  const { rows } = await db.query(
    `SELECT * FROM lab_request ${clause}
      ORDER BY CASE urgency WHEN 'STAT' THEN 0 WHEN 'URGENT' THEN 1 ELSE 2 END, requested_at, lab_request_id
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { rows, total };
}
