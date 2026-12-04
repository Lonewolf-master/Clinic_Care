import { FieldErrors, notFound } from '../http/errors.js';
import { isUuid, pagination, queryBoolean } from '../http/validate.js';
import { bool, int, rejectUnknown, searchText, text } from './common.js';

const FIELDS = ['testCode', 'testName', 'specimenType', 'turnaroundTimeMinutes', 'referenceRangeLow', 'referenceRangeHigh',
  'referenceRangeUnit', 'referenceRangeBySex', 'referenceRangeByAge', 'isActive'];

function testCode(body, e, required) {
  const v = body?.testCode;
  if (v === undefined) { if (required) e.add('testCode', 'REQUIRED'); return undefined; }
  if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,20}$/.test(v.trim())) { e.add('testCode', 'TEST_CODE_FORMAT'); return undefined; }
  return v.trim().toUpperCase();
}

/** Optional finite number or null (reference range bound). */
function bound(body, field, e) {
  const v = body?.[field];
  if (v === undefined || v === null) return v;
  if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) >= 1e6) { e.add(field, 'INVALID_NUMBER'); return undefined; }
  return v;
}

function fields(body, e, { required }) {
  const has = (k) => body && Object.prototype.hasOwnProperty.call(body, k);
  const out = {
    testCode: testCode(body, e, required),
    testName: required || has('testName') ? text(body, 'testName', e, { max: 200 }) : undefined,
    specimenType: required || has('specimenType') ? text(body, 'specimenType', e, { max: 100 }) : undefined,
    turnaroundTimeMinutes: has('turnaroundTimeMinutes') && body.turnaroundTimeMinutes === null
      ? null : int(body, 'turnaroundTimeMinutes', e, { min: 1, required: false, messageKey: 'POSITIVE_INTEGER' }),
    referenceRangeLow: bound(body, 'referenceRangeLow', e),
    referenceRangeHigh: bound(body, 'referenceRangeHigh', e),
    referenceRangeUnit: has('referenceRangeUnit') ? (text(body, 'referenceRangeUnit', e, { max: 50, required: false, nullable: true }) ?? null) : undefined,
    referenceRangeBySex: bool(body, 'referenceRangeBySex', e, { required: false }),
    referenceRangeByAge: bool(body, 'referenceRangeByAge', e, { required: false }),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

/** POST /test-catalogue */
export function validateCreateTest(body) {
  const e = new FieldErrors();
  if (body === null || typeof body !== 'object' || Array.isArray(body)) e.add('body', 'INVALID_OBJECT');
  rejectUnknown(body, FIELDS.filter((f) => f !== 'isActive'), e);
  const input = fields(body, e, { required: true });
  e.throwIfAny();
  return input;
}

export function validateTestId(params) {
  if (!isUuid(params.id)) throw notFound('TEST_NOT_FOUND');
  return params.id.toLowerCase();
}

/** PUT /test-catalogue/{id} — the fields to change (at least one); isActive allowed (reactivate). */
export function validateUpdateTest(params, body) {
  const testId = validateTestId(params);
  const e = new FieldErrors();
  rejectUnknown(body, FIELDS, e);
  if (!FIELDS.some((k) => body && Object.prototype.hasOwnProperty.call(body, k))) e.add('body', 'NOTHING_TO_UPDATE');
  const changes = fields(body, e, { required: false });
  const isActive = bool(body, 'isActive', e, { required: false });
  if (isActive !== undefined) changes.isActive = isActive;
  e.throwIfAny();
  return { testId, changes };
}

/** GET /test-catalogue — isActive (default true), search by name or code. */
export function validateListTests(query) {
  const e = new FieldErrors();
  const { page, pageSize } = pagination({ ...query, pageSize: query.pageSize ?? query.limit }, e);
  const out = { page, pageSize, search: searchText(query, 'search', e), isActive: queryBoolean(query.isActive, 'isActive', e) ?? true };
  e.throwIfAny();
  return out;
}
