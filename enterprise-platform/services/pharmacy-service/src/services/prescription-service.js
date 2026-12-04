import { withTransaction } from '../db/pool.js';
import { enqueueAudit, enqueueEvent } from '../events/outbox.js';
import { FieldErrors, businessRule, notFound } from '../http/errors.js';
import { prescribedDrugIds, toPrescription } from '../models/prescription.js';
import { appendMovement, lockStock } from '../repositories/inventory-repository.js';
import {
  cancelPrescription as cancelRow, findPrescription, insertDispense, insertPrescription, listDispenses,
  listPrescriptions as listRows, setStatus,
} from '../repositories/prescription-repository.js';
import { evaluateLowStock } from './stock-alerts.js';

const DISPENSABLE = ['PENDING', 'PARTIALLY_DISPENSED'];

/**
 * prescription.created.v1 consumer (events.md, SRS-INT-28). Applied once per eventId (processed_events)
 * and once per prescriptionId (ON CONFLICT DO NOTHING). Returns { applied, duplicate }.
 */
export async function receivePrescription({ pool }, { eventId, eventType, data }) {
  return withTransaction(pool, async (client) => {
    const { rowCount } = await client.query(
      'INSERT INTO processed_events (event_id, event_type) VALUES ($1, $2) ON CONFLICT DO NOTHING', [eventId, eventType],
    );
    if (!rowCount) return { applied: false, duplicate: true };
    const inserted = await insertPrescription(client, data);
    return { applied: inserted, duplicate: !inserted };
  });
}

const page = (q, total) => ({ page: q.page, pageSize: q.pageSize, total, totalPages: Math.ceil(total / q.pageSize) });

/** INT-PHA-01 — queue by status (default PENDING), oldest first. */
export async function listPrescriptions({ pool }, query) {
  const { rows, total } = await listRows(pool, query);
  return { items: rows.map((r) => toPrescription(r)), pagination: page(query, total) };
}

/** One prescription with its dispense history. Reading PHI is audited (PRESCRIPTION_VIEWED). */
export async function getPrescription({ pool }, id, actor) {
  return withTransaction(pool, async (client) => {
    const row = await findPrescription(client, id);
    if (!row) throw notFound('PRESCRIPTION_NOT_FOUND');
    await enqueueAudit(client, { actor, action: 'PRESCRIPTION_VIEWED', resourceType: 'PRESCRIPTION', resourceId: id });
    return toPrescription(row, await listDispenses(client, id));
  });
}

/** An item is complete when its latest dispense met the quantity asked for (OD-PHA-001). */
function completedDrugs(dispenses) {
  const latest = new Map();
  for (const d of dispenses) latest.set(d.drug_id, d);
  return new Set([...latest.values()].filter((d) => d.quantity_dispensed === d.quantity_requested).map((d) => d.drug_id));
}

/**
 * INT-PHA-02 / FR-PHA-02 / SRS-BRL-05. In one transaction, with the prescription row and every
 * involved inventory row locked (drug-id order, so two dispenses cannot deadlock):
 *   - stock 0 → that item is rejected; the others are dispensed; all rejected → 422 with a breakdown;
 *   - stock below the quantity → the available stock is dispensed (OD-PHA-001 Option A), item stays open;
 *   - status: DISPENSED when every prescribed drug is complete, else PARTIALLY_DISPENSED (SM-PHA-01).
 * Per dispensed item: a dispense_record, a DISPENSED stock movement referencing it, a low-stock check.
 * Publishes pharmacy.drug.dispensed.v1 (PHI-free) and audits PRESCRIPTION_DISPENSED.
 */
export async function dispensePrescription({ pool }, id, items, actor) {
  return withTransaction(pool, async (client) => {
    const rx = await findPrescription(client, id, { forUpdate: true });
    if (!rx) throw notFound('PRESCRIPTION_NOT_FOUND');
    if (!DISPENSABLE.includes(rx.status)) {
      throw businessRule('PRESCRIPTION_NOT_DISPENSABLE', { params: { status: rx.status }, details: { rule: 'SM-PHA-01', status: rx.status } });
    }

    const prescribed = prescribedDrugIds(rx.items);
    const done = completedDrugs(await listDispenses(client, id));
    const e = new FieldErrors();
    items.forEach((item, i) => {
      if (!prescribed.includes(item.drugId)) e.add(`items[${i}].drugId`, 'NOT_IN_PRESCRIPTION');
      else if (done.has(item.drugId)) e.add(`items[${i}].drugId`, 'ITEM_COMPLETE');
    });
    e.throwIfAny();

    const stock = new Map();
    for (const drugId of items.map((i) => i.drugId).sort()) {
      const drug = await lockStock(client, drugId);
      if (!drug) throw notFound('DRUG_NOT_FOUND');
      if (!drug.is_active) {
        throw businessRule('DRUG_INACTIVE', { params: { drugName: drug.drug_name }, details: { rule: 'SM-PHA-03', drugId } });
      }
      stock.set(drugId, drug);
    }

    const rejected = items.filter((i) => stock.get(i.drugId).current_stock === 0).map((i) => {
      const drug = stock.get(i.drugId);
      return { drugId: i.drugId, drugName: drug.drug_name, currentStock: 0, reason: 'ZERO_STOCK' };
    });
    if (rejected.length === items.length) {
      const [first] = rejected;
      throw businessRule(rejected.length === 1 ? 'ZERO_STOCK' : 'ALL_ZERO_STOCK', {
        params: { drugName: first.drugName },
        details: { rule: 'SRS-BRL-05', drugId: first.drugId, drugName: first.drugName, currentStock: 0, items: rejected },
      });
    }

    const dispensed = [];
    for (const item of items) {
      const drug = stock.get(item.drugId);
      if (drug.current_stock === 0) continue;
      const quantity = Math.min(item.quantityDispensed, drug.current_stock);
      const record = await insertDispense(client, {
        prescriptionId: id, drugId: item.drugId, quantityRequested: item.quantityDispensed, quantityDispensed: quantity,
        dispensedBy: actor.userId, batchNumber: item.batchNumber,
      });
      const movement = await appendMovement(client, {
        drugId: item.drugId, movementType: 'DISPENSED', quantity: -quantity, reason: 'Dispensed via prescription',
        userId: actor.userId, referenceId: record.dispense_id, batchNumber: item.batchNumber,
      });
      await evaluateLowStock(client, { drug, stockBefore: drug.current_stock, stockAfter: movement.stock_after, correlationId: actor.correlationId });
      const full = quantity === item.quantityDispensed;
      if (full) done.add(item.drugId);
      dispensed.push({
        dispenseId: record.dispense_id, drugId: item.drugId, drugName: drug.drug_name,
        quantityRequested: item.quantityDispensed, quantityDispensed: quantity, stockAfter: movement.stock_after,
        batchNumber: item.batchNumber, isControlledSubstance: drug.is_controlled_substance,
        note: full ? 'Fully dispensed' : 'Partial dispense: insufficient stock for full quantity',
      });
    }

    const status = prescribed.every((d) => done.has(d)) ? 'DISPENSED' : 'PARTIALLY_DISPENSED';
    await setStatus(client, id, status);
    const dispensedAt = new Date().toISOString();

    await enqueueEvent(client, {
      eventType: 'pharmacy.drug.dispensed.v1',
      correlationId: actor.correlationId,
      payload: {
        prescriptionId: id, dispenseIds: dispensed.map((d) => d.dispenseId), status, dispensedBy: actor.userId, dispensedAt,
        items: dispensed.map((d) => ({ drugId: d.drugId, quantityDispensed: d.quantityDispensed, stockAfter: d.stockAfter })),
      },
    });
    await enqueueAudit(client, {
      actor, action: 'PRESCRIPTION_DISPENSED', resourceType: 'PRESCRIPTION', resourceId: id,
      details: {
        status,
        items: dispensed.map((d) => ({ drugId: d.drugId, quantityRequested: d.quantityRequested, quantityDispensed: d.quantityDispensed, isControlledSubstance: d.isControlledSubstance })),
        rejected: rejected.map((r) => ({ drugId: r.drugId, reason: r.reason })),
      },
    });

    return {
      prescriptionId: id, status, dispensedAt, dispensedBy: actor.userId,
      items: dispensed.map(({ isControlledSubstance, ...d }) => { void isControlledSubstance; return d; }),
      rejected,
    };
  });
}

/**
 * Cancel (OD-PHA-004 recommendation, SM-PHA-01): PHARMACY or ADMIN, PENDING only; CANCELLED is
 * terminal; a PARTIALLY_DISPENSED prescription cannot be cancelled. Audit PRESCRIPTION_CANCELLED.
 */
export async function cancelPrescription({ pool }, id, reason, actor) {
  return withTransaction(pool, async (client) => {
    const rx = await findPrescription(client, id, { forUpdate: true });
    if (!rx) throw notFound('PRESCRIPTION_NOT_FOUND');
    if (rx.status !== 'PENDING') {
      throw businessRule('PRESCRIPTION_NOT_CANCELLABLE', { params: { status: rx.status }, details: { rule: 'OD-PHA-004', status: rx.status } });
    }
    const row = await cancelRow(client, id, { userId: actor.userId, reason });
    await enqueueAudit(client, { actor, action: 'PRESCRIPTION_CANCELLED', resourceType: 'PRESCRIPTION', resourceId: id });
    return toPrescription(row);
  });
}

