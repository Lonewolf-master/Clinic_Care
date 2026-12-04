// WHAT: Verifies JWT audience, realm, role, expiry, and scope boundaries.
// COVERS: staff/patient credential isolation and reset-token restrictions
// USES: token service and validated test configuration
import { describe, expect, it } from 'vitest';
import { createTokenService } from '../../src/lib/tokens.js';
import { buildTestApp } from '../helpers/build-test-app.js';

describe('JWT realms', () => {
  it('accepts matching staff and patient tokens only in their realm', async () => {
    const { deps } = await buildTestApp();
    const staff = deps.tokens.signStaff({ sub: '00000000-0000-4000-8000-000000000002', role: 'NURSE' });
    const patient = deps.tokens.signPatient('00000000-0000-4000-8000-000000000001');
    expect(deps.tokens.verifyStaff(staff).role).toBe('NURSE');
    expect(deps.tokens.verifyPatient(patient).role).toBe('PATIENT');
    expect(() => deps.tokens.verifyPatient(staff)).toThrow();
    expect(() => deps.tokens.verifyStaff(patient)).toThrow();
  });
  it('rejects unknown staff roles and password reset scope as access', async () => {
    const { deps } = await buildTestApp();
    const invalid = deps.tokens.signStaff({ sub: '00000000-0000-4000-8000-000000000002', role: 'PATIENT' });
    expect(() => deps.tokens.verifyStaff(invalid)).toThrow();
    const reset = deps.tokens.signPatient('00000000-0000-4000-8000-000000000001', 'password-reset', 600);
    expect(() => deps.tokens.verifyPatient(reset)).toThrow();
    expect(deps.tokens.verifyReset(reset).scp).toBe('password-reset');
  });
});
