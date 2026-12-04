import { validationError, AppError } from './errors.js';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateDateRange(startDate, endDate) {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
    throw validationError('startDate and endDate must use the YYYY-MM-DD format');
  }
  if (startDate > endDate) {
    throw new AppError(422, 'ERR_VALIDATION', 'startDate must be on or before endDate');
  }
  const span = (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000 + 1;
  if (span > 366) {
    throw new AppError(422, 'ERR_VALIDATION', 'Date range must not exceed 366 days');
  }
  return { startDate, endDate };
}

export function clinicDate(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}
