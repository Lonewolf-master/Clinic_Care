import { AppError } from '../utils/errors.js';

const validationError = (message) => new AppError(422, 'ERR_VALIDATION', message);

/**
 * Event names accepted in the producers' outbox envelope. Acceptance alone does
 * not imply the producer is configured or that a notification is dispatched.
 */
export const SUPPORTED_EVENT_TYPES = Object.freeze([
  'lab.result.validated.v1',
  'pharmacy.drug.dispensed.v1',
  'pharmacy.stock.low.v1',
  'appointment.booked',
  'appointment.rescheduled',
  'appointment.cancelled',
  'appointment.reminder_due',
  'queue.called',
]);

const SAFE_ID = /^[A-Za-z0-9._:@+-]{1,128}$/;

function isoTimestamp(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/.test(value)
    && Number.isFinite(Date.parse(value));
}

/** Validates an inbound event envelope; `data` is checked to be an object but never kept. */
export function validateInboundEvent(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw validationError('Event must be a JSON object');
  const { eventId, eventType, timestamp, source, correlationId, data } = body;
  if (typeof eventId !== 'string' || !SAFE_ID.test(eventId)) throw validationError('eventId is invalid');
  if (!SUPPORTED_EVENT_TYPES.includes(eventType)) throw validationError('eventType is not supported');
  if (!isoTimestamp(timestamp)) throw validationError('timestamp must be an ISO 8601 timestamp with timezone');
  if (typeof source !== 'string' || !SAFE_ID.test(source) || source.length > 64) throw validationError('source is invalid');
  if (correlationId != null && (typeof correlationId !== 'string' || !SAFE_ID.test(correlationId))) {
    throw validationError('correlationId is invalid');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw validationError('data must be an object');
  return {
    eventId,
    eventType,
    occurredAt: new Date(timestamp).toISOString(),
    source,
    correlationId: correlationId ?? null,
  };
}
