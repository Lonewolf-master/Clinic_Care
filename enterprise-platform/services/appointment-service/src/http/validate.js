/** Small, dependency-free validators shared by the route handlers. */

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);
export const isTime = (v) => typeof v === 'string' && TIME_RE.test(v);

/** True for a real calendar date in YYYY-MM-DD form (rejects 2027-02-30). */
export function isDate(v) {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** 'HH:MM' → minutes after midnight. */
export const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Postgres TIME ('HH:MM:SS') → 'HH:MM'. */
export const toHHMM = (t) => (typeof t === 'string' ? t.slice(0, 5) : t);

/** Collects field errors; `details` becomes `[{ field, message }]` in the error response. */
export class Errors {
  constructor() {
    this.list = [];
  }

  add(field, message) {
    this.list.push({ field, message });
  }

  get any() {
    return this.list.length > 0;
  }
}
