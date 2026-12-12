// WHAT: Verifies least-privilege history aggregation and outbox retries.
// COVERS: CMP-PAT-019, transactional event delivery and dead-letter handling
// USES: history and outbox service factories
import { describe, expect, it } from 'vitest';
import { createHistoryService } from '../../src/services/history.service.js';
import { createOutboxPublisher } from '../../src/events/outbox-publisher.js';
import { createMemoryModels } from '../../src/models/memory/memory-models.js';
import { buildTestApp } from '../helpers/build-test-app.js';

describe('history and outbox services', () => {
  it('limits cashier history to payments and reports failed categories', async () => {
    const { deps } = await buildTestApp();
    const { patient } = await deps.patientService.register({
      firstName: 'Test', lastName: 'History', dateOfBirth: '1990-01-01', sex: 'OTHER',
      phoneNumber: '671234567', nextOfKinName: 'Test Kin', nextOfKinPhone: '221234567',
      villageNeighbourhood: 'Test Quarter'
    }, { sub: '00000000-0000-4000-8000-000000000002', role: 'ADMIN' });
    const history = createHistoryService({
      patientService: deps.patientService,
      historyProvider: { async getHistory(_id, category) { if (category === 'LAB_RESULT') return null; return [{ id: 'item', category, occurredAt: '2026-01-01T00:00:00Z', summary: 'Synthetic item' }]; } }
    });
    await expect(history.get(patient.patientId, {}, { role: 'ADMIN' })).rejects.toMatchObject({ code: 'ERR_FORBIDDEN' });
    await expect(history.get(patient.patientId, { category: 'ENCOUNTER' }, { role: 'CASHIER' })).rejects.toMatchObject({ code: 'ERR_FORBIDDEN' });
    await expect(history.get(patient.patientId, {}, { role: 'DOCTOR' })).resolves.toMatchObject({ unavailableCategories: ['LAB_RESULT'] });
  });

  it('surfaces unexpected history-provider failures instead of treating them as empty history', async () => {
    const { deps } = await buildTestApp();
    const history = createHistoryService({
      patientService: { async get() { return {}; }, async audit() {} },
      historyProvider: { async getHistory() { throw new Error('provider failure'); } },
    });
    await expect(history.get('patient-id', {}, { role: 'DOCTOR' })).rejects.toThrow('provider failure');
  });

  it('marks events without an approved consumer UNROUTED rather than PUBLISHED', async () => {
    const models = createMemoryModels();
    const eventId = '00000000-0000-4000-8000-000000000011';
    await models.outboxEvent.insert({ eventId, eventName: 'patient.registered', payload: { eventId, eventName: 'patient.registered' } });
    const publisher = createOutboxPublisher({
      outboxEvent: models.outboxEvent,
      eventPublisher: { async publish() { return { delivered: false, reason: 'NO_CONSUMER' }; } },
      config: { outboxMaxAttempts: 2, outboxPollMs: 1000 },
      logger: { error() {}, warn() {} },
    });
    await publisher.drain();
    expect(models.state.outbox[0]).toMatchObject({ status: 'UNROUTED', lastError: 'NO_CONSUMER' });
    expect(await models.outboxEvent.pending()).toHaveLength(0);
  });
  it('publishes pending events and dead-letters a repeatedly failing event', async () => {
    const models = createMemoryModels();
    await models.outboxEvent.insert({ eventId: '00000000-0000-4000-8000-000000000010', eventName: 'patient.registered', payload: { eventId: '00000000-0000-4000-8000-000000000010' } });
    let attempts = 0;
    const publisher = createOutboxPublisher({
      outboxEvent: models.outboxEvent, eventPublisher: { async publish() { attempts += 1; throw new Error('safe failure'); } },
      config: { outboxMaxAttempts: 2, outboxPollMs: 1000 }, logger: { error() {} }
    });
    await publisher.drain();
    await publisher.drain();
    expect(attempts).toBe(2);
    expect(models.state.outbox[0].status).toBe('DEAD');
  });
});
