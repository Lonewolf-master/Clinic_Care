import { describe, expect, it, vi } from 'vitest';
import { buildTestApp } from '../helpers/build-test-app.js';
import { makeValidRegistration } from '../helpers/factories.js';
import { createOfflineRegistrationService } from '../../src/services/offlineRegistration.service.js';

const actor = { sub: '00000000-0000-4000-8000-000000000002', role: 'ADMIN' };
const offlineOperation = (overrides = {}) => ({
  idempotencyKey: 'key-coverage',
  provisionalPatientId: '00000000-0000-4000-8000-000000000023',
  createdAt: '2026-01-03T00:00:00.000Z',
  payload: makeValidRegistration({ firstName: 'Offline', phoneNumber: '621234567' }),
  ...overrides
});

describe('patient service edge cases', () => {
  it('handles duplicate decisions, all search modes, audit projections and lifecycle errors', async () => {
    const { deps } = await buildTestApp();
    const original = await deps.patientService.register(makeValidRegistration(), actor);
    const input = makeValidRegistration();
    await expect(deps.patientService.register(input, actor)).rejects.toMatchObject({ code: 'ERR_DUPLICATE_CANDIDATES' });
    await expect(deps.patientService.register({ ...input, duplicateResolution: { decision: 'MERGE' } }, actor))
      .rejects.toMatchObject({ code: 'ERR_NOT_IMPLEMENTED' });
    await expect(deps.patientService.register({ ...input, duplicateResolution: { decision: 'USE_EXISTING', existingPatientId: 'missing' } }, actor))
      .rejects.toMatchObject({ code: 'ERR_STALE_DUPLICATE_SELECTION', status: 409 });
    await expect(deps.patientService.register({ ...input, duplicateResolution: { decision: 'PROCEED_AS_NEW' } }, actor))
      .rejects.toMatchObject({ code: 'ERR_VALIDATION' });
    const selected = await deps.patientService.register({
      ...input, duplicateResolution: { decision: 'USE_EXISTING', existingPatientId: original.patient.patientId }
    }, actor);
    expect(selected.existing).toBe(true);
    const distinct = await deps.patientService.register({
      ...input, phoneNumber: '621234567',
      duplicateResolution: { decision: 'PROCEED_AS_NEW', confirmedDistinctPerson: true }
    }, actor);
    expect(distinct.existing).toBe(false);

    for (const q of ['CC-2026-000001-0', '12']) {
      await expect(deps.patientService.search({ q }, actor)).rejects.toMatchObject({
        code: q.length === 2 ? 'ERR_VALIDATION' : 'ERR_INVALID_CLINIC_ID_CHECK_DIGIT'
      });
    }
    await expect(deps.patientService.search({ q: original.patient.patientId }, { ...actor, role: 'CASHIER' }))
      .rejects.toMatchObject({ code: 'ERR_FORBIDDEN' });
    expect((await deps.patientService.search({ q: original.patient.patientId }, actor)).queryType).toBe('patientId');
    expect((await deps.patientService.search({ q: original.patient.clinicId }, actor)).queryType).toBe('clinicId');
    expect((await deps.patientService.search({ q: '671 234 567' }, actor)).queryType).toBe('phone');
    expect((await deps.patientService.search({ q: '01/01/1990' }, actor)).queryType).toBe('dob');
    expect(await deps.patientService.search({ q: 'Test Patient', page: '-2', pageSize: '999' }, actor))
      .toMatchObject({ queryType: 'name', page: 1, pageSize: 100 });
    expect((await deps.patientService.search({
      clinicId: original.patient.clinicId, phone: '+237671234567', dob: '1990-01-01', pageSize: '0'
    }, actor)).pageSize).toBe(20);
    for (const query of [
      { clinicId: 'bad' }, { clinicId: 'CC-2026-000001-0' },
      { phone: '771234567' }, { dob: '1990-02-31' }, {}
    ]) await expect(deps.patientService.search(query, actor)).rejects.toBeDefined();
    await expect(deps.patientService.get('missing', actor)).rejects.toMatchObject({ code: 'ERR_NOT_FOUND' });

    const updated = await deps.patientService.update(original.patient.patientId, { address: 'Synthetic address' }, actor);
    expect(updated.address).toBe('Synthetic address');
    expect(await deps.patientService.update(original.patient.patientId, { address: 'Synthetic address' }, actor)).toMatchObject({ address: 'Synthetic address' });
    await expect(deps.patientService.update('missing', { address: 'x' }, actor)).rejects.toMatchObject({ code: 'ERR_NOT_FOUND' });
    await expect(deps.patientService.deactivate(original.patient.patientId, { status: 'INACTIVE', deactivationReason: 'x' }, { ...actor, role: 'NURSE' }))
      .rejects.toMatchObject({ code: 'ERR_FORBIDDEN' });
    await expect(deps.patientService.deactivate('missing', { status: 'INACTIVE', deactivationReason: 'x' }, actor))
      .rejects.toMatchObject({ code: 'ERR_NOT_FOUND' });
    await deps.patientService.deactivate(original.patient.patientId, { status: 'DECEASED', deactivationReason: 'Synthetic reason' }, actor);
    await expect(deps.patientService.deactivate(original.patient.patientId, { status: 'INACTIVE', deactivationReason: 'x' }, actor))
      .rejects.toMatchObject({ code: 'ERR_ALREADY_INACTIVE' });
    expect((await deps.patientService.barcode(distinct.patient.patientId, actor)).barcode.format).toBe('CODE_128');
    expect(await deps.patientService.setPhoto(distinct.patient.patientId, '/photo', actor)).toMatchObject({ photoUrl: '/photo' });
    await expect(deps.patientService.setPhoto('missing', '/photo', actor)).rejects.toMatchObject({ code: 'ERR_NOT_FOUND' });
  });

  it('translates storage failures into the safe registration error', async () => {
    const { deps } = await buildTestApp({ memoryOptions: { failPatientInsert: () => true } });
    const logger = { error: vi.fn() };
    const { createPatientService } = await import('../../src/services/patient.service.js');
    const service = createPatientService({ models: deps.models, config: deps.config, clock: deps.clock, logger });
    await expect(service.register(makeValidRegistration(), actor)).rejects.toMatchObject({ code: 'ERR_ID_GENERATION_FAILED' });
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ errorCode: 'ERR_INTERNAL' }), 'Patient registration failed');
  });
});

describe('offline registration rejection paths', () => {
  it('validates batches, detects conflicts, replays within a batch and isolates unexpected failures', async () => {
    const { deps } = await buildTestApp();
    await expect(deps.offlineService.sync([], actor)).rejects.toMatchObject({ code: 'ERR_VALIDATION' });
    await expect(deps.offlineService.sync(Array.from({ length: 101 }, () => ({})), actor)).rejects.toMatchObject({ code: 'ERR_VALIDATION' });
    const invalid = await deps.offlineService.sync([{}], actor);
    expect(invalid.results['operation-0'].status).toBe('REJECTED');

    await deps.patientService.register(makeValidRegistration(), actor);
    const conflict = await deps.offlineService.sync([offlineOperation({
      idempotencyKey: 'duplicate-conflict',
      provisionalPatientId: '00000000-0000-4000-8000-000000000024',
      payload: makeValidRegistration()
    })], actor);
    expect(conflict.results['00000000-0000-4000-8000-000000000024'].status).toBe('CONFLICT');
    const rejected = await deps.offlineService.sync([offlineOperation({
      idempotencyKey: 'invalid-registration',
      provisionalPatientId: '00000000-0000-4000-8000-000000000025',
      payload: { firstName: 'Invalid' }
    })], actor);
    expect(rejected.results['00000000-0000-4000-8000-000000000025'].status).toBe('REJECTED');

    const repeated = offlineOperation({ idempotencyKey: 'same-key-in-batch' });
    const batch = await deps.offlineService.sync([
      repeated,
      { ...repeated, provisionalPatientId: '00000000-0000-4000-8000-000000000026' }
    ], actor);
    expect(batch.results['00000000-0000-4000-8000-000000000026'].replayed).toBe(true);

    const patientService = {
      register: vi.fn().mockRejectedValue(new Error('synthetic internal failure')),
      audit: vi.fn().mockResolvedValue(undefined)
    };
    const isolated = createOfflineRegistrationService({
      patientService, models: deps.models, clock: deps.clock
    });
    const unexpected = await isolated.sync([offlineOperation({
      idempotencyKey: 'unexpected-failure',
      provisionalPatientId: '00000000-0000-4000-8000-000000000027'
    })], actor);
    expect(unexpected.results['00000000-0000-4000-8000-000000000027'])
      .toMatchObject({ status: 'REJECTED', errors: [] });
    expect(patientService.audit).toHaveBeenCalledWith('OFFLINE_REGISTRATION', actor, null, { outcome: 'REJECTED' }, 'FAILURE');
  });
});
