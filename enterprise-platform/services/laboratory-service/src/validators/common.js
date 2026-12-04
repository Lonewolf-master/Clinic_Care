import { isUuid } from '../http/validate.js';

export const MAX_MOVEMENT_QUANTITY = 1_000_000; // technical guard against integer overflow, not a business limit

/** Required/optional trimmed string with a max length. Returns the trimmed value (or null / undefined). */
export function text(body, field, e, { max, required = true, nullable = false }) {
  const v = body?.[field];
  if (v === undefined || (nullable && v === null)) {
    if (required) e.add(field, 'REQUIRED');
    return v;
  }
  if (typeof v !== 'string' || !v.trim()) {
    e.add(field, typeof v === 'string' && required ? 'REQUIRED' : 'INVALID_VALUE');
    return undefined;
  }
  if (v.trim().length > max) {
    e.add(field, 'TOO_LONG');
    return undefined;
  }
  return v.trim();
}

export function int(body, field, e, { min, required = true, nonZero = false, messageKey }) {
  const v = body?.[field];
  if (v === undefined) {
    if (required) e.add(field, 'REQUIRED');
    return undefined;
  }
  if (!Number.isInteger(v) || v < min || (nonZero && v === 0)) {
    e.add(field, messageKey);
    return undefined;
  }
  if (Math.abs(v) > MAX_MOVEMENT_QUANTITY && field === 'quantity') {
    e.add(field, 'QUANTITY_TOO_LARGE');
    return undefined;
  }
  return v;
}

export function bool(body, field, e, { required = true } = {}) {
  const v = body?.[field];
  if (v === undefined) {
    if (required) e.add(field, 'REQUIRED');
    return undefined;
  }
  if (typeof v !== 'boolean') {
    e.add(field, 'INVALID_BOOLEAN');
    return undefined;
  }
  return v;
}

export function uuid(value, field, e) {
  if (value === undefined) {
    e.add(field, 'REQUIRED');
    return undefined;
  }
  if (!isUuid(value)) {
    e.add(field, 'INVALID_UUID');
    return undefined;
  }
  return value.toLowerCase();
}

/** AGENTS.md §4.9: fields not in the contract are rejected, not silently ignored. */
export function rejectUnknown(body, allowed, e) {
  for (const key of Object.keys(body ?? {})) if (!allowed.includes(key)) e.add(key, 'UNKNOWN_FIELD');
}

export function searchText(query, field, e, max = 100) {
  const v = query[field];
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || v.length > max) {
    e.add(field, 'INVALID_VALUE');
    return undefined;
  }
  return v.trim() || undefined;
}
