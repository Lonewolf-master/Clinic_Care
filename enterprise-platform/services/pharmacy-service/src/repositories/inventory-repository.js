/** Persistence for drug_inventory and stock_movement. */
export async function createInventoryRow(db, drugId) {
  await db.query('INSERT INTO drug_inventory (drug_id) VALUES ($1)', [drugId]);
}

/** Locks the drug's inventory row (concurrent movements on one drug are serialised) and returns drug + stock. */
export async function lockStock(client, drugId) {
  const { rows: [row] } = await client.query(
    `SELECT d.*, i.current_stock
       FROM drug_inventory i JOIN drug d USING (drug_id)
      WHERE i.drug_id = $1
      FOR UPDATE OF i`,
    [drugId],
  );
  return row ?? null;
}

/**
 * Appends a movement and moves current_stock by the same amount, in the caller's transaction.
 * The CHECK (current_stock >= 0) is the last line of defence for SRS-BRL-12.
 */
export async function appendMovement(client, { drugId, movementType, quantity, reason, userId, referenceId = null, batchNumber = null }) {
  const { rows: [inv] } = await client.query(
    `UPDATE drug_inventory SET current_stock = current_stock + $2, updated_at = NOW() WHERE drug_id = $1 RETURNING current_stock`,
    [drugId, quantity],
  );
  const { rows: [row] } = await client.query(
    `INSERT INTO stock_movement (drug_id, movement_type, quantity, reason, user_id, reference_id, batch_number, stock_after)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [drugId, movementType, quantity, reason, userId, referenceId, batchNumber, inv.current_stock],
  );
  return row;
}

export async function listInventory(db, { search, category, isActive, lowStock, page, pageSize }) {
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replaceAll('?', `$${params.length}`)); };
  if (isActive !== undefined) add('d.is_active = ?', isActive);
  if (category) add('LOWER(d.category) = LOWER(?)', category);
  if (search) add('(d.drug_name ILIKE ? OR d.brand_name ILIKE ?)', `%${search.replace(/[\\%_]/g, '\\$&')}%`);
  if (lowStock === true) where.push('d.minimum_stock_level > 0 AND i.current_stock <= d.minimum_stock_level');
  if (lowStock === false) where.push('NOT (d.minimum_stock_level > 0 AND i.current_stock <= d.minimum_stock_level)');
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const from = 'FROM drug d JOIN drug_inventory i USING (drug_id)';
  const { rows: [{ total }] } = await db.query(`SELECT count(*)::int AS total ${from} ${clause}`, params);
  const { rows } = await db.query(
    `SELECT d.*, i.current_stock ${from} ${clause} ORDER BY LOWER(d.drug_name), d.drug_id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { rows, total };
}

export async function listMovements(db, drugId, { from, to, type, page, pageSize }) {
  const where = ['drug_id = $1'];
  const params = [drugId];
  const add = (sql, value) => { params.push(value); where.push(sql.replace('?', `$${params.length}`)); };
  if (from) add('moved_at >= ?', from);
  if (to) add('moved_at <= ?', to);
  if (type) add('movement_type = ?', type);
  const clause = `WHERE ${where.join(' AND ')}`;
  const { rows: [{ total }] } = await db.query(`SELECT count(*)::int AS total FROM stock_movement ${clause}`, params);
  const { rows } = await db.query(
    `SELECT * FROM stock_movement ${clause} ORDER BY moved_at DESC, movement_id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { rows, total };
}
