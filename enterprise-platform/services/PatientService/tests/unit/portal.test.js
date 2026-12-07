// WHAT: Tests password policy, OTP helpers, and patient portal workflows.
// COVERS: Phase 7 registration, verification, login, refresh, and profile security
// USES: in-memory portal adapters
import { describe, expect, it } from 'vitest';
import { validatePassword } from '../../src/domain/password-policy.js';
import { generateOtp, hashOtp, verifyOtp } from '../../src/lib/otp.js';
import { buildTestApp } from '../helpers/build-test-app.js';
import { makeValidRegistration } from '../helpers/factories.js';

describe('patient portal workflows', () => {
  it('enforces password byte length and character classes', () => {
    expect(() => validatePassword('letters1')).not.toThrow();
    expect(() => validatePassword('short1')).toThrow();
    expect(() => validatePassword('12345678')).toThrow();
    expect(() => validatePassword('é'.repeat(40) + '1')).toThrow();
  });
  it('generates six-digit HMAC-protected OTP codes', () => {
    const code = generateOtp();
    const digest = hashOtp(code, 'a-secret-key-that-is-long-enough');
    expect(code).toMatch(/^\d{6}$/);
    expect(digest).not.toContain(code);
    expect(verifyOtp(code, digest, 'a-secret-key-that-is-long-enough')).toBe(true);
    expect(verifyOtp('000000', digest, 'a-secret-key-that-is-long-enough')).toBe(false);
  });
  it('registers privately, verifies phone, signs in, and rotates refresh tokens', async () => {
    const { deps } = await buildTestApp();
    const registration = { ...makeValidRegistration(), preferredLanguage: 'en', password: 'StrongPass42' };
    const result = await deps.portalService.register(registration);
    expect(result).toEqual({ clinicId: expect.stringMatching(/^CC-/), requiresPhoneVerification: true });
    expect(result).not.toHaveProperty('patientId');
    const code = deps.notifications.messages[0].code;
    await deps.portalService.verifyOtp({ clinicIdOrPhone: '671234567', purpose: 'PHONE_VERIFICATION', code });
    const tokens = await deps.portalService.login({ clinicIdOrPhone: result.clinicId, password: 'StrongPass42' });
    const rotated = await deps.portalService.refresh(tokens.refreshToken);
    expect(rotated.refreshToken).not.toBe(tokens.refreshToken);
    await expect(deps.portalService.refresh(tokens.refreshToken)).rejects.toMatchObject({ code: 'ERR_INVALID_CREDENTIALS' });
  });
  it('refuses a phone change before invalidating a verified account when production delivery is unavailable', async () => {
    const { deps } = await buildTestApp();
    const registration = { ...makeValidRegistration(), preferredLanguage: 'en', password: 'StrongPass42' };
    const result = await deps.portalService.register(registration);
    const account = await deps.models.patientPortalAccount.findByIdentifier(result.clinicId);
    const code = deps.notifications.messages[0].code;
    await deps.portalService.verifyOtp({ clinicIdOrPhone: '671234567', purpose: 'PHONE_VERIFICATION', code });

    deps.config.nodeEnv = 'production';
    deps.notifications.isConfigured = false;
    await expect(deps.portalService.updateMe(account.patientId, {
      phoneNumber: '621234567', currentPassword: 'StrongPass42'
    })).rejects.toMatchObject({ code: 'ERR_SERVICE_UNAVAILABLE' });

    expect(await deps.models.patient.getById(account.patientId)).toMatchObject({ phoneNumber: '671234567' });
    expect(await deps.models.patientPortalAccount.findByPatientId(account.patientId))
      .toMatchObject({ phoneNumber: '671234567', isVerified: true });
  });
});
