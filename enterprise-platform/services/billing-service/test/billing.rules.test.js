import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertInvoiceCanAcceptManualLine,
  validateIdempotencyKey,
  validateManualLineInput,
  validatePagination,
  validatePaymentInput,
  validateTariffCreateInput,
  validateTariffFilters,
  validateTariffUpdateInput,
} from '../src/domain/billing.rules.js';
import { AppError } from '../src/domain/errors.js';

test('requires a valid Mobile Money transaction reference', () => {
  assert.throws(
    () => validatePaymentInput({ amountXaf: '1000', paymentMethod: 'MTN_MOMO' }),
    (error) => error instanceof AppError && error.status === 422,
  );
  assert.deepEqual(validatePaymentInput({
    amountXaf: '1000',
    paymentMethod: 'MTN_MOMO',
    externalRef: 'SYNTHETIC-REF-01',
  }), {
    amountXaf: 1000n,
    paymentMethod: 'MTN_MOMO',
    externalRef: 'SYNTHETIC-REF-01',
  });
});

test('rejects zero payments and blocks insurer settlement pending policy approval', () => {
  assert.throws(
    () => validatePaymentInput({ amountXaf: '0', paymentMethod: 'CASH_XAF' }),
    (error) => error instanceof AppError && error.status === 422,
  );
  assert.throws(
    () => validatePaymentInput({ amountXaf: '-1', paymentMethod: 'CASH_XAF' }),
    (error) => error instanceof AppError && error.status === 422,
  );
  assert.throws(
    () => validatePaymentInput({
      amountXaf: '1000',
      paymentMethod: 'INSURANCE_CORPORATE',
      externalRef: 'SYNTHETIC-REF-01',
    }),
    (error) => error instanceof AppError && error.status === 409,
  );
  assert.throws(
    () => validatePaymentInput({ amountXaf: '1000', paymentMethod: 'CASH_XAF', externalRef: 123 }),
    (error) => error instanceof AppError && error.status === 400,
  );
  assert.throws(
    () => validatePaymentInput({ amountXaf: '1000', paymentMethod: 'CASH_XAF', externalRef: '' }),
    (error) => error instanceof AppError && error.status === 422,
  );
});

test('rejects client-supplied prices and malformed invoice items', () => {
  assert.throws(
    () => validateManualLineInput({ serviceCode: 'CONSULT-01', quantity: 1, unitPriceXaf: '1' }),
    AppError,
  );
  assert.deepEqual(validateManualLineInput({ serviceCode: 'CONSULT-01', quantity: 2 }), {
    serviceCode: 'CONSULT-01',
    quantity: 2,
  });
});

test('requires idempotency and applies bounded pagination', () => {
  assert.throws(() => validateIdempotencyKey('x'), AppError);
  assert.equal(validateIdempotencyKey('request-key-0001'), 'request-key-0001');
  assert.deepEqual(validatePagination({ limit: '50', offset: '20' }), { limit: 50, offset: 20 });
  assert.throws(() => validatePagination({ limit: '1000' }), AppError);
});

test('prevents adding items after the first payment', () => {
  assert.throws(() => assertInvoiceCanAcceptManualLine({
    status: 'PARTIALLY_PAID',
    amountPaidXaf: '100',
  }), (error) => error instanceof AppError && error.status === 409);
});

test('validates tariff creation, active filters, and audited updates', () => {
  assert.deepEqual(validateTariffCreateInput({
    serviceCode: 'CONSULT-01',
    category: 'CONSULTATION',
    nameEn: 'General consultation',
    nameFr: 'Consultation générale',
    unitPriceXaf: '7500',
  }), {
    serviceCode: 'CONSULT-01',
    category: 'CONSULTATION',
    nameEn: 'General consultation',
    nameFr: 'Consultation générale',
    unitPriceXaf: 7500n,
  });
  assert.deepEqual(validateTariffFilters({ category: 'LABORATORY', isActive: 'false' }), {
    category: 'LABORATORY',
    isActive: false,
    limit: 25,
    offset: 0,
  });
  assert.deepEqual(validateTariffUpdateInput({
    unitPriceXaf: '8000',
    isActive: false,
    reason: 'Annual tariff review',
  }), {
    unitPriceXaf: 8000n,
    isActive: false,
    reason: 'Annual tariff review',
  });
  assert.throws(() => validateTariffUpdateInput({ isActive: false }), AppError);
});
