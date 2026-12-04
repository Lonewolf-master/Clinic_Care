/** Persistence for drug (formulary). Parameterised SQL only; `db` is a pool or a transaction client. */
const COLUMNS = {
  drugName: 'drug_name', brandName: 'brand_name', unit: 'unit', category: 'category', dosageForms: 'dosage_forms',
  isControlledSubstance: 'is_controlled_substance', minimumStockLevel: 'minimum_stock_level', isActive: 'is_active',
};

export async function insertDrug(db, drug, userId) {
  const { rows: [row] } = await db.query(
    `INSERT INTO drug (drug_name, brand_name, unit, category, dosage_forms, is_controlled_substance, minimum_stock_level, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [drug.drugName, drug.brandName ?? null, drug.unit, drug.category, drug.dosageForms, drug.isControlledSubstance, drug.minimumStockLevel, userId],
  );
  return row;
}

export async function findDrug(db, drugId, { forUpdate = false } = {}) {
  const { rows: [row] } = await db.query(`SELECT * FROM drug WHERE drug_id = $1 ${forUpdate ? 'FOR UPDATE' : ''}`, [drugId]);
  return row ?? null;
}

/** `changes` uses API field names; only allow-listed columns are written (AGENTS.md §5.8). */
export async function updateDrug(db, drugId, changes, userId) {
  const sets = [];
  const params = [drugId];
  for (const [field, value] of Object.entries(changes)) {
    const column = COLUMNS[field];
    if (!column) throw new Error(`not an updatable field: ${field}`);
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  }
  params.push(userId);
  sets.push(`updated_by = $${params.length}`);
  const { rows: [row] } = await db.query(`UPDATE drug SET ${sets.join(', ')} WHERE drug_id = $1 RETURNING *`, params);
  return row;
}

export async function listDrugs(db, { search, category, isActive, page, pageSize }) {
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replaceAll('?', `$${params.length}`)); };
  if (isActive !== undefined) add('is_active = ?', isActive);
  if (category) add('LOWER(category) = LOWER(?)', category);
  if (search) add(`(drug_name ILIKE ? OR brand_name ILIKE ?)`, `%${search.replace(/[\\%_]/g, '\\$&')}%`);
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows: [{ total }] } = await db.query(`SELECT count(*)::int AS total FROM drug ${clause}`, params);
  const { rows } = await db.query(
    `SELECT * FROM drug ${clause} ORDER BY LOWER(drug_name), drug_id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { rows, total };
}

/** OD-PHA-005 Option A: categories in use among active drugs, one spelling per case-insensitive name (the most used). */
export async function listCategories(db) {
  const { rows } = await db.query(
    `SELECT (array_agg(category ORDER BY n DESC, category))[1] AS category, SUM(n)::int AS drug_count
       FROM (SELECT category, count(*) AS n FROM drug WHERE is_active GROUP BY category) c
      GROUP BY LOWER(category) ORDER BY LOWER(category)`,
  );
  return rows;
}
