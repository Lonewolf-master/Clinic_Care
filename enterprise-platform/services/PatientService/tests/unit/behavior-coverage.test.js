import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { buildClinicId, isValidClinicId, parseClinicId, yearInTimezone } from '../../src/domain/clinic-id.js';
import { validate, checkDigit } from '../../src/domain/luhn.js';
import { normalizeName, normalizeNameText, normalizePhone } from '../../src/domain/normalize.js';
import { validatePortalProfile, validatePortalRegistration, validateLogin, validateOtp } from '../../src/domain/portal-schema.js';
import { createPatient, applyUpdate, deactivate } from '../../src/domain/patient.js';
import { validateRegistration, validateUpdate, validateDeactivate } from '../../src/domain/patient-schema.js';
import { detectDuplicates } from '../../src/domain/duplicate-detector.js';
import { AppError } from '../../src/domain/errors.js';
import { validatePassword } from '../../src/domain/password-policy.js';
import { readConfig, readDatabaseConfig } from '../../src/config/env.js';
import { createMemoryModels } from '../../src/models/memory/memory-models.js';
import { createDegradedNotificationSender } from '../../src/adapters/notification-sender.degraded.js';
import { createDiskPhotoStorage } from '../../src/adapters/photo-storage.disk.js';
import { historyProvider } from '../../src/adapters/history-provider.unavailable.js';
import { createOutboxPublisher } from '../../src/events/outbox-publisher.js';
import { createHttpEventBus } from '../../src/events/event-bus.http.js';
import { makeValidRegistration, makeStoredPatient } from '../helpers/factories.js';

const validEnv = () => ({
  NODE_ENV: 'test',
  STAFF_JWT_SECRET: 'staff-secret-with-at-least-thirty-two-bytes',
  PATIENT_JWT_SECRET: 'patient-secret-with-at-least-thirty-two-bytes',
  OTP_HMAC_SECRET: 'otp-secret-with-at-least-thirty-two-bytes'
});
const identityPublicKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey
  .export({ type: 'spki', format: 'pem' }).toString();

describe('domain edge behavior', () => {
  it('handles malformed identifiers, dates, and normalization inputs', () => {
    expect(() => checkDigit('')).toThrow(TypeError);
    expect(() => validate('')).toThrow(TypeError);
    expect(() => validate('12x')).toThrow(TypeError);
    expect(parseClinicId('CC-2026-000123-3')).toEqual({ year: 2026, sequence: 123, checkDigit: '3' });
    expect(parseClinicId('bad')).toBeNull();
    expect(isValidClinicId('CC-2026-000123-3')).toBe(true);
    expect(isValidClinicId('CC-2026-000123-0')).toBe(false);
    expect(buildClinicId(2026, 1)).toBe('CC-2026-000001-1');
    expect(() => yearInTimezone('not a date', 'UTC')).toThrow(RangeError);
    expect(normalizeName('  ÉLODIE\tNGWA ')).toBe('elodie ngwa');
    expect(normalizeName('')).toBe('');
    expect(normalizeNameText('Test', 'Patient')).toBe('test patient');
    expect(normalizePhone('+237 6 71 23 45 67')).toBe('671234567');
    expect(normalizePhone('237671234567')).toBe('671234567');
    expect(normalizePhone('00237671234567')).toBe('671234567');
    expect(normalizePhone('123')).toBeNull();
  });

  it('validates portal registration, login, OTP and profile allowlists', () => {
    const registration = { ...makeValidRegistration(), password: 'StrongPass42' };
    expect(validatePortalRegistration(registration).password).toBe('StrongPass42');
    expect(() => validatePortalRegistration({ ...registration, password: undefined })).toThrow();
    expect(validateLogin({ clinicIdOrPhone: '671234567', password: 'pw' }).password).toBe('pw');
    for (const input of [{}, { clinicIdOrPhone: '', password: 'x' }]) expect(() => validateLogin(input)).toThrow();
    expect(validateOtp({ clinicIdOrPhone: '671234567', purpose: 'PASSWORD_RESET' })).toMatchObject({ purpose: 'PASSWORD_RESET' });
    expect(() => validateOtp({ clinicIdOrPhone: '671234567', purpose: 'bad', code: '123' })).toThrow();
    expect(validatePortalProfile({ address: 'Test Quarter', currentPassword: 'StrongPass42' }))
      .toEqual({ address: 'Test Quarter', currentPassword: 'StrongPass42' });
    expect(() => validatePortalProfile({})).toThrow();
    expect(() => validatePortalProfile({ patientId: '00000000-0000-4000-8000-000000000001', address: 'x' })).toThrow();
    expect(() => validatePortalProfile({ address: 'x', unexpected: true })).toThrow();
    expect(() => validatePortalProfile({ currentPassword: 'x' })).toThrow();
  });

  it('creates, compares, updates and deactivates patients with stable clock behavior', () => {
    const clock = { now: () => new Date('2026-01-02T03:04:05.000Z') };
    const patient = createPatient(makeValidRegistration(), { clock, patientId: 'id', clinicId: 'CC', actorId: 'actor' });
    expect(patient).toMatchObject({ patientId: 'id', clinicId: 'CC', registeredBy: 'actor', status: 'ACTIVE' });
    const noChange = applyUpdate(patient, { firstName: 'Test' }, { clock });
    expect(noChange.changedFields).toEqual([]);
    expect(noChange.patient).toBe(patient);
    const changed = applyUpdate(patient, { address: 'Test street', nextOfKinName: null }, { clock });
    expect(changed.changedFields).toEqual(['address', 'nextOfKinName']);
    expect(changed.previousValues.nextOfKinName).toBe('Test Kin');
    expect(changed.patient.updatedAt).toBe('2026-01-02T03:04:05.000Z');
    expect(deactivate(patient, 'DECEASED', '  Test reason  ', { clock })).toMatchObject({
      status: 'DECEASED', deactivationReason: 'Test reason'
    });
    expect(() => deactivate(patient, 'ACTIVE', 'reason')).toThrow();
    expect(() => deactivate({ ...patient, status: 'INACTIVE' }, 'INACTIVE', 'reason')).toThrow();
    const defaults = createPatient(makeValidRegistration());
    expect(defaults).toMatchObject({ status: 'ACTIVE', registeredBy: null, clinicId: undefined });
    expect(applyUpdate(defaults, { address: 'Default clock path' }).changedFields).toEqual(['address']);
    expect(deactivate(defaults, 'INACTIVE', 'Default clock path').status).toBe('INACTIVE');
  });

  it('covers optional registration fields, strict update rules and date boundaries', () => {
    const now = new Date('2026-12-03T12:00:00Z');
    const normalized = validateRegistration(makeValidRegistration({
      alternatePhone: '', emergencyContactPhone: '', emergencyContactName: '',
      address: '', email: '', nationalIdNumber: '', insuranceNumber: '',
      bloodGroup: 'O+', preferredLanguage: 'fr'
    }), { now, timeZone: 'Africa/Douala' });
    expect(normalized).toMatchObject({
      alternatePhone: null, emergencyContactPhone: null, emergencyContactName: null,
      address: null, email: null, nationalIdNumber: null, insuranceNumber: null,
      bloodGroup: 'O+', preferredLanguage: 'fr'
    });
    expect(validateRegistration(makeValidRegistration({
      alternatePhone: '+237 621 234 567', emergencyContactPhone: '671234568',
      emergencyContactName: '  Test  Contact ', email: 'test@example.invalid',
      address: 'Synthetic address', nationalIdNumber: 'ID-TEST', insuranceNumber: 'INS-TEST'
    }), { now })).toMatchObject({
      alternatePhone: '621234567', emergencyContactName: 'Test Contact',
      email: 'test@example.invalid', address: 'Synthetic address'
    });
    for (const dateOfBirth of ['1990-02-31', '2026-12-05', '1800-01-01']) {
      expect(() => validateRegistration(makeValidRegistration({ dateOfBirth }), { now, maxAge: 100 })).toThrow();
    }
    expect(() => validateRegistration(makeValidRegistration({ phoneNumber: '771234567' }), { now })).toThrow();
    expect(() => validateRegistration(makeValidRegistration({ villageNeighbourhood: 'x'.repeat(201) }), { now })).toThrow();
    expect(() => validateRegistration(makeValidRegistration({ bloodGroup: 'INVALID' }), { now })).toThrow();
    expect(() => validateRegistration(makeValidRegistration({ preferredLanguage: 'es' }), { now })).toThrow();
    for (const input of [null, [], {}]) expect(() => validateUpdate(input)).toThrow();
    expect(() => validateUpdate({ firstName: '' })).toThrow();
    expect(() => validateUpdate({ phoneNumber: null })).toThrow();
    expect(validateUpdate({ alternatePhone: '771234567' }).alternatePhone).toBeNull();
    expect(() => validateUpdate({ email: 'not-an-email' })).toThrow();
    expect(validateUpdate({ alternatePhone: '', emergencyContactName: '', preferredLanguage: 'fr' }))
      .toMatchObject({ alternatePhone: null, emergencyContactName: null, preferredLanguage: 'fr' });
    expect(() => validateDeactivate({ status: 'ACTIVE', deactivationReason: '' })).toThrow();
    expect(() => validateDeactivate({ status: 'DECEASED', deactivationReason: 'x'.repeat(501) })).toThrow();
    expect(validateDeactivate({ status: 'INACTIVE', deactivationReason: '  synthetic  ' }))
      .toEqual({ status: 'INACTIVE', deactivationReason: 'synthetic' });
    expect(detectDuplicates(
      { firstName: 'Test', lastName: 'Patient', dateOfBirth: '1990-01-01', phoneNumber: '671234567' },
      [
        { firstName: 'Test', lastName: 'Patient', dateOfBirth: '1990-01-01', phoneNumber: '621234567' },
        { firstName: 'Other', lastName: 'Person', dateOfBirth: '1980-01-01', phoneNumber: '671234567' },
        { firstName: 'Other', lastName: 'Person', dateOfBirth: '1980-01-01', phoneNumber: '601234567' }
      ]
    ).map(({ matchReasons }) => matchReasons)).toEqual([['NAME_DOB'], ['PHONE']]);
    expect(() => buildClinicId(2026, 0)).toThrow();
    expect(() => validateUpdate({ unexpectedField: true })).toThrow();
    expect(validateRegistration({ ...makeValidRegistration(), duplicateResolution: { decision: 'PROCEED_AS_NEW' } }, { now }))
      .toHaveProperty('firstName', 'Test');
    expect(validatePortalProfile({ patientId: '', address: 'Synthetic address' })).toMatchObject({ address: 'Synthetic address' });
    expect(() => validatePortalProfile(null)).toThrow();
    expect(() => validatePassword('letters-only')).toThrow();
    expect(new AppError('CUSTOM_ERROR', 'synthetic').status).toBe(500);
    expect(new AppError('CUSTOM_ERROR', 'synthetic', { status: 418 }).status).toBe(418);
  });
});

describe('configuration and in-memory adapter behavior', () => {
  it('reads defaults and validates security-critical configuration', () => {
    expect(readConfig(validEnv())).toMatchObject({ nodeEnv: 'test', dbDriver: 'pg', defaultLanguage: 'en', port: 8002 });
    expect(readConfig({ ...validEnv(), DB_DRIVER: 'neon', DEFAULT_LANGUAGE: 'fr', ALLOWED_ORIGINS: ' https://a.example, ,https://b.example ' }))
      .toMatchObject({ dbDriver: 'neon', defaultLanguage: 'fr', allowedOrigins: ['https://a.example', 'https://b.example'] });
    const invalid = [
      [{ ...validEnv(), NODE_ENV: 'staging' }, 'NODE_ENV'],
      [{ ...validEnv(), STAFF_JWT_SECRET: 'short' }, 'STAFF_JWT_SECRET'],
      [{ ...validEnv(), PATIENT_JWT_SECRET: validEnv().STAFF_JWT_SECRET }, 'JWT secrets'],
      [{ ...validEnv(), PORT: '0' }, 'PORT'],
      [{ ...validEnv(), DB_DRIVER: 'sqlite' }, 'DB_DRIVER'],
      [{ ...validEnv(), DEFAULT_LANGUAGE: 'es' }, 'DEFAULT_LANGUAGE'],
      [{ ...validEnv(), CLINIC_TIMEZONE: 'Invalid/Zone' }, 'CLINIC_TIMEZONE'],
      [{
        ...validEnv(), NODE_ENV: 'production', IDENTITY_JWT_PUBLIC_KEY: identityPublicKey, JWT_ISSUER: 'identity-svc',
        IDENTITY_SVC_URL: 'http://identity-service:3002', INTERNAL_SERVICE_TOKEN: 'internal-service-token-that-is-long-enough',
        BCRYPT_COST: '4'
      }, 'BCRYPT_COST']
    ];
    for (const [env, message] of invalid) expect(() => readConfig(env)).toThrow(message);
    expect(readDatabaseConfig({ DATABASE_URL: 'postgres://patient_migrator@db/patient', DB_DRIVER: 'pg' }))
      .toEqual({ dbDriver: 'pg', databaseUrl: 'postgres://patient_migrator@db/patient' });
  });

  it('supports memory model CRUD, matching, pagination and rollback', async () => {
    const models = createMemoryModels();
    const row = makeStoredPatient();
    await models.patient.insert(row);
    expect(await models.patient.getById(row.patientId)).toEqual(row);
    expect(await models.patient.getByClinicId(row.clinicId)).toEqual(row);
    expect(await models.patient.findAll()).toHaveLength(1);
    expect(await models.patient.findDuplicates({ ...row, firstName: 'test', lastName: 'patient' })).toHaveLength(1);
    expect(await models.patient.search({ name: 'patient', page: 1, pageSize: 1 })).toMatchObject({ total: 1 });
    expect(await models.patient.search({ patientId: 'missing', page: 1, pageSize: 10 })).toMatchObject({ rows: [], total: 0 });
    expect(await models.patient.update('missing', { address: 'x' })).toBeNull();
    expect(await models.patient.setPhoto(row.patientId, '/photo')).toMatchObject({ photoUrl: '/photo' });
    expect(await models.clinicIdCounter.next(2026)).toBe(1);
    await models.patientAuditHistory.insert({ patientId: row.patientId });
    await models.accessAudit.insert({ action: 'TEST' });
    await models.outboxEvent.insert({ eventName: 'test' });
    expect(await models.outboxEvent.pending()).toHaveLength(1);
    await models.outboxEvent.markFailed(models.state.outbox[0].eventId, 2, 'failure', false);
    await models.outboxEvent.markPublished(models.state.outbox[0].eventId, 'now');
    expect((await models.outboxEvent.pending())).toHaveLength(0);
    await models.offlineRegistration.insert('key', { provisionalPatientId: 'pid', result: { status: 'ACCEPTED' } });
    expect(await models.offlineRegistration.get('pid')).toMatchObject({ result: { status: 'ACCEPTED' } });
    const account = await models.patientPortalAccount.insert({ patientId: row.patientId, phoneNumber: row.phoneNumber });
    expect(await models.patientPortalAccount.findById(account.accountId)).toMatchObject({ isVerified: false });
    await models.patientPortalAccount.update(account.accountId, { failedAttempts: 1 });
    expect(await models.patientPortalAccount.findByIdentifier(row.phoneNumber)).toMatchObject({ failedAttempts: 1 });
    expect(await models.patientPortalAccount.findByPatientId(row.patientId)).toMatchObject({ accountId: account.accountId });
    await models.refreshToken.insert({ accountId: account.accountId, tokenHash: 'hash' });
    expect(await models.refreshToken.find('hash')).toMatchObject({ revokedAt: null });
    await models.refreshToken.revokeAll(account.accountId, 'now');
    expect((await models.refreshToken.find('hash')).revokedAt).toBe('now');
    await models.otpCode.insert({ accountId: account.accountId, purpose: 'TEST' });
    const otp = await models.otpCode.latest(account.accountId, 'TEST');
    await models.otpCode.update(otp.otpId, { attempts: 2 });
    expect((await models.otpCode.latest(account.accountId, 'TEST')).attempts).toBe(2);
    await expect(models.withTransaction(async (tx) => {
      await tx.patient.insert(makeStoredPatient({ patientId: '00000000-0000-4000-8000-000000000099' }));
      throw new Error('rollback');
    })).rejects.toThrow('rollback');
    expect(await models.patient.getById('00000000-0000-4000-8000-000000000099')).toBeNull();
  });
});

describe('outbox and notification ports', () => {
  it('publishes pending events, retries failures and uses transactional processing when available', async () => {
    const row = { eventId: 'event-1', attempts: 0, payload: { id: 1 } };
    const outboxEvent = {
      pending: vi.fn().mockResolvedValue([row]),
      markPublished: vi.fn(),
      markFailed: vi.fn()
    };
    const logger = { error: vi.fn() };
    const publisher = createOutboxPublisher({
      outboxEvent, eventPublisher: { publish: vi.fn().mockRejectedValue(new Error('down')) },
      config: { outboxMaxAttempts: 1, outboxPollMs: 10000 }, logger
    });
    expect(await publisher.drain()).toBe(1);
    expect(outboxEvent.markFailed).toHaveBeenCalledWith('event-1', 1, 'Error', true);
    expect(logger.error).toHaveBeenCalled();
    const transactional = createOutboxPublisher({
      outboxEvent: { processPending: vi.fn(async (handler) => {
        await handler(row);
        return { count: 3, deadEvents: ['dead-1'] };
      }) },
      eventPublisher: { publish: vi.fn() }, config: { outboxMaxAttempts: 4 }, logger
    });
    expect(await transactional.drain()).toBe(3);
    const ordinary = createOutboxPublisher({
      outboxEvent: {
        pending: vi.fn().mockResolvedValue([{ ...row, attempts: 1 }]),
        markPublished: vi.fn(), markFailed: vi.fn()
      },
      eventPublisher: { publish: vi.fn().mockResolvedValue(undefined) },
      config: { outboxMaxAttempts: 5, outboxPollMs: 10000 }
    });
    expect(await ordinary.drain()).toBe(1);
    const fetchImpl = vi.fn();
    const noRouteBus = createHttpEventBus({ fetchImpl, logger: { warn: vi.fn() } });
    await expect(noRouteBus.publish({ eventName: 'patient.registered' }))
      .resolves.toMatchObject({ delivered: false, reason: 'NO_CONSUMER' });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await historyProvider.getHistory('synthetic', 'ENCOUNTER')).toBeNull();
  });

  it('keeps OTP delivery explicitly disabled and redacts storage paths', async () => {
    const logger = { warn: vi.fn() };
    const sender = createDegradedNotificationSender({ logger });
    expect(sender.isConfigured).toBe(false);
    expect(logger.warn).toHaveBeenCalled();
    await expect(sender.send('671234567', 'OTP', '123456')).rejects.toMatchObject({ code: 'ERR_SERVICE_UNAVAILABLE' });
    const storage = createDiskPhotoStorage('unused-test-storage');
    await expect(storage.get('not-a-patient-id')).rejects.toThrow(TypeError);
  });

  it('sends only metadata over an explicitly approved HTTP event route', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 202 }));
    const bus = createHttpEventBus({
      routes: { 'patient.registered': 'http://notification-service/internal/events' },
      internalServiceToken: 'internal-token',
      fetchImpl,
    });
    await expect(bus.publish({
      eventId: 'event-1', eventName: 'patient.registered', occurredAt: '2026-01-01T00:00:00Z',
      patientId: 'private-patient-id', clinicId: 'private-clinic-id',
    })).resolves.toEqual({ delivered: true });
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('http://notification-service/internal/events');
    expect(options.headers['x-internal-token']).toBe('internal-token');
    expect(JSON.parse(options.body)).toMatchObject({ eventId: 'event-1', eventType: 'patient.registered', data: {} });
    expect(options.body).not.toContain('private-patient-id');
  });
});
