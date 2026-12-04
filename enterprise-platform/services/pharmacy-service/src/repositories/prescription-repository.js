/** Persistence for prescription and dispense_record. */

/** Idempotent intake (events.md): returns true when inserted, false for a duplicate prescriptionId. */
export async function insertPrescription(db, p) {
  const { rowCount } = await db.query(
    `INSERT INTO prescription (prescription_id, encounter_id, patient_id, patient_name, prescribed_by, prescribed_at, items)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (prescription_id) DO NOTHING`,
    [p.prescriptionId, p.encounterId, p.patientId, p.patientName, p.prescribedBy, p.prescribedAt, JSON.stringify(p.items)],
  );
  return rowCount === 1;
}

export async function findPrescription(db, id, { forUpdate = false } = {}) {
  const { rows: [row] } = await db.query(`SELECT * FROM prescription WHERE prescription_id = $1 ${forUpdate ? 'FOR UPDATE' : ''}`, [id]);
  return row ?? null;
}

/** Queue order: oldest first, so the pharmacy serves patients in arrival order (FR-PHA-01). */
export async function listPrescriptions(db, { status, page, pageSize }) {
  const { rows: [{ total }] } = await db.query('SELECT count(*)::int AS total FROM prescription WHERE status = $1', [status]);
  const { rows } = await db.query(
    `SELECT * FROM prescription WHERE status = $1 ORDER BY received_at, prescription_id LIMIT $2 OFFSET $3`,
    [status, pageSize, (page - 1) * pageSize],
  );
  return { rows, total };
}

export async function setStatus(client, id, status) {
  const { rows: [row] } = await client.query('UPDATE prescription SET status = $2 WHERE prescription_id = $1 RETURNING *', [id, status]);
  return row;
}

export async function cancelPrescription(client, id, { userId, reason }) {
  const { rows: [row] } = await client.query(
    `UPDATE prescription SET status = 'CANCELLED', cancelled_by = $2, cancelled_at = NOW(), cancel_reason = $3
      WHERE prescription_id = $1 RETURNING *`,
    [id, userId, reason],
  );
  return row;
}

export async function listDispenses(db, prescriptionId) {
  const { rows } = await db.query(
    'SELECT * FROM dispense_record WHERE prescription_id = $1 ORDER BY dispensed_at, dispense_id', [prescriptionId],
  );
  return rows;
}

export async function insertDispense(client, d) {
  const { rows: [row] } = await client.query(
    `INSERT INTO dispense_record (prescription_id, drug_id, quantity_requested, quantity_dispensed, dispensed_by, batch_number)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [d.prescriptionId, d.drugId, d.quantityRequested, d.quantityDispensed, d.dispensedBy, d.batchNumber],
  );
  return row;
}
