import { withTransaction } from '../db/pool.js';
import { enqueueAudit, enqueueEvent } from '../events/outbox.js';
import { businessRule, notFound } from '../http/errors.js';
import { toInventoryItem, toMovement } from '../models/drug.js';
import { findDrug } from '../repositories/drug-repository.js';
import { appendMovement, listInventory as listInventoryRows, listMovements as listMovementRows, lockStock } from '../repositories/inventory-repository.js';
import { evaluateLowStock } from './stock-alerts.js';

const page = (query, total) => ({ page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) });

/** INT-PHA-03 — current stock per drug (FR-PHA-03) with the low-stock flag (FR-PHA-04). */
export async function listInventory({ pool }, query) {
  const { rows, total } = await listInventoryRows(pool, query);
  return { items: rows.map(toInventoryItem), pagination: page(query, total) };
}

/**
 * Records one stock movement under a row lock on the drug's inventory, so concurrent movements
 * are serialised and stock can never go below 0 (SRS-BRL-12). Inactive drugs take no movements
 * (SM-PHA-03). Re-evaluates the low-stock alert (FR-PHA-04).
 */
async function recordMovement({ pool }, { drugId, movementType, quantity, reason, batchNumber }, actor, onRecorded) {
  return withTransaction(pool, async (client) => {
    const drug = await lockStock(client, drugId);
    if (!drug) throw notFound('DRUG_NOT_FOUND');
    if (!drug.is_active) {
      throw businessRule('DRUG_INACTIVE', { params: { drugName: drug.drug_name }, details: { drugId, rule: 'SM-PHA-03' } });
    }
    if (drug.current_stock + quantity < 0) {
      throw businessRule('STOCK_NEGATIVE', {
        params: { drugName: drug.drug_name, quantity: -quantity, currentStock: drug.current_stock },
        details: { rule: 'SRS-BRL-12', drugId, currentStock: drug.current_stock },
      });
    }
    const movement = await appendMovement(client, { drugId, movementType, quantity, reason, batchNumber, userId: actor.userId });
    await evaluateLowStock(client, { drug, stockBefore: drug.current_stock, stockAfter: movement.stock_after, correlationId: actor.correlationId });
    await onRecorded?.(client, movement, drug);
    return toMovement(movement);
  });
}

/** POST /inventory/receive — a delivery (RECEIVED, quantity > 0). Publishes pharmacy.stock.received.v1. */
export function receiveStock(deps, input, actor) {
  return recordMovement(deps, { ...input, movementType: 'RECEIVED' }, actor, async (client, movement) => {
    await enqueueEvent(client, {
      eventType: 'pharmacy.stock.received.v1',
      correlationId: actor.correlationId,
      payload: { movementId: movement.movement_id, drugId: movement.drug_id, quantity: movement.quantity, stockAfter: movement.stock_after, receivedBy: actor.userId },
    });
    await enqueueAudit(client, {
      actor, action: 'STOCK_RECEIVED', resourceType: 'DRUG', resourceId: movement.drug_id,
      details: { movementId: movement.movement_id, quantity: movement.quantity, stockAfter: movement.stock_after },
    });
  });
}

/**
 * POST /inventory/adjust — correction (ADJUSTED, + or −) or write-off (EXPIRED / DAMAGED, −).
 * FR-PHA-03 requires these movement types; the endpoint itself is derived (api.md lists only receive).
 */
export function adjustStock(deps, input, actor) {
  return recordMovement(deps, input, actor, (client, movement) => enqueueAudit(client, {
    actor, action: `STOCK_${movement.movement_type}`, resourceType: 'DRUG', resourceId: movement.drug_id,
    details: { movementId: movement.movement_id, quantity: movement.quantity, stockAfter: movement.stock_after },
  }));
}

/** GET /inventory/{drugId}/movements — the drug's append-only stock history, newest first. */
export async function listMovements({ pool }, drugId, query) {
  const drug = await findDrug(pool, drugId);
  if (!drug) throw notFound('DRUG_NOT_FOUND');
  const { rows: [{ current_stock: currentStock }] } = await pool.query('SELECT current_stock FROM drug_inventory WHERE drug_id = $1', [drugId]);
  const { rows, total } = await listMovementRows(pool, drugId, query);
  return { drugId, drugName: drug.drug_name, currentStock, items: rows.map(toMovement), pagination: page(query, total) };
}
