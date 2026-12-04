import { badRequest, conflict } from '../domain/errors.js';
import { validateIdempotencyKey } from '../domain/billing.rules.js';
import { parseXafAmount } from '../domain/money.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVENT_ID_PATTERN = UUID_PATTERN;
const EVENT_TYPES = new Set([
  'consultation.completed.v1',
  'lab.results.validated.v1',
  'medication.dispensed.v1',
]);
const SERVICE_CODE_PATTERN = /^[A-Za-z0-9._-]{1,80}$/;

function validateBillableEvent(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    throw badRequest('A domain event object is required.');
  }
  if (!EVENT_ID_PATTERN.test(event.eventId || '') || !EVENT_TYPES.has(event.type)) {
    throw badRequest('The event ID or versioned event type is invalid.');
  }
  if (typeof event.occurredAt !== 'string' || Number.isNaN(Date.parse(event.occurredAt))) {
    throw badRequest('The event must include an ISO 8601 occurredAt timestamp.');
  }
  if (typeof event.correlationId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(event.correlationId)) {
    throw badRequest('The event must include a valid correlationId.');
  }

  const { data } = event;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw badRequest('The event data object is required.');
  }
  const allowedFields = new Set(['patientId', 'encounterId', 'sourceEntityId', 'serviceCode', 'quantity']);
  if (Object.keys(data).some((field) => !allowedFields.has(field))) {
    throw badRequest('The event data contains unsupported fields.');
  }
  if (!UUID_PATTERN.test(data.patientId || '') || !UUID_PATTERN.test(data.encounterId || '')) {
    throw badRequest('patientId and encounterId must be UUIDs.');
  }
  if (typeof data.sourceEntityId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(data.sourceEntityId)) {
    throw badRequest('sourceEntityId must be a non-empty source record identifier.');
  }
  if (typeof data.serviceCode !== 'string' || !SERVICE_CODE_PATTERN.test(data.serviceCode)) {
    throw badRequest('serviceCode is invalid.');
  }
  if (!Number.isInteger(data.quantity) || data.quantity < 1 || data.quantity > 2147483647) {
    throw badRequest('quantity must be an integer from 1 to 2147483647.');
  }
}

export class BillingService {
  constructor(repository) {
    this.repository = repository;
  }

  async addManualItem(input) {
    validateIdempotencyKey(input.idempotencyKey);
    return this.repository.addManualItem(input);
  }

  async recordPayment(input) {
    parseXafAmount(input.amountXaf.toString());
    validateIdempotencyKey(input.idempotencyKey);
    return this.repository.recordPayment(input);
  }

  async consumeBillableEvent(event) {
    validateBillableEvent(event);
    if (event.type === 'medication.dispensed.v1') {
      throw conflict('Medication pricing source and tariff mapping require Product Owner approval.');
    }
    return this.repository.addBillableEvent(event);
  }
}
