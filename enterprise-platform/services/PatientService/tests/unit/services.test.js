// WHAT: Exercises duplicate, lifecycle, search, update, and offline service rules.
// COVERS: BR-PAT-03/04, CMP-PAT-005/007/009/012/020
// USES: in-memory test app and synthetic registration factory
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/build-test-app.js';
import { makeValidRegistration } from '../helpers/factories.js';

const actor = { sub: '00000000-0000-4000-8000-000000000002', role: 'ADMIN' };
describe('patient and offline services', () => {
  it('creates a patient and prevents duplicate registration unless resolved', async () => {
    const { deps } = await buildTestApp();
    const initial = await deps.patientService.register(makeValidRegistration(), actor);
    expect(initial.patient.clinicId).toMatch(/^CC-\d{4}-\d{6}-\d$/);
    await expect(deps.patientService.register(makeValidRegistration(), actor)).rejects.toMatchObject({ code: 'ERR_DUPLICATE_CANDIDATES' });
    const existing = await deps.patientService.register({ ...makeValidRegistration(), duplicateResolution: { decision: 'USE_EXISTING', existingPatientId: initial.patient.patientId } }, actor);
    expect(existing.existing).toBe(true);
    expect(deps.models.state.patients).toHaveLength(1);
  });
  it('rejects a stale existing-patient selection without inserting or publishing registration', async () => {
    const { deps } = await buildTestApp();
    const initial = await deps.patientService.register(makeValidRegistration(), actor);
    const outboxCount = deps.models.state.outbox.length;
    deps.models.patient.findDuplicates = async () => [];

    await expect(deps.patientService.register({
      ...makeValidRegistration(),
      duplicateResolution: {
        decision: 'USE_EXISTING',
        existingPatientId: initial.patient.patientId
      }
    }, actor)).rejects.toMatchObject({
      code: 'ERR_STALE_DUPLICATE_SELECTION',
      status: 409
    });

    expect(deps.models.state.patients).toHaveLength(1);
    expect(deps.models.state.outbox).toHaveLength(outboxCount);
  });
  it('records only changed values and does not permit physical deletion', async () => {
    const { deps } = await buildTestApp();
    const { patient } = await deps.patientService.register(makeValidRegistration(), actor);
    const updated = await deps.patientService.update(patient.patientId, { address: 'Test street' }, actor);
    expect(updated.address).toBe('Test street');
    expect(deps.models.state.history[0].newValues).toEqual({ address: 'Test street' });
    expect(deps.models.state.outbox.at(-1).payload.changedFields).toEqual(['address']);
    await expect(deps.patientService.deactivate(patient.patientId, { status: 'INACTIVE', deactivationReason: 'Test reason' }, { ...actor, role: 'NURSE' }))
      .rejects.toMatchObject({ code: 'ERR_FORBIDDEN' });
  });
  it('rejects invalid clinic identifiers and paginates valid searches', async () => {
    const { deps } = await buildTestApp();
    const { patient } = await deps.patientService.register(makeValidRegistration(), actor);
    const found = await deps.patientService.search({ clinicId: patient.clinicId, page: 1 }, actor);
    expect(found.rows).toHaveLength(1);
    await expect(deps.patientService.search({ clinicId: `${patient.clinicId.slice(0, -1)}0` }, actor))
      .rejects.toMatchObject({ code: 'ERR_INVALID_CLINIC_ID_CHECK_DIGIT' });
  });
  it('creates idempotent offline mappings without creating a second patient', async () => {
    const { deps } = await buildTestApp();
    const op = {
      idempotencyKey: 'sync-key-a', provisionalPatientId: '00000000-0000-4000-8000-000000000021',
      createdAt: '2026-01-02T00:00:00.000Z', payload: makeValidRegistration()
    };
    const first = await deps.offlineService.sync([op], actor);
    const replay = await deps.offlineService.sync([op], actor);
    expect(first.results[op.provisionalPatientId].status).toBe('ACCEPTED');
    expect(replay.results[op.provisionalPatientId].replayed).toBe(true);
    expect(deps.models.state.patients).toHaveLength(1);
  });
});
