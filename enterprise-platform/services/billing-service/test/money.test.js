import test from 'node:test';
import assert from 'node:assert/strict';
import { addXaf, multiplyXaf, parseXafAmount } from '../src/domain/money.js';
import { AppError } from '../src/domain/errors.js';

test('parses exact whole-XAF decimal strings without floating point', () => {
  assert.equal(parseXafAmount('9007199254740991').toString(), '9007199254740991');
  assert.equal(addXaf(800n, 250n), 1050n);
  assert.equal(multiplyXaf(1250n, 4), 5000n);
});

test('rejects fractional, numeric and out-of-range XAF input', () => {
  for (const value of ['1.5', '-1', '01', 100, '9223372036854775808']) {
    assert.throws(() => parseXafAmount(value), AppError);
  }
  assert.throws(() => parseXafAmount('0'), AppError);
  assert.throws(() => multiplyXaf(1n, 0), AppError);
});

test('allows zero only for tariff prices', () => {
  assert.equal(parseXafAmount('0', { allowZero: true }), 0n);
});
