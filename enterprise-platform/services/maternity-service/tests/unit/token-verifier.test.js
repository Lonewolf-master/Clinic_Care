import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { createLocalJWKSet } from 'jose';
import { describe, expect, it } from 'vitest';
import { authorize, createTokenVerifier } from '../../src/authenticate.js';
import { PERMISSIONS } from '../../src/permissions.js';

const USER = '3f1c2b9e-6d4a-4f8e-9b2a-1c3d5e7f9a0b';
const identity = generateKeyPairSync('rsa', { modulusLength: 2048 });
const staffJwks = createLocalJWKSet({ keys: [{ ...identity.publicKey.export({ format: 'jwk' }), kid: 'id', alg: 'RS256', use: 'sig' }] });
const sign = (claims, { key = identity.privateKey, issuer = 'identity-svc', audience } = {}) =>
  jwt.sign(claims, key, { algorithm: 'RS256', keyid: 'id', expiresIn: '5m', issuer, ...(audience ? { audience } : {}) });

describe('identity-service staff tokens (JWKS mode)', () => {
  const verify = createTokenVerifier({ staffJwks, staffJwtIssuer: 'identity-svc' });

  it('accepts an identity access token (RS256, no audience)', async () => {
    const token = sign({ sub: USER, role: 'NURSE', roles: ['NURSE'], permissions: ['VIEW_PREGNANCY'], deniedPermissions: [] });
    await expect(verify(token)).resolves.toEqual({ userId: USER, role: 'NURSE', permissions: ['VIEW_PREGNANCY'], deniedPermissions: [] });
  });

  it('refuses malformed permission claims instead of reading them as no restriction', async () => {
    await expect(verify(sign({ sub: USER, role: 'NURSE', permissions: 'VIEW_PREGNANCY' }))).rejects.toThrow();
    await expect(verify(sign({ sub: USER, role: 'NURSE', deniedPermissions: null }))).rejects.toThrow();
    await expect(verify(sign({ sub: USER, role: 'NURSE', deniedPermissions: [1] }))).rejects.toThrow();
  });

  it('rejects another key, another issuer, restricted scopes, unknown roles and HS256 tokens', async () => {
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    await expect(verify(sign({ sub: USER, role: 'NURSE' }, { key: other }))).rejects.toThrow();
    await expect(verify(sign({ sub: USER, role: 'NURSE' }, { issuer: 'someone-else' }))).rejects.toThrow();
    await expect(verify(sign({ sub: USER, scope: 'password_change' }))).rejects.toThrow();
    await expect(verify(sign({ sub: USER, role: 'NURSE', scope: 'mfa_challenge' }))).rejects.toThrow();
    await expect(verify(sign({ sub: USER, role: 'PATIENT' }))).rejects.toThrow();
    const hs = jwt.sign({ sub: USER, role: 'NURSE' }, '0123456789abcdef0123456789abcdef', { algorithm: 'HS256', issuer: 'identity-svc' });
    await expect(verify(hs)).rejects.toThrow();
  });

  it('checks the audience only when one is configured', async () => {
    const withAudience = createTokenVerifier({ staffJwks, staffJwtIssuer: 'identity-svc', staffJwtAudience: 'maternity' });
    await expect(withAudience(sign({ sub: USER, role: 'NURSE' }))).rejects.toThrow();
    await expect(withAudience(sign({ sub: USER, role: 'NURSE' }, { audience: 'maternity' }))).resolves.toMatchObject({ role: 'NURSE' });
  });
});

describe('local HS256 mode', () => {
  it('still verifies shared-secret tokens when no JWKS is configured', async () => {
    const secret = '0123456789abcdef0123456789abcdef';
    const verify = createTokenVerifier({ staffJwtSecret: secret, staffJwtAudience: 'cliniccare-staff-portal' });
    const token = jwt.sign({ sub: USER, role: 'DOCTOR' }, secret, { algorithm: 'HS256', audience: 'cliniccare-staff-portal' });
    await expect(verify(token)).resolves.toEqual({ userId: USER, role: 'DOCTOR', deniedPermissions: [] });
  });
});

describe('authorize (role, signed allow-list, denial veto)', () => {
  const run = async (action, user) => {
    let result;
    await authorize(action)({ user, method: 'GET', path: '/x' }, {}, (error) => { result = error ?? 'allowed'; });
    return result === 'allowed' ? 'allowed' : result.status;
  };
  const nurseGrants = ['VIEW_PREGNANCY', 'ENROL_PREGNANCY', 'RECORD_ANC_VISIT', 'RECORD_LABOUR'];

  it('lets doctors and nurses holding the maternity codes through', async () => {
    for (const action of Object.keys(PERMISSIONS)) {
      expect(await run(action, { role: 'NURSE', permissions: nurseGrants, deniedPermissions: [] })).toBe('allowed');
      expect(await run(action, { role: 'DOCTOR', permissions: nurseGrants, deniedPermissions: [] })).toBe('allowed');
    }
  });

  it('refuses Reception (NURSE role, bundle without maternity codes) and Admin (no maternity codes)', async () => {
    const reception = { role: 'NURSE', permissions: ['register', 'get', 'search', 'BOOK_APPOINTMENT', 'CHECK_IN'], deniedPermissions: [] };
    const admin = { role: 'ADMIN', permissions: ['IDENTITY_CREATE_USER', 'REPORT_DASHBOARD', 'UNLOCK_ENCOUNTER'], deniedPermissions: [] };
    for (const action of Object.keys(PERMISSIONS)) {
      expect(await run(action, reception)).toBe(403);
      expect(await run(action, admin)).toBe(403);
    }
  });

  it('applies an explicit denial and the role rule even with the code granted', async () => {
    expect(await run('RECORD_LABOUR', { role: 'NURSE', permissions: nurseGrants, deniedPermissions: ['RECORD_LABOUR'] })).toBe(403);
    expect(await run('VIEW_PREGNANCY', { role: 'NURSE', permissions: nurseGrants, deniedPermissions: ['RECORD_LABOUR'] })).toBe('allowed');
    expect(await run('ENROL_PREGNANCY', { role: 'CASHIER', permissions: ['ENROL_PREGNANCY'], deniedPermissions: [] })).toBe(403);
  });

  it('falls back to the role when a token has no permissions claim (local HS256 tokens)', async () => {
    expect(await run('ENROL_PREGNANCY', { role: 'NURSE', deniedPermissions: [] })).toBe('allowed');
    expect(await run('ENROL_PREGNANCY', { role: 'ADMIN', deniedPermissions: [] })).toBe(403);
    expect(() => authorize('NOT_A_CODE')).toThrow(/Unknown permission/);
  });
});
