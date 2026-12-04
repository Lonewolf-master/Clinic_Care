import { FieldErrors, notFound } from '../http/errors.js';
import { isUuid, pagination, parseDate, queryBoolean } from '../http/validate.js';
import { int, rejectUnknown, searchText, text, uuid } from './common.js';

const TYPES = ['RECEIVED', 'DISPENSED', 'ADJUSTED', 'EXPIRED', 'DAMAGED'];

/** POST /inventory/receive — validation-and-errors.md "Receive Stock". */
export function validateReceive(body) {
  const e = new FieldErrors();
  rejectUnknown(body, ['drugId', 'quantity', 'reason', 'batchNumber'], e);
  const input = {
    drugId: uuid(body?.drugId, 'drugId', e),
    quantity: int(body, 'quantity', e, { min: 1, messageKey: 'POSITIVE_INTEGER' }),
    reason: text(body, 'reason', e, { max: 500 }),
    batchNumber: text(body, 'batchNumber', e, { max: 100, required: false, nullable: true }) ?? null,
  };
  e.throwIfAny();
  return input;
}

/**
 * POST /inventory/adjust — `quantity` is the signed change to stock, exactly as stored and shown in
 * the movement history: ADJUSTED may be + or −; EXPIRED and DAMAGED remove stock, so must be negative.
 */
export function validateAdjust(body) {
  const e = new FieldErrors();
  rejectUnknown(body, ['drugId', 'movementType', 'quantity', 'reason', 'batchNumber'], e);
  const drugId = uuid(body?.drugId, 'drugId', e);
  const movementType = body?.movementType;
  if (movementType === undefined) e.add('movementType', 'REQUIRED');
  else if (!['ADJUSTED', 'EXPIRED', 'DAMAGED'].includes(movementType)) e.add('movementType', 'MOVEMENT_TYPE');
  let quantity = int(body, 'quantity', e, { min: -Infinity, nonZero: true, messageKey: 'NON_ZERO_INTEGER' });
  if (quantity !== undefined && ['EXPIRED', 'DAMAGED'].includes(movementType) && quantity > 0) {
    e.add('quantity', 'WRITE_OFF_NEGATIVE');
    quantity = undefined;
  }
  const input = {
    drugId, movementType, quantity,
    reason: text(body, 'reason', e, { max: 500 }),
    batchNumber: text(body, 'batchNumber', e, { max: 100, required: false, nullable: true }) ?? null,
  };
  e.throwIfAny();
  return input;
}

/** GET /inventory — INT-PHA-03 filters; isActive defaults to true. */
export function validateListInventory(query) {
  const e = new FieldErrors();
  const { page, pageSize } = pagination(query, e);
  const out = {
    page, pageSize,
    lowStock: queryBoolean(query.lowStock, 'lowStock', e),
    category: searchText(query, 'category', e),
    search: searchText(query, 'search', e),
    isActive: queryBoolean(query.isActive, 'isActive', e) ?? true,
  };
  e.throwIfAny();
  return out;
}

/** GET /inventory/{drugId}/movements — from, to, type, page, pageSize. */
export function validateListMovements(params, query) {
  if (!isUuid(params.drugId)) throw notFound('DRUG_NOT_FOUND');
  const e = new FieldErrors();
  const { page, pageSize } = pagination(query, e);
  const from = query.from === undefined ? undefined : parseDate(query.from);
  const to = query.to === undefined ? undefined : parseDate(query.to);
  if (from === null) e.add('from', 'INVALID_DATE');
  if (to === null) e.add('to', 'INVALID_DATE');
  if (from && to && to < from) e.add('to', 'DATE_RANGE');
  if (query.type !== undefined && !TYPES.includes(query.type)) e.add('type', 'MOVEMENT_FILTER');
  e.throwIfAny();
  return { drugId: params.drugId.toLowerCase(), query: { page, pageSize, from, to, type: query.type } };
}
