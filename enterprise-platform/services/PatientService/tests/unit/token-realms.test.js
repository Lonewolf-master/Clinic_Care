// WHAT: Verifies staff (identity-service RS256) and patient (HS256) realm, role, issuer, audience and scope boundaries.
// COVERS: staff/patient credential isolation, identity token verification, and reset-token restrictions
// USES: token service and validated test configuration
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { buildTestApp, identityKeys, signStaffToken } from '../helpers/build-test-app.js';
import { createTokenService } from '../../src/lib/tokens.js';

const STAFF_ID = '00000000-0000-4000-8000-000000000002';
const PATIENT_ID = '00000000-0000-4000-8000-000000000001';
const rejected = (promise) => expect(promise).rejects.toMatchObject({ code: 'ERR_UNAUTHENTICATED' });

describe('JWT realms', () => {
  it('accepts matching staff and patient tokens only in their realm', async () => {
    const { deps } = await buildTestApp();
    const staff = deps.tokens.signStaff({ sub: STAFF_ID, role: 'NURSE' });
    const patient = deps.tokens.signPatient(PATIENT_ID);
    expect((await deps.tokens.verifyStaff(staff)).role).toBe('NURSE');
    expect(deps.tokens.verifyPatient(patient).role).toBe('PATIENT');
    expect(() => deps.tokens.verifyPatient(staff)).toThrow();
    await rejected(deps.tokens.verifyStaff(patient));
  });
  it('rejects unknown staff roles and password reset scope as access', async () => {
    const { deps } = await buildTestApp();
    await rejected(deps.tokens.verifyStaff(deps.tokens.signStaff({ sub: STAFF_ID, role: 'PATIENT' })));
    const reset = deps.tokens.signPatient(PATIENT_ID, 'password-reset', 600);
    expect(() => deps.tokens.verifyPatient(reset)).toThrow();
    expect(deps.tokens.verifyReset(reset).scp).toBe('password-reset');
  });
});

describe('patient realm issuer', () => {
  it('signs and requires the configured patient issuer, as the base release did with JWT_ISSUER', async () => {
    const { deps } = await buildTestApp({ config: { patientJwtIssuer: 'identity-svc' } });
    const token = deps.tokens.signPatient(PATIENT_ID);
    expect(jwt.decode(token).iss).toBe('identity-svc');
    expect(deps.tokens.verifyPatient(token).sub).toBe(PATIENT_ID);
    const noIssuer = jwt.sign({ sub: PATIENT_ID, role: 'PATIENT', scp: 'access' }, deps.config.patientJwtSecret, { algorithm: 'HS256', audience: deps.config.patientJwtAudience });
    expect(() => deps.tokens.verifyPatient(noIssuer)).toThrow();
  });
});

describe('identity-service staff tokens', () => {
  it('accepts an identity-shaped access token with roles and permissions', async () => {
    const { deps } = await buildTestApp();
    const token = signStaffToken({ sub: STAFF_ID, username: 'nurse1', role: 'NURSE', roles: ['NURSE'], permissions: ['search'], deniedPermissions: [] });
    expect(await deps.tokens.verifyStaff(token)).toMatchObject({ sub: STAFF_ID, role: 'NURSE', permissions: ['search'], deniedPermissions: [] });
  });
  it('rejects another signing key, another issuer, expired tokens and an HS256 token', async () => {
    const { deps } = await buildTestApp();
    const claims = { sub: STAFF_ID, role: 'ADMIN' };
    const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    await rejected(deps.tokens.verifyStaff(signStaffToken(claims, { key: otherKey })));
    await rejected(deps.tokens.verifyStaff(signStaffToken(claims, { issuer: 'someone-else' })));
    await rejected(deps.tokens.verifyStaff(signStaffToken(claims, { expiresIn: -10 })));
    await rejected(deps.tokens.verifyStaff(jwt.sign(claims, 'staff-secret-with-more-than-thirty-two-bytes', { algorithm: 'HS256', issuer: 'identity-svc' })));
  });
  it('rejects password-change tokens and malformed permission claims', async () => {
    const { deps } = await buildTestApp();
    await rejected(deps.tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, scope: 'password_change' })));
    await rejected(deps.tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, role: 'ADMIN', scope: 'mfa_challenge' })));
    await rejected(deps.tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, role: 'ADMIN', permissions: 'search' })));
    await rejected(deps.tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, role: 'ADMIN', deniedPermissions: [1] })));
  });
  it('checks the audience only when one is configured', async () => {
    const { deps } = await buildTestApp({ config: { staffJwtAudience: 'clinic-care' } });
    await rejected(deps.tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, role: 'ADMIN' })));
    expect((await deps.tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, role: 'ADMIN' }, { audience: 'clinic-care' }))).role).toBe('ADMIN');
  });
  it('refuses staff tokens when no identity keys are configured', async () => {
    const tokens = createTokenService({ jwtIssuer: 'identity-svc' });
    await rejected(tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, role: 'ADMIN' })));
  });
  it('verifies against a pinned identity public key without fetching any JWKS', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const staffPublicKey = identityKeys.publicKey.export({ type: 'spki', format: 'pem' });
      const tokens = createTokenService({ staffPublicKey, jwtIssuer: 'identity-svc' });
      expect((await tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, role: 'NURSE' }))).role).toBe('NURSE');
      const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
      await rejected(tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, role: 'NURSE' }, { key: otherKey })));
      expect(fetchMock).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
  describe('when the identity JWKS cannot be fetched', () => {
    afterEach(() => vi.unstubAllGlobals());
    it('reports a refused connection as 503, not as a bad token', async () => {
      // Controlled failure at the fetch boundary: what undici throws for ECONNREFUSED / DNS errors.
      const fetchMock = vi.fn(async () => { throw new TypeError('fetch failed', { cause: Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }) }); });
      vi.stubGlobal('fetch', fetchMock);
      const tokens = createTokenService({ jwksUrl: 'http://identity-service:3002/api/v1/auth/jwks', jwtIssuer: 'identity-svc' });
      await expect(tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, role: 'ADMIN' }))).rejects.toMatchObject({ code: 'ERR_SERVICE_UNAVAILABLE', status: 503 });
      expect(fetchMock).toHaveBeenCalledOnce();
    });
    it('still reports a bad token as 401 when the JWKS answers', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ keys: [] }), { headers: { 'content-type': 'application/json' } })));
      const tokens = createTokenService({ jwksUrl: 'http://identity-service:3002/api/v1/auth/jwks', jwtIssuer: 'identity-svc' });
      await rejected(tokens.verifyStaff(signStaffToken({ sub: STAFF_ID, role: 'ADMIN' })));
    });
  });
});
