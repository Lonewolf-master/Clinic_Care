import { AppError, validationError } from '../utils/errors.js';
import { validateDateRange } from '../utils/dates.js';

const ALLOWED_QUERY = {
  dashboard: new Set(['days']),
  attendance: new Set(['startDate', 'endDate', 'encounterType', 'sex', 'ageCohort']),
  morbidity: new Set(['startDate', 'endDate', 'sex', 'ageCohort']),
  revenue: new Set(['startDate', 'endDate', 'paymentMethod']),
  lab: new Set(['startDate', 'endDate', 'testType']),
  pharmacy: new Set(['startDate', 'endDate']),
  waitTimes: new Set(['startDate', 'endDate']),
};
const ENCOUNTER_TYPES = new Set(['OPD', 'ANC', 'EMERGENCY', 'FOLLOW_UP']);
const SEXES = new Set(['FEMALE', 'MALE', 'OTHER', 'UNKNOWN']);
const AGE_COHORTS = new Set(['<1', '1-4', '5-14', '15-24', '25-49', '50+', 'UNKNOWN']);
const PAYMENT_METHODS = new Set(['CASH_XAF', 'MTN_MOMO', 'ORANGE_MONEY', 'INSURANCE_CORPORATE']);

function assertOnlyAllowed(source, allowed, label) {
  const unexpected = Object.keys(source).filter((key) => !allowed.has(key));
  if (unexpected.length) throw validationError(`Unsupported ${label}: ${unexpected.join(', ')}`);
  for (const [key, value] of Object.entries(source)) {
    if (Array.isArray(value) || typeof value !== 'string') {
      throw validationError(`${key} must be provided once as a string`);
    }
  }
}

function optionalEnum(value, allowed, name) {
  if (value !== undefined && !allowed.has(value)) {
    throw validationError(`${name} is not supported`);
  }
}

export function validateReportQuery(report, query) {
  const allowed = ALLOWED_QUERY[report];
  if (!allowed) throw new AppError(404, 'ERR_NOT_FOUND', 'Report not found');
  assertOnlyAllowed(query, allowed, 'query parameter');
  if (report === 'dashboard') {
    const days = query.days === undefined ? 7 : Number(query.days);
    if (![7, 30].includes(days) || String(days) !== (query.days ?? String(days))) {
      throw validationError('days must be 7 or 30');
    }
    return { days };
  }
  if (!query.startDate || !query.endDate) {
    throw validationError('startDate and endDate are required');
  }
  const range = validateDateRange(query.startDate, query.endDate);
  optionalEnum(query.encounterType, ENCOUNTER_TYPES, 'encounterType');
  optionalEnum(query.sex, SEXES, 'sex');
  optionalEnum(query.ageCohort, AGE_COHORTS, 'ageCohort');
  optionalEnum(query.paymentMethod, PAYMENT_METHODS, 'paymentMethod');
  if (query.testType !== undefined && (query.testType.length > 100 || !/^[A-Za-z0-9 ._-]+$/.test(query.testType))) {
    throw validationError('testType contains unsupported characters or is too long');
  }
  return {
    ...range,
    ...(query.encounterType && { encounterType: query.encounterType }),
    ...(query.sex && { sex: query.sex }),
    ...(query.ageCohort && { ageCohort: query.ageCohort }),
    ...(query.paymentMethod && { paymentMethod: query.paymentMethod }),
    ...(query.testType && { testType: query.testType }),
  };
}

const EXPORT_TYPES = new Set(['clinical_attendance', 'clinical_morbidity', 'financial_revenue', 'lab_tat', 'pharmacy', 'queue_wait_times']);
const EXPORT_FORMATS = new Set(['CSV', 'PDF', 'XLSX']);
const EXPORT_LANGUAGES = new Set(['EN', 'FR']);

export function validateExportBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw validationError('Request body must be an object');
  const allowed = new Set(['reportType', 'startDate', 'endDate', 'format', 'language', 'encounterType', 'sex', 'ageCohort', 'paymentMethod', 'testType']);
  assertOnlyAllowed(body, allowed, 'request field');
  if (!EXPORT_TYPES.has(body.reportType)) throw validationError('reportType is not supported');
  if (!EXPORT_FORMATS.has(body.format)) throw validationError('format must be CSV, PDF, or XLSX');
  if (!EXPORT_LANGUAGES.has(body.language)) throw validationError('language must be EN or FR');
  const queryReport = body.reportType === 'clinical_attendance' ? 'attendance'
    : body.reportType === 'clinical_morbidity' ? 'morbidity'
      : body.reportType === 'financial_revenue' ? 'revenue'
        : body.reportType === 'lab_tat' ? 'lab'
          : body.reportType === 'queue_wait_times' ? 'waitTimes' : 'pharmacy';
  const query = Object.fromEntries(
    ['startDate', 'endDate', 'encounterType', 'sex', 'ageCohort', 'paymentMethod', 'testType']
      .filter((key) => body[key] !== undefined)
      .map((key) => [key, body[key]]),
  );
  const filters = validateReportQuery(queryReport, query);
  return {
    reportType: body.reportType,
    format: body.format,
    language: body.language,
    filters,
  };
}

/** The view action each exportable report is guarded by: exporting a report needs it as well as REPORT_EXPORT. */
export const EXPORT_REPORT_ACTIONS = Object.freeze({
  clinical_attendance: 'REPORT_CLINICAL_ATTENDANCE',
  clinical_morbidity: 'REPORT_CLINICAL_MORBIDITY',
  financial_revenue: 'REPORT_FINANCIAL_REVENUE',
  lab_tat: 'REPORT_LAB_TAT',
  pharmacy: 'REPORT_PHARMACY',
  queue_wait_times: 'REPORT_WAIT_TIMES',
});

export function requireExportRole(user, reportType) {
  const allowed = reportType.startsWith('clinical_')
    ? ['Admin', 'Doctor']
    : ['Admin'];
  // Same rule as requireRoles for the report's own action: a file must not carry data the caller may not view
  // (signed allow-list, when present, must hold it; an explicit denial refuses it).
  const action = EXPORT_REPORT_ACTIONS[reportType];
  const refused = !user.roles.some((role) => allowed.includes(role))
    || !action
    || (Array.isArray(user.permissions) && !user.permissions.includes(action))
    || Boolean(user.deniedPermissions?.includes(action));
  if (refused) {
    throw new AppError(403, 'ERR_FORBIDDEN', 'You are not authorized to export this report');
  }
}
