import { AppError, validationError } from '../utils/errors.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_ID = /^[A-Za-z0-9._:@+-]{1,120}$/;
const VALID_ROLES = new Set(['Admin', 'Doctor', 'Nurse', 'Pharmacist', 'Lab Technician', 'Receptionist']);
const TEMPLATE_VARIABLES = new Set(['clinicName', 'appointmentDate', 'appointmentTime', 'department']);
export const TEMPLATE_VARIABLES_BY_CODE = Object.freeze({
  APPT_REMINDER_24H: new Set(['clinicName', 'appointmentDate', 'appointmentTime', 'department']),
  LAB_READY_GENERIC: new Set(['clinicName']),
});
export const SMS_TEMPLATE_CODES = Object.freeze(Object.keys(TEMPLATE_VARIABLES_BY_CODE));
export const SMS_STATUSES = Object.freeze([
  'QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'FAILED_PERMANENT', 'SKIPPED_OPT_OUT',
]);

export function requiredText(value, label, max = 160) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) {
    throw validationError(`${label} is invalid`);
  }
  return value.trim();
}

export function safeIdentifier(value, label) {
  if (typeof value !== 'string' || !SAFE_ID.test(value)) {
    throw validationError(`${label} is invalid`);
  }
  return value;
}

export function isCameroonMobile(value) {
  return typeof value === 'string' && /^\+2376\d{8}$/.test(value);
}

function timestamp(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(value)
    || !/(?:Z|[+-]\d\d:\d\d)$/.test(value) || !Number.isFinite(Date.parse(value))
    || new Date(value).toISOString() !== new Date(Date.parse(value)).toISOString()) {
    throw validationError(`${label} must be an ISO 8601 timestamp with timezone`);
  }
  return new Date(value);
}

function assertKeys(value, required, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw validationError('Event data must be an object');
  }
  const allowed = new Set([...required, ...optional]);
  if (required.some((key) => value[key] === undefined)
    || Object.keys(value).some((key) => !allowed.has(key))) {
    throw validationError('Event data does not match the proposed versioned contract');
  }
}

function smsForOptIn(data, { templateCode, recipientId, availableAt = null }) {
  if (data.smsOptIn !== true) {
    return {
      channel: 'SMS',
      recipientType: 'PATIENT',
      recipientId,
      language: data.preferredLanguage === 'EN' ? 'EN' : 'FR',
      priority: 'NORMAL',
      templateCode,
      templateVariables: {},
      status: 'SKIPPED_OPT_OUT',
      errorCode: null,
      availableAt,
    };
  }

  const language = data.preferredLanguage;
  if (!['EN', 'FR'].includes(language)) {
    return {
      channel: 'SMS',
      recipientType: 'PATIENT',
      recipientId,
      language: 'FR',
      priority: 'NORMAL',
      templateCode,
      templateVariables: {},
      status: 'FAILED_PERMANENT',
      errorCode: 'INVALID_LANGUAGE',
      availableAt,
    };
  }

  if (!isCameroonMobile(data.recipientPhone)) {
    return {
      channel: 'SMS',
      recipientType: 'PATIENT',
      recipientId,
      language,
      priority: 'NORMAL',
      templateCode,
      templateVariables: {},
      status: 'FAILED_PERMANENT',
      errorCode: 'INVALID_PHONE',
      availableAt,
    };
  }

  return {
    channel: 'SMS',
    recipientType: 'PATIENT',
    recipientId,
    recipientPhone: data.recipientPhone,
    language,
    priority: 'NORMAL',
    templateCode,
    templateVariables: {},
    status: 'QUEUED',
    errorCode: null,
    availableAt,
  };
}

function validateAppointment(event, data, config) {
  assertKeys(data, ['appointmentId', 'scheduledAt', 'department', 'smsOptIn', 'preferredLanguage'], ['recipientPhone']);
  const scheduledAt = timestamp(data.scheduledAt, 'scheduledAt');
  if (typeof data.smsOptIn !== 'boolean') throw validationError('smsOptIn must be a boolean');
  const department = requiredText(data.department, 'department', 80);
  const dueAt = new Date(scheduledAt.getTime() - config.appointmentReminderHours * 60 * 60 * 1000);
  const availableAt = new Date(Math.max(Date.now(), dueAt.getTime()));
  const message = smsForOptIn({
    smsOptIn: data.smsOptIn,
    recipientPhone: data.recipientPhone,
    preferredLanguage: data.preferredLanguage,
  }, {
    templateCode: 'APPT_REMINDER_24H',
    recipientId: event.eventId,
    availableAt,
  });
  const localDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Douala',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(scheduledAt);
  const localTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Douala',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(scheduledAt);
  message.templateVariables = {
    clinicName: config.clinicName,
    appointmentDate: localDate,
    appointmentTime: localTime,
    department,
  };
  return [message];
}

function validateLab(data) {
  assertKeys(data, ['doctorId', 'encounterId', 'labId'], [
    'smsOptIn', 'recipientPhone', 'preferredLanguage',
  ]);
  const doctorId = safeIdentifier(data.doctorId, 'doctorId');
  const encounterId = safeIdentifier(data.encounterId, 'encounterId');
  const labId = safeIdentifier(data.labId, 'labId');
  const messages = [{
    channel: 'IN_APP',
    recipientType: 'STAFF_USER',
    recipientId: doctorId,
    language: 'EN',
    priority: 'HIGH',
    title: 'Laboratory results ready',
    body: 'Validated laboratory results are ready for review.',
    deepLinkUrl: `/encounters/${encodeURIComponent(encounterId)}/labs/${encodeURIComponent(labId)}`,
    status: 'UNREAD',
  }];
  if (data.smsOptIn !== undefined) {
    if (typeof data.smsOptIn !== 'boolean') throw validationError('smsOptIn must be a boolean');
    messages.push(smsForOptIn(data, {
      templateCode: 'LAB_READY_GENERIC',
      recipientId: 'patient',
    }));
  }
  return messages;
}

function validateInventory(data) {
  assertKeys(data, ['alertType', 'severity', 'inventoryItemId']);
  const alertType = data.alertType;
  const severity = data.severity;
  if (!['LOW_STOCK', 'NEAR_EXPIRY'].includes(alertType)
    || !['WARNING', 'CRITICAL'].includes(severity)) {
    throw validationError('Inventory alert type or severity is unsupported');
  }
  const itemId = encodeURIComponent(safeIdentifier(data.inventoryItemId, 'inventoryItemId'));
  const title = alertType === 'LOW_STOCK' ? 'Low stock alert' : 'Near-expiry stock alert';
  const body = alertType === 'LOW_STOCK'
    ? 'Pharmacy stock requires review.'
    : 'Pharmacy stock approaching expiry requires review.';
  return ['Pharmacist', 'Admin'].map((role) => ({
    channel: 'IN_APP',
    recipientType: 'STAFF_ROLE',
    recipientId: role,
    language: 'EN',
    priority: severity,
    title,
    body,
    deepLinkUrl: `/pharmacy/inventory/${itemId}`,
    status: 'UNREAD',
  }));
}

function validateSyncConflict(data) {
  assertKeys(data, ['conflictId']);
  const conflictId = encodeURIComponent(safeIdentifier(data.conflictId, 'conflictId'));
  return [{
    channel: 'IN_APP',
    recipientType: 'STAFF_ROLE',
    recipientId: 'Admin',
    language: 'EN',
    priority: 'WARNING',
    title: 'Offline synchronization conflict',
    body: 'An offline synchronization conflict requires review.',
    deepLinkUrl: `/admin/sync-conflicts/${conflictId}`,
    status: 'UNREAD',
  }];
}

const EVENT_TYPES = Object.freeze({
  'lab.results.validated.v1': { producer: 'laboratory-service', map: validateLab },
  'inventory.alert.triggered.v1': { producer: 'pharmacy-service', map: validateInventory },
  'appointment.scheduled.v1': { producer: 'appointment-service', map: validateAppointment },
  'sync.conflict.detected.v1': { producer: 'sync-service', map: validateSyncConflict },
});

export function validateDomainEvent(input, config) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw validationError('Event must be an object');
  }
  const expected = new Set(['eventId', 'eventType', 'occurredAt', 'correlationId', 'data']);
  if (Object.keys(input).some((key) => !expected.has(key))
    || [...expected].some((key) => input[key] === undefined)) {
    throw validationError('Event envelope does not match the proposed versioned contract');
  }
  if (typeof input.eventId !== 'string' || !UUID.test(input.eventId)) {
    throw validationError('eventId must be a UUID');
  }
  if (!Object.hasOwn(EVENT_TYPES, input.eventType)) {
    throw new AppError(422, 'ERR_VALIDATION', 'Event type is not supported');
  }
  const occurredAt = timestamp(input.occurredAt, 'occurredAt');
  const correlationId = requiredText(input.correlationId, 'correlationId', 128);
  if (!/^[A-Za-z0-9._:-]+$/.test(correlationId)) {
    throw validationError('correlationId contains unsupported characters');
  }
  const messages = EVENT_TYPES[input.eventType].map(input.data, config);
  return {
    eventId: input.eventId,
    eventType: input.eventType,
    producer: EVENT_TYPES[input.eventType].producer,
    occurredAt,
    correlationId,
    messages,
  };
}

export function validateTemplateBody(value, templateCode) {
  if (!SMS_TEMPLATE_CODES.includes(templateCode)) {
    throw validationError('templateCode is unsupported');
  }
  const body = requiredText(value, 'body', 160);
  const placeholders = [...body.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]);
  if (/[{}]/.test(body.replace(/\{[^{}]+\}/g, ''))
    || placeholders.some((name) => !TEMPLATE_VARIABLES.has(name)
      || !TEMPLATE_VARIABLES_BY_CODE[templateCode].has(name))) {
    throw new AppError(422, 'ERR_VALIDATION', 'Template contains an unsupported variable');
  }
  return body;
}

export function validateTemplateSet(templates) {
  if (!Array.isArray(templates) || templates.length !== SMS_TEMPLATE_CODES.length * 2) {
    throw validationError('Exactly one EN and FR template for each supported templateCode is required');
  }
  const seen = new Set();
  return templates.map((template) => {
    if (!template || typeof template !== 'object' || Array.isArray(template)
      || Object.keys(template).some((key) => !['templateCode', 'language', 'body'].includes(key))
      || !SMS_TEMPLATE_CODES.includes(template.templateCode)
      || !['EN', 'FR'].includes(template.language)) {
      throw validationError('Template entry is invalid');
    }
    const key = `${template.templateCode}:${template.language}`;
    if (seen.has(key)) throw validationError('Template entries must be unique');
    seen.add(key);
    return {
      templateCode: template.templateCode,
      language: template.language,
      body: validateTemplateBody(template.body, template.templateCode),
    };
  });
}

export function validateListQuery(query) {
  const allowed = new Set(['unreadOnly', 'limit', 'cursor']);
  if (Object.keys(query).some((key) => !allowed.has(key))) throw validationError('Unexpected query parameter');
  let unreadOnly = false;
  if (query.unreadOnly !== undefined) {
    if (!['true', 'false'].includes(query.unreadOnly)) throw validationError('unreadOnly must be true or false');
    unreadOnly = query.unreadOnly === 'true';
  }
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw validationError('limit must be between 1 and 100');
  let cursor = null;
  if (query.cursor !== undefined) {
    try {
      cursor = Buffer.from(query.cursor, 'base64url').toString('utf8');
    } catch {
      throw validationError('cursor is invalid');
    }
    const [createdAt, id] = cursor.split('|');
    if (cursor.length > 256 || !createdAt || !Number.isFinite(Date.parse(createdAt)) || !UUID.test(id)) {
      throw validationError('cursor is invalid');
    }
  }
  return { unreadOnly, limit, cursor };
}
