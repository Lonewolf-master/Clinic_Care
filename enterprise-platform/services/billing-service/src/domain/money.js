import { badRequest } from './errors.js';

const POSTGRES_BIGINT_MAX = 9223372036854775807n;
const XAF_PATTERN = /^(0|[1-9][0-9]*)$/;

export function parseXafAmount(value, { allowZero = false } = {}) {
  if (typeof value !== 'string' || !XAF_PATTERN.test(value)) {
    throw badRequest('XAF amounts must be whole-number decimal strings.');
  }
  if (value.length > 19) {
    throw badRequest('XAF amount is outside the supported range.');
  }

  const amount = BigInt(value);
  if ((!allowZero && amount === 0n) || amount > POSTGRES_BIGINT_MAX) {
    throw badRequest('XAF amount is outside the supported range.');
  }

  return amount;
}

export function addXaf(left, right) {
  const total = left + right;
  if (total > POSTGRES_BIGINT_MAX) {
    throw badRequest('The resulting XAF total exceeds the supported range.');
  }
  return total;
}

export function multiplyXaf(unitPrice, quantity) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2147483647) {
    throw badRequest('Quantity must be a positive integer.');
  }

  const total = unitPrice * BigInt(quantity);
  if (total > POSTGRES_BIGINT_MAX) {
    throw badRequest('The resulting XAF line total exceeds the supported range.');
  }
  return total;
}
