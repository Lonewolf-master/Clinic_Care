import { createHash } from 'node:crypto';
import { AppError, validationError } from '../../utils/errors.js';
import { clinicDate, isIsoDate } from '../../utils/dates.js';

const SEXES = new Set(['FEMALE', 'MALE', 'OTHER', 'UNKNOWN']);
const AGE_COHORTS = new Set(['<1', '1-4', '5-14', '15-24', '25-49', '50+', 'UNKNOWN']);
const ENCOUNTERS = new Set(['OPD', 'ANC', 'EMERGENCY', 'FOLLOW_UP']);
const PAYMENT_METHODS = new Set(['CASH_XAF', 'MTN_MOMO', 'ORANGE_MONEY', 'INSURANCE_CORPORATE']);

const EVENT_TYPES = {
  'patient.registered.v1': 'patient-service',
  'consultation.completed.v1': 'clinical-service',
  'lab.results.validated.v1': 'laboratory-service',
  'medication.dispensed.v1': 'pharmacy-service',
  'payment.recorded.v1': 'billing-service',
};

function assertKeys(value, required, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw validationError('Event data must be an object');
  const keys = new Set([...required, ...optional]);
  const missing = required.filter((key) => value[key] === undefined);
  const extra = Object.keys(value).filter((key) => !keys.has(key));
  if (missing.length || extra.length) throw validationError('Event data does not match the proposed projection schema');
}

function requiredText(value, label, max = 150) {
  // eslint-disable-next-line no-control-regex -- reject control characters in external data.
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) {
    throw validationError(`${label} is invalid`);
  }
  return value.trim();
}

function timestamp(value, label) {
  if (typeof value !== 'string' || !isIsoDate(value.slice(0, 10))
    || !/^\d{4}-\d\d-\d\dT/.test(value)
    || !/(?:Z|[+-]\d\d:\d\d)$/.test(value)
    || !Number.isFinite(Date.parse(value))) {
    throw validationError(`${label} must be an ISO timestamp`);
  }
  return new Date(value);
}

function enumValue(value, allowed, label) {
  if (!allowed.has(value)) throw validationError(`${label} is unsupported`);
  return value;
}

function integer(value, label, { min = 0, max = 1440 } = {}) {
  if (!Number.isInteger(value) || value < min || value > max) throw validationError(`${label} is out of range`);
  return value;
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function validateEnvelope(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) throw validationError('Event must be an object');
  const allowed = new Set(['eventId', 'eventType', 'occurredAt', 'correlationId', 'data']);
  if (Object.keys(event).some((key) => !allowed.has(key)) || [...allowed].some((key) => event[key] === undefined)) {
    throw validationError('Event envelope does not match the proposed projection schema');
  }
  if (typeof event.eventId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(event.eventId)) {
    throw validationError('eventId must be a UUID');
  }
  if (!Object.hasOwn(EVENT_TYPES, event.eventType)) throw new AppError(422, 'ERR_VALIDATION', 'Event type is not supported');
  const occurredAt = timestamp(event.occurredAt, 'occurredAt');
  const correlationId = requiredText(event.correlationId, 'correlationId', 128);
  if (!/^[A-Za-z0-9._:-]+$/.test(correlationId)) throw validationError('correlationId contains unsupported characters');
  return { ...event, occurredAt, correlationId };
}

function projectionFor(event, timeZone) {
  const data = event.data;
  const reportDate = clinicDate(event.occurredAt, timeZone);
  switch (event.eventType) {
    case 'patient.registered.v1':
      assertKeys(data, ['sex', 'ageCohort']);
      return {
        sql: `INSERT INTO daily_patient_registration_facts (source_event_id, report_date, sex, age_cohort)
          VALUES ($1, $2, $3, $4)`,
        values: [reportDate, enumValue(data.sex, SEXES, 'sex'), enumValue(data.ageCohort, AGE_COHORTS, 'ageCohort')],
      };
    case 'consultation.completed.v1': {
      assertKeys(data, ['encounterId', 'encounterType', 'patientSex', 'ageCohort', 'icd10Codes'], ['waitTimeMinutes', 'consultationDurationMinutes']);
      if (!Array.isArray(data.icd10Codes) || data.icd10Codes.length > 20) throw validationError('icd10Codes must contain at most 20 codes');
      const icd10Codes = [...new Set(data.icd10Codes.map((code) => {
        if (typeof code !== 'string' || !/^[A-Z][0-9][A-Z0-9](?:\.[A-Z0-9]{1,4})?$/.test(code)) {
          throw validationError('icd10Codes contains an invalid code');
        }
        return code;
      }))];
      return {
        sql: `INSERT INTO daily_clinical_facts
          (source_event_id, source_encounter_id, report_date, encounter_type, sex, age_cohort, icd10_codes, wait_time_minutes, consultation_duration_minutes)
          VALUES ($1, $2, $3, $4, $5, $6, $7::text[], $8, $9)`,
        values: [
          requiredText(data.encounterId, 'encounterId'),
          reportDate,
          enumValue(data.encounterType, ENCOUNTERS, 'encounterType'),
          enumValue(data.patientSex, SEXES, 'patientSex'),
          enumValue(data.ageCohort, AGE_COHORTS, 'ageCohort'),
          icd10Codes,
          data.waitTimeMinutes === undefined ? null : integer(data.waitTimeMinutes, 'waitTimeMinutes'),
          data.consultationDurationMinutes === undefined ? null : integer(data.consultationDurationMinutes, 'consultationDurationMinutes'),
        ],
      };
    }
    case 'lab.results.validated.v1': {
      assertKeys(data, ['sourceTestId', 'testType', 'specimenReceivedAt', 'validatedAt', 'isAbnormal']);
      const received = timestamp(data.specimenReceivedAt, 'specimenReceivedAt');
      const validated = timestamp(data.validatedAt, 'validatedAt');
      const tatMinutes = Math.round((validated.getTime() - received.getTime()) / 60000);
      if (tatMinutes < 0 || tatMinutes > 44640 || typeof data.isAbnormal !== 'boolean') {
        throw validationError('Lab timestamps or abnormal flag are invalid');
      }
      return {
        sql: `INSERT INTO daily_lab_facts
          (source_event_id, source_test_id, report_date, test_type, is_abnormal, tat_minutes)
          VALUES ($1, $2, $3, $4, $5, $6)`,
        values: [
          requiredText(data.sourceTestId, 'sourceTestId'),
          clinicDate(validated, timeZone),
          requiredText(data.testType, 'testType', 100),
          data.isAbnormal,
          tatMinutes,
        ],
      };
    }
    case 'medication.dispensed.v1':
      assertKeys(data, ['dispenseId', 'medicationCode', 'medicationName', 'quantity']);
      return {
        sql: `INSERT INTO daily_pharmacy_facts
          (source_event_id, source_dispense_id, report_date, medication_code, medication_name, quantity)
          VALUES ($1, $2, $3, $4, $5, $6)`,
        values: [
          requiredText(data.dispenseId, 'dispenseId'),
          reportDate,
          requiredText(data.medicationCode, 'medicationCode'),
          requiredText(data.medicationName, 'medicationName'),
          integer(data.quantity, 'quantity', { min: 1, max: 100000 }),
        ],
      };
    case 'payment.recorded.v1':
      assertKeys(data, ['paymentId', 'paidAt', 'amountXaf', 'paymentMethod']);
      if (typeof data.amountXaf !== 'string' || !/^[1-9]\d{0,17}$/.test(data.amountXaf)) {
        throw validationError('amountXaf must be a positive whole-XAF integer string');
      }
      return {
        sql: `INSERT INTO daily_revenue_facts
          (source_event_id, source_payment_id, report_date, payment_method, amount_xaf)
          VALUES ($1, $2, $3, $4, $5)`,
        values: [
          requiredText(data.paymentId, 'paymentId'),
          clinicDate(timestamp(data.paidAt, 'paidAt'), timeZone),
          enumValue(data.paymentMethod, PAYMENT_METHODS, 'paymentMethod'),
          data.amountXaf,
        ],
      };
    default:
      throw new AppError(422, 'ERR_VALIDATION', 'Event type is not supported');
  }
}

export async function consumeEvent(repository, input, timeZone) {
  const event = validateEnvelope(input);
  const projection = projectionFor(event, timeZone);
  const payloadHash = createHash('sha256').update(stableStringify(input)).digest('hex');
  return repository.projectEvent(event, payloadHash, {
    ...projection,
    producerService: EVENT_TYPES[event.eventType],
  });
}
