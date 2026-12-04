// WHAT: Verifies the core identifier, normalization, validation, and role rules.
// COVERS: BR-PAT-01, CMP-PAT-003/004, OD-01, role policy
// USES: domain modules and fixture factory
import { describe, expect, it } from 'vitest';
import { checkDigit, validate } from '../../src/domain/luhn.js';
import { buildClinicId, isValidClinicId, yearInTimezone } from '../../src/domain/clinic-id.js';
import { normalizeName, normalizePhone } from '../../src/domain/normalize.js';
import { validateRegistration } from '../../src/domain/patient-schema.js';
import { can } from '../../src/config/role-policy.js';
import { makeValidRegistration } from '../helpers/factories.js';

describe('patient domain rules', () => {
  it('calculates the required Luhn vectors', () => {
    expect(checkDigit('7992739871')).toBe('3');
    expect(checkDigit('2026000123')).toBe('3');
    expect(validate('20260001233')).toBe(true);
    expect(validate('20260001234')).toBe(false);
  });
  it('builds clinic ids and honors the clinic timezone', () => {
    expect(buildClinicId(2026, 123)).toBe('CC-2026-000123-3');
    expect(isValidClinicId('CC-2026-000123-3')).toBe(true);
    expect(isValidClinicId('CC-2026-000123-4')).toBe(false);
    expect(yearInTimezone(new Date('2026-12-31T23:30:00Z'), 'Africa/Douala')).toBe(2027);
  });
  it('normalizes accented names and Cameroon phones', () => {
    expect(normalizeName('  Élodie   NGWA ')).toBe('elodie ngwa');
    expect(normalizePhone('+237 671 234 567')).toBe('671234567');
    expect(normalizePhone('221234567')).toBe('221234567');
    expect(normalizePhone('731234567')).toBeNull();
  });
  it('requires all registration essentials and preserves separate contacts', () => {
    const valid = makeValidRegistration({ emergencyContactName: 'Test Emergency', emergencyContactPhone: '221234567' });
    expect(validateRegistration(valid).emergencyContactName).toBe('Test Emergency');
    expect(() => validateRegistration({ ...valid, phoneNumber: undefined })).toThrow();
    expect(() => validateRegistration({ ...valid, status: 'INACTIVE' })).toThrow();
  });
  it('applies least-privilege role rules', () => {
    expect(can('ADMIN', 'deactivate')).toBe(true);
    expect(can('NURSE', 'deactivate')).toBe(false);
    expect(can('PATIENT', 'get')).toBe(false);
  });
});
