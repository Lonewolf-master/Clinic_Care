/** Prescriptions, lab requests and referrals (migrations 004–006). Plain SQL, parameters only. */

export async function insertPrescription(client, { encounterId, patientId, prescribedBy, items }) {
  const { rows: [row] } = await client.query(
    `INSERT INTO prescription (encounter_id, patient_id, prescribed_by, items) VALUES ($1, $2, $3, $4) RETURNING *`,
    [encounterId, patientId, prescribedBy, JSON.stringify(items)],
  );
  return row;
}

export async function insertLabRequest(client, { encounterId, patientId, requestedBy, testId, testName, urgency, clinicalNotes }) {
  const { rows: [row] } = await client.query(
    `INSERT INTO lab_request (encounter_id, patient_id, requested_by, test_id, test_name, urgency, clinical_notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [encounterId, patientId, requestedBy, testId, testName, urgency, clinicalNotes],
  );
  return row;
}

export async function insertReferral(client, { encounterId, referredTo, reason, urgency, notes, createdBy }) {
  const { rows: [row] } = await client.query(
    `INSERT INTO referral (encounter_id, referred_to, reason, urgency, notes, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [encounterId, referredTo, reason, urgency, notes, createdBy],
  );
  return row;
}

/** lab.result.validated.v1: PENDING → AVAILABLE once. Returns the row, or null when unknown / already available. */
export async function markLabResultAvailable(client, { labRequestId, resultAvailableAt, validatedBy }) {
  const { rows: [row] } = await client.query(
    `UPDATE lab_request SET status = 'AVAILABLE', result_available_at = $2, validated_by = $3
      WHERE lab_request_id = $1 AND status = 'PENDING' RETURNING *`,
    [labRequestId, resultAvailableAt, validatedBy],
  );
  return row ?? null;
}

export async function listOrders(client, encounterId) {
  const q = (table, order) => client.query(`SELECT * FROM ${table} WHERE encounter_id = $1 ORDER BY ${order}`, [encounterId]);
  const [p, l, r] = await Promise.all([
    q('prescription', 'prescribed_at, prescription_id'), q('lab_request', 'requested_at, lab_request_id'), q('referral', 'created_at, referral_id'),
  ]);
  return { prescriptions: p.rows, labRequests: l.rows, referrals: r.rows };
}
