/** Persistence for test_catalogue. Parameterised SQL; `db` is a pool or a transaction client. */
const COLUMNS = {
  testCode: 'test_code', testName: 'test_name', specimenType: 'specimen_type', turnaroundTimeMinutes: 'turnaround_time_min',
  referenceRangeLow: 'ref_range_low', referenceRangeHigh: 'ref_range_high', referenceRangeUnit: 'ref_range_unit',
  referenceRangeBySex: 'ref_range_by_sex', referenceRangeByAge: 'ref_range_by_age', isActive: 'is_active',
};

export async function insertTest(db, t, userId) {
  const fields = Object.keys(t).filter((k) => COLUMNS[k] && t[k] !== undefined);
  const { rows: [row] } = await db.query(
    `INSERT INTO test_catalogue (${fields.map((f) => COLUMNS[f]).join(', ')}, created_by)
     VALUES (${fields.map((_, i) => `$${i + 1}`).join(', ')}, $${fields.length + 1}) RETURNING *`,
    [...fields.map((f) => t[f]), userId],
  );
  return row;
}

export async function findTest(db, testId, { forUpdate = false } = {}) {
  const { rows: [row] } = await db.query(`SELECT * FROM test_catalogue WHERE test_id = $1 ${forUpdate ? 'FOR UPDATE' : ''}`, [testId]);
  return row ?? null;
}

export async function updateTest(db, testId, changes, userId) {
  const params = [testId];
  const sets = Object.entries(changes).map(([field, value]) => {
    if (!COLUMNS[field]) throw new Error(`not an updatable field: ${field}`);
    params.push(value);
    return `${COLUMNS[field]} = $${params.length}`;
  });
  params.push(userId);
  sets.push(`updated_by = $${params.length}`);
  const { rows: [row] } = await db.query(`UPDATE test_catalogue SET ${sets.join(', ')} WHERE test_id = $1 RETURNING *`, params);
  return row;
}

export async function listTests(db, { search, isActive, page, pageSize }) {
  const where = [];
  const params = [];
  if (isActive !== undefined) { params.push(isActive); where.push(`is_active = $${params.length}`); }
  if (search) {
    params.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
    where.push(`(test_name ILIKE $${params.length} OR test_code ILIKE $${params.length})`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows: [{ total }] } = await db.query(`SELECT count(*)::int AS total FROM test_catalogue ${clause}`, params);
  const { rows } = await db.query(
    `SELECT * FROM test_catalogue ${clause} ORDER BY LOWER(test_name), test_id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { rows, total };
}
