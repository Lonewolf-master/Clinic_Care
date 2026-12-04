// WHAT: Builds, parses, and validates human-readable clinic identifiers.
// COVERS: BR-PAT-01, BR-PAT-02, OPEN(OD-01), OPEN(OD-PRINTER)
// USES: luhn.js and Intl
import { checkDigit, validate as validateLuhn } from './luhn.js';
import { AppError } from './errors.js';

export function yearInTimezone(date = new Date(), timeZone = 'Africa/Douala') {
  return Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone }).format(date));
}
export function buildClinicId(year, sequence) {
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999999) {
    throw new AppError('ERR_ID_GENERATION_FAILED', 'ID_SEQUENCE_EXHAUSTED');
  }
  const payload = `${String(year).padStart(4, '0')}${String(sequence).padStart(6, '0')}`;
  return `CC-${payload.slice(0, 4)}-${payload.slice(4)}-${checkDigit(payload)}`;
}
export function generateClinicId(date, sequence, timeZone) {
  return buildClinicId(yearInTimezone(date, timeZone), sequence);
}
export function parseClinicId(value) {
  const match = /^CC-(\d{4})-(\d{6})-(\d)$/i.exec(String(value));
  if (!match) return null;
  return { year: Number(match[1]), sequence: Number(match[2]), checkDigit: match[3] };
}
export function isValidClinicId(value) {
  const parsed = parseClinicId(value);
  return Boolean(parsed && validateLuhn(`${parsed.year}${String(parsed.sequence).padStart(6, '0')}${parsed.checkDigit}`));
}
