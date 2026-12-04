import test from 'node:test';
import assert from 'node:assert/strict';
import { BillingService } from '../src/services/billing.service.js';
import { AppError } from '../src/domain/errors.js';

const event = {
  eventId: '5966f6b3-314f-4fa9-8c6b-ec3af6274bd1',
  type: 'consultation.completed.v1',
  occurredAt: '2026-12-04T10:00:00.000Z',
  correlationId: 'request-12345678',
  data: {
    patientId: '809f0c49-67c4-48b0-8d91-5f5ca45ef0aa',
    encounterId: '7df7ceea-e702-4ea6-9d22-23e693c312d5',
    sourceEntityId: 'encounter-0001',
    serviceCode: 'CONSULTATION-GENERAL',
    quantity: 1,
  },
};

test('passes validated billable event data to the repository', async () => {
  let received;
  const service = new BillingService({
    addBillableEvent: async (value) => {
      received = value;
      return { idempotentReplay: false };
    },
  });
  const result = await service.consumeBillableEvent(event);
  assert.equal(received, event);
  assert.equal(result.idempotentReplay, false);
});

test('rejects medication event pricing until the tariff decision is approved', async () => {
  const service = new BillingService({ addBillableEvent: async () => assert.fail('must not dispatch') });
  await assert.rejects(
    service.consumeBillableEvent({ ...event, type: 'medication.dispensed.v1' }),
    (error) => error instanceof AppError && error.status === 409,
  );
});

test('rejects malformed or unsupported event contracts before persistence', async () => {
  const service = new BillingService({ addBillableEvent: async () => assert.fail('must not dispatch') });
  await assert.rejects(
    service.consumeBillableEvent({ ...event, data: { ...event.data, quantity: 0 } }),
    (error) => error instanceof AppError && error.status === 400,
  );
});
