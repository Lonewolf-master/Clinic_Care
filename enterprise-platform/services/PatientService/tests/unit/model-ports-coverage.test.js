import { describe, expect, it, vi } from 'vitest';
import { createModels } from '../../src/models/index.js';

describe('database model ports', () => {
  it('executes model operations, optional branches and transaction callbacks through a query port', async () => {
    let counterCalls = 0;
    const account = { accountId: 'account-id', patientId: 'patient-id', phoneNumber: '671234567' };
    const query = vi.fn(async (sql) => {
      if (sql.includes('clinic_id_counters')) {
        counterCalls += 1;
        return { rows: [{ last_value: counterCalls === 1 ? 1 : 1000000 }] };
      }
      if (sql.includes('patient_portal_accounts') && sql.startsWith('SELECT')) return { rows: [account] };
      if (sql.includes('FOR UPDATE SKIP LOCKED')) return { rows: [{ eventId: 'event-1', attempts: 0, payload: {} }] };
      if (sql.includes('count(*)')) return { rows: [{ total: 0 }] };
      return { rows: [] };
    });
    const db = { query, async withTransaction(work) { return work(this); } };
    const models = createModels(db);

    await models.patient.insert({ patientId: 'patient-id', firstName: 'Test', lastName: 'Patient', ignored: true });
    await models.patient.getById('patient-id');
    await models.patient.getByClinicId('clinic-id');
    await models.patient.findAll();
    await models.patient.findDuplicates({ firstName: 'Test', lastName: 'Patient', dateOfBirth: '1990-01-01', phoneNumber: '671234567' });
    await models.patient.search({ page: 1, pageSize: 10, name: 'Test_%' });
    await models.patient.search({ page: 1, pageSize: 10 });
    await models.patient.update('patient-id', { firstName: 'New', lastName: 'Name' });
    await models.patient.update('patient-id', { patientId: 'ignored', clinicId: 'ignored' });
    await models.patient.setPhoto('patient-id', '/photo');
    expect(await models.clinicIdCounter.next(2026)).toBe(1);
    await expect(models.clinicIdCounter.next(2026)).rejects.toThrow('ID_SEQUENCE_EXHAUSTED');

    await models.patientAuditHistory.insert({ patientId: 'patient-id', previousValues: {} });
    await models.accessAudit.insert({ action: 'PATIENT_VIEW', details: {} });
    await models.outboxEvent.insert({ eventId: 'event-1', eventName: 'patient.updated', payload: {} });
    await models.outboxEvent.pending();
    await models.outboxEvent.markPublished('event-1', 'now');
    await models.outboxEvent.markFailed('event-1', 2, 'failure', true);
    const published = await models.outboxEvent.processPending(async () => {}, 10, 3);
    expect(published).toEqual({ count: 1, deadEvents: [], failedEvents: [], unroutedEvents: [] });
    const unrouted = await models.outboxEvent.processPending(async () => ({ unrouted: true, reason: 'NO_CONSUMER' }), 10, 3);
    expect(unrouted.unroutedEvents).toEqual(['event-1']);
    const retry = await models.outboxEvent.processPending(async () => { throw new Error('test failure'); }, 10, 3);
    expect(retry.failedEvents).toEqual(['event-1']);
    const failed = await models.outboxEvent.processPending(async () => { throw new Error('test failure'); }, 10, 1);
    expect(failed.deadEvents).toEqual(['event-1']);

    expect(await models.offlineRegistration.get('idempotency-key')).toBeNull();
    expect(await models.offlineRegistration.get('00000000-0000-4000-8000-000000000001')).toBeNull();
    await models.offlineRegistration.insert('idempotency-key', {
      provisionalPatientId: '00000000-0000-4000-8000-000000000001', patientId: 'patient-id',
      status: 'ACCEPTED', result: {}
    });
    await models.patientPortalAccount.insert({ patientId: 'patient-id', clinicId: 'clinic-id', phoneNumber: '671234567', passwordHash: 'hash' });
    await models.patientPortalAccount.findById('account-id');
    await models.patientPortalAccount.findByPatientId('patient-id');
    await models.patientPortalAccount.findByIdentifier('clinic-id');
    await models.patientPortalAccount.update('account-id', {});
    await models.patientPortalAccount.update('account-id', { phoneNumber: '621234567', isVerified: true, isLocked: false });
    await models.patientPortalAccount.updateByPatientId('patient-id', { failedAttempts: 1 });
    await models.patientPortalAccount.updateByPatientId('missing-id', { failedAttempts: 1 });

    await models.refreshToken.insert({ accountId: 'account-id', tokenHash: 'hash', expiresAt: 'later' });
    await models.refreshToken.find('hash');
    await models.refreshToken.revoke('token-id', 'now');
    await models.refreshToken.revokeAll('account-id', 'now');
    await models.otpCode.latest('account-id', 'PASSWORD_RESET');
    await models.otpCode.insert({ accountId: 'account-id', purpose: 'PASSWORD_RESET' });
    await models.otpCode.update('otp-id', { attempts: 3, consumedAt: 'now' });
    await models.otpCode.update('otp-id', { unexpected: true });
    expect(await models.withTransaction(async (tx) => tx === models)).toBe(false);
    expect(query).toHaveBeenCalled();
  });
});
