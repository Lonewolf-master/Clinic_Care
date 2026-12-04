import { withTransaction } from '../db/pool.js';
import { enqueueAudit } from '../events/outbox.js';
import { duplicate, notFound } from '../http/errors.js';
import { toDrug } from '../models/drug.js';
import { insertDrug, findDrug, listCategories as listCategoryRows, listDrugs as listDrugRows, updateDrug as updateDrugRow } from '../repositories/drug-repository.js';
import { createInventoryRow, lockStock } from '../repositories/inventory-repository.js';
import { evaluateLowStock } from './stock-alerts.js';

const UNIQUE_VIOLATION = '23505';
const asDuplicate = (err) => {
  if (err.code === UNIQUE_VIOLATION) throw duplicate('DUPLICATE_DRUG');
  throw err;
};

/** FR-PHA-06: Admin adds a drug; its inventory row starts at 0. Audit DRUG_CREATED. */
export async function createDrug({ pool }, input, actor) {
  return withTransaction(pool, async (client) => {
    const row = await insertDrug(client, input, actor.userId);
    await createInventoryRow(client, row.drug_id);
    await enqueueAudit(client, {
      actor, action: 'DRUG_CREATED', resourceType: 'DRUG', resourceId: row.drug_id,
      details: { drugName: row.drug_name, minimumStockLevel: row.minimum_stock_level, isControlledSubstance: row.is_controlled_substance },
    });
    return toDrug(row);
  }).catch(asDuplicate);
}

/**
 * FR-PHA-06 / SM-PHA-03: change any formulary field, including isActive (deactivate / reactivate;
 * drugs are never deleted). A new threshold is re-checked for a low-stock alert (FR-PHA-04).
 */
export async function updateDrug({ pool }, drugId, changes, actor) {
  return withTransaction(pool, async (client) => {
    const before = await lockStock(client, drugId);
    if (!before) throw notFound('DRUG_NOT_FOUND');
    const after = await updateDrugRow(client, drugId, changes, actor.userId);
    const base = { actor, resourceType: 'DRUG', resourceId: drugId };
    if ('isActive' in changes && changes.isActive !== before.is_active) {
      await enqueueAudit(client, { ...base, action: changes.isActive ? 'DRUG_REACTIVATED' : 'DRUG_DEACTIVATED' });
    }
    const others = Object.keys(changes).filter((f) => f !== 'isActive');
    if (others.length) {
      await enqueueAudit(client, {
        ...base, action: 'DRUG_UPDATED',
        details: { fields: others, ...('minimumStockLevel' in changes ? { minimumStockLevel: { from: before.minimum_stock_level, to: after.minimum_stock_level } } : {}) },
      });
    }
    await evaluateLowStock(client, {
      drug: after, stockBefore: before.current_stock, stockAfter: before.current_stock,
      minimumBefore: before.is_active ? before.minimum_stock_level : 0, correlationId: actor.correlationId,
    });
    return toDrug(after);
  }).catch(asDuplicate);
}

export async function getDrug({ pool }, drugId) {
  const row = await findDrug(pool, drugId);
  if (!row) throw notFound('DRUG_NOT_FOUND');
  return toDrug(row);
}

export async function listDrugs({ pool }, query) {
  const { rows, total } = await listDrugRows(pool, query);
  return { items: rows.map(toDrug), pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
}

/** GET /drugs/categories — OD-PHA-005 Option A: free-text categories, listed for UI autocomplete. */
export async function listCategories({ pool }) {
  return { items: (await listCategoryRows(pool)).map((r) => ({ category: r.category, drugCount: r.drug_count })) };
}
