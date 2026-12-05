/** Small input checks shared by the routes. Each returns a messageKey for FieldErrors, or null. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9][0-9() .-]{5,30}$/;
const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

export const isUuid = (v) => typeof v === 'string' && UUID.test(v);
export const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

export function emailProblem(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || !EMAIL.test(v)) return 'INVALID_EMAIL';
  return v.length > 255 ? 'TOO_LONG' : null;
}

export function phoneProblem(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || !PHONE.test(v)) return 'INVALID_PHONE';
  return v.length > 32 ? 'TOO_LONG' : null;
}

/** Parses an ISO 8601 date or date-time; returns a Date or null. */
export function parseDate(v) {
  if (typeof v !== 'string' || !ISO.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** ?page=&pageSize= with defaults; returns { page, pageSize } or adds field errors. */
export function pagination(query, errors, { defaultSize = 50, maxSize = 200 } = {}) {
  const read = (name, dflt, max) => {
    if (query[name] === undefined) return dflt;
    const n = Number(query[name]);
    if (!Number.isInteger(n) || n < 1 || n > max) {
      errors.add(name, 'INVALID_VALUE');
      return dflt;
    }
    return n;
  };
  return { page: read('page', 1, 1_000_000), pageSize: read('pageSize', defaultSize, maxSize) };
}

/** Query-string boolean: 'true' / 'false' only. */
export function queryBoolean(value, field, errors) {
  if (value === undefined) return undefined;
  if (value === 'true' || value === 'false') return value === 'true';
  errors.add(field, 'INVALID_BOOLEAN');
  return undefined;
}
