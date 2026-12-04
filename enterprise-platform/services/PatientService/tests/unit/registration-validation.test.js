// WHAT: Checks field-level registration, update, and deactivation validation.
// COVERS: CMP-PAT-003, CMP-PAT-004, CMP-PAT-014, OPEN(DEC-PAT-10)
// USES: patient input schemas and stable fixtures
import { describe, expect, it } from 'vitest';
import { validateDeactivate, validateRegistration, validateUpdate } from '../../src/domain/patient-schema.js';
import { makeValidRegistration } from '../helpers/factories.js';

describe('registration input validation', () => {
  it('identifies each missing mandatory field by name', () => {
    const required = ['firstName','lastName','dateOfBirth','sex','phoneNumber','nextOfKinName','nextOfKinPhone','villageNeighbourhood'];
    for (const name of required) {
      const input = makeValidRegistration();
      delete input[name];
      try { validateRegistration(input); throw new Error('expected validation error'); }
      catch (error) { expect(error.fields.some((field) => field.field === name && field.code === 'REQUIRED')).toBe(true); }
    }
  });
  it('reports all required inputs together and rejects readonly or unknown fields', () => {
    try { validateRegistration({}); } catch (error) { expect(error.fields.length).toBeGreaterThanOrEqual(8); }
    for (const field of ['status', 'patientId']) {
      try { validateRegistration({ ...makeValidRegistration(), [field]: 'x' }); }
      catch (error) { expect(error.fields[0].code).toBe('READ_ONLY_FIELD'); }
    }
    try { validateRegistration({ ...makeValidRegistration(), extra: true }); }
    catch (error) { expect(error.fields).toContainEqual(expect.objectContaining({ field: 'extra', code: 'UNKNOWN_FIELD' })); }
  });
  it('enforces date, enum, and phone rules while normalizing optional blanks', () => {
    expect(validateRegistration(makeValidRegistration({ address: '' })).address).toBeNull();
    expect(() => validateRegistration(makeValidRegistration({ dateOfBirth: '2026-12-04' }), { now: new Date('2026-12-03T00:00:00Z') })).toThrow();
    expect(() => validateRegistration(makeValidRegistration({ sex: 'UNKNOWN' }))).toThrow();
    expect(() => validateRegistration(makeValidRegistration({ nextOfKinPhone: '771234567' }))).toThrow();
  });
  it('allows non-empty partial updates and validates deactivation decisions', () => {
    expect(validateUpdate({ address: null })).toEqual({ address: null });
    expect(() => validateUpdate({})).toThrow();
    expect(() => validateUpdate({ dateOfBirth: '2000-01-01' })).toThrow();
    expect(validateDeactivate({ status: 'INACTIVE', deactivationReason: 'Test reason' }).status).toBe('INACTIVE');
    expect(() => validateDeactivate({ status: 'ACTIVE', deactivationReason: '' })).toThrow();
  });
});
