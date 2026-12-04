import { badRequest, conflict, unprocessable } from './errors.js';
import { parseXafAmount } from './money.js';

export const PAYMENT_METHODS = Object.freeze([
  'CASH_XAF',
  'MTN_MOMO',
  'ORANGE_MONEY',
  'INSURANCE_CORPORATE',
]);
export const TARIFF_CATEGORIES = Object.freeze([
  'CONSULTATION',
  'LABORATORY',
  'PROCEDURE',
  'CONSUMABLE',
]);

const REFERENCE_REQUIRED_METHODS = new Set([
  'MTN_MOMO',
  'ORANGE_MONEY',
  'INSURANCE_CORPORATE',
]);

export function validatePaymentInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('A JSON payment object is required.');
  }

  const allowedFields = new Set(['amountXaf', 'paymentMethod', 'externalRef']);
  const unknownFields = Object.keys(body).filter((key) => !allowedFields.has(key));
  if (unknownFields.length) {
    throw badRequest('The request contains unsupported fields.', { fields: unknownFields });
  }

  if (typeof body.amountXaf === 'string' && /^-[0-9]+$/.test(body.amountXaf)) {
    throw unprocessable('Payment amount must be greater than zero.', { field: 'amountXaf' });
  }
  const amountXaf = parseXafAmount(body.amountXaf, { allowZero: true });
  if (amountXaf === 0n) {
    throw unprocessable('Payment amount must be greater than zero.', { field: 'amountXaf' });
  }
  if (!PAYMENT_METHODS.includes(body.paymentMethod)) {
    throw unprocessable('paymentMethod is not supported.', { field: 'paymentMethod' });
  }
  if (body.paymentMethod === 'INSURANCE_CORPORATE') {
    throw conflict('Insurance/Corporate settlement is unavailable until payer and reconciliation policy is approved.');
  }

  if (body.externalRef !== undefined && typeof body.externalRef !== 'string') {
    throw badRequest('externalRef must be a string.', { field: 'externalRef' });
  }
  const externalRef = body.externalRef?.trim() || '';
  if (REFERENCE_REQUIRED_METHODS.has(body.paymentMethod) && !externalRef) {
    throw unprocessable('externalRef is required for this payment method.', { field: 'externalRef' });
  }
  if (externalRef.length > 100) {
    throw badRequest('externalRef must not exceed 100 characters.', { field: 'externalRef' });
  }
  if (!REFERENCE_REQUIRED_METHODS.has(body.paymentMethod) && body.externalRef !== undefined) {
    throw unprocessable('externalRef is only accepted for reference-based payment methods.', { field: 'externalRef' });
  }

  return Object.freeze({
    amountXaf,
    paymentMethod: body.paymentMethod,
    externalRef: externalRef || null,
  });
}

export function validateTariffCreateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('A JSON service tariff object is required.');
  }
  const allowedFields = new Set(['serviceCode', 'category', 'nameEn', 'nameFr', 'unitPriceXaf']);
  const unknownFields = Object.keys(body).filter((key) => !allowedFields.has(key));
  if (unknownFields.length) {
    throw badRequest('The request contains unsupported fields.', { fields: unknownFields });
  }
  if (typeof body.serviceCode !== 'string' || !/^[A-Za-z0-9._-]{1,80}$/.test(body.serviceCode)) {
    throw badRequest('serviceCode must be 1-80 permitted characters.', { field: 'serviceCode' });
  }
  if (!TARIFF_CATEGORIES.includes(body.category)) {
    throw badRequest('category is not supported by the ServiceTariff catalogue.', { field: 'category' });
  }
  for (const field of ['nameEn', 'nameFr']) {
    if (typeof body[field] !== 'string' || !body[field].trim() || body[field].trim().length > 250) {
      throw badRequest(`${field} must contain 1-250 characters.`, { field });
    }
  }
  const unitPriceXaf = parseXafAmount(body.unitPriceXaf, { allowZero: true });
  return Object.freeze({
    serviceCode: body.serviceCode,
    category: body.category,
    nameEn: body.nameEn.trim(),
    nameFr: body.nameFr.trim(),
    unitPriceXaf,
  });
}

export function validateTariffUpdateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('A JSON tariff update object is required.');
  }
  const allowedFields = new Set(['nameEn', 'nameFr', 'unitPriceXaf', 'isActive', 'reason']);
  const unknownFields = Object.keys(body).filter((key) => !allowedFields.has(key));
  if (unknownFields.length) {
    throw badRequest('The request contains unsupported fields.', { fields: unknownFields });
  }
  const changes = {};
  for (const field of ['nameEn', 'nameFr']) {
    if (body[field] !== undefined) {
      if (typeof body[field] !== 'string' || !body[field].trim() || body[field].trim().length > 250) {
        throw badRequest(`${field} must contain 1-250 characters.`, { field });
      }
      changes[field] = body[field].trim();
    }
  }
  if (body.unitPriceXaf !== undefined) {
    changes.unitPriceXaf = parseXafAmount(body.unitPriceXaf, { allowZero: true });
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') {
      throw badRequest('isActive must be a boolean.', { field: 'isActive' });
    }
    changes.isActive = body.isActive;
  }
  if (Object.keys(changes).length === 0) {
    throw badRequest('At least one tariff field must be updated.');
  }
  if (typeof body.reason !== 'string' || !body.reason.trim() || body.reason.trim().length > 250) {
    throw badRequest('reason must contain 1-250 characters for the audit record.', { field: 'reason' });
  }
  return Object.freeze({ ...changes, reason: body.reason.trim() });
}

export function validateManualLineInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('A JSON invoice item object is required.');
  }
  const allowedFields = new Set(['serviceCode', 'quantity']);
  const unknownFields = Object.keys(body).filter((key) => !allowedFields.has(key));
  if (unknownFields.length) {
    throw badRequest('The request contains unsupported fields.', { fields: unknownFields });
  }
  if (typeof body.serviceCode !== 'string' || !/^[A-Za-z0-9._-]{1,80}$/.test(body.serviceCode)) {
    throw badRequest('serviceCode must be 1-80 permitted characters.', { field: 'serviceCode' });
  }
  if (!Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > 2147483647) {
    throw badRequest('quantity must be an integer from 1 to 2147483647.', { field: 'quantity' });
  }
  return Object.freeze({ serviceCode: body.serviceCode, quantity: body.quantity });
}

export function assertInvoiceCanAcceptManualLine(invoice) {
  if (invoice.status !== 'UNPAID' || BigInt(invoice.amountPaidXaf) !== 0n) {
    throw conflict('Invoice line items are locked after the first payment.');
  }
}

export function validateIdempotencyKey(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(value)) {
    throw badRequest('A valid Idempotency-Key header is required.');
  }
  return value;
}

export function validatePagination(query) {
  const limit = query.limit === undefined ? 25 : Number(query.limit);
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw badRequest('limit must be an integer from 1 to 100.', { field: 'limit' });
  }
  if (!Number.isInteger(offset) || offset < 0 || offset > 100000) {
    throw badRequest('offset must be a non-negative integer no greater than 100000.', { field: 'offset' });
  }
  return { limit, offset };
}

export function validateTariffFilters(query) {
  const { limit, offset } = validatePagination(query);
  if (query.category !== undefined && !TARIFF_CATEGORIES.includes(query.category)) {
    throw badRequest('category is not supported by the ServiceTariff catalogue.', { field: 'category' });
  }
  let isActive = true;
  if (query.isActive !== undefined) {
    if (query.isActive !== 'true' && query.isActive !== 'false') {
      throw badRequest('isActive must be true or false.', { field: 'isActive' });
    }
    isActive = query.isActive === 'true';
  }
  return { category: query.category, isActive, limit, offset };
}
