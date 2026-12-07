import { beforeAll, describe, expect, it, vi } from 'vitest';
import { exportSPKI, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';
import { buildTestApp } from '../helpers/build-test-app.js';
import { makeValidRegistration } from '../helpers/factories.js';

const issuer = 'identity-svc';
const subject = '00000000-0000-4000-8000-000000000002';
const keyId = 'patient-service-test-key';
const audience = 'cliniccare-staff-apis';
let app;
let privateKey;
let publicKey;

async function identityToken(claims = {}, tokenIssuer = issuer, tokenAudience = audience) {
  const token = new SignJWT({
    role: 'NURSE',
    permissions: ['register', 'search'],
    deniedPermissions: [],
    ...claims
  })
    .setProtectedHeader({ alg: 'RS256', kid: keyId })
    .setIssuer(tokenIssuer)
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime('5m');
  if (tokenAudience) token.setAudience(tokenAudience);
  return token.sign(privateKey);
}

describe('IdentityService pinned-key staff authentication', () => {
  beforeAll(async () => {
    const keys = await generateKeyPair('RS256');
    privateKey = keys.privateKey;
    publicKey = await exportSPKI(keys.publicKey);
    ({ app } = await buildTestApp({
      config: { identityJwtPublicKey: publicKey, jwtIssuer: issuer, staffApiAudience: audience }
    }));
  });

  it('accepts IdentityService staff tokens and enforces their signed permissions', async () => {
    const token = await identityToken();
    const search = await request(app).get('/api/v1/patients?q=Test')
      .set('Authorization', `Bearer ${token}`);
    expect(search.status).toBe(200);

    const registration = await request(app).post('/api/v1/patients')
      .set('Authorization', `Bearer ${token}`).send(makeValidRegistration());
    expect(registration.status).toBe(201);

    const deniedToken = await identityToken({ deniedPermissions: ['register'] });
    const denied = await request(app).post('/api/v1/patients')
      .set('Authorization', `Bearer ${deniedToken}`).send(makeValidRegistration());
    expect(denied.status).toBe(403);
  });

  it('rejects a validly signed staff token when IdentityService reports the account inactive', async () => {
    const validateIdentityToken = vi.fn(async () => false);
    const { app: inactiveApp } = await buildTestApp({
      config: { identityJwtPublicKey: publicKey, jwtIssuer: issuer, staffApiAudience: audience },
      identityTokenValidator: validateIdentityToken
    });
    const token = await identityToken();
    const response = await request(inactiveApp).get('/api/v1/patients?q=Test')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(validateIdentityToken).toHaveBeenCalledWith(token);
  });

  it('rejects restricted-scope, wrong-issuer, missing-audience, and wrong-audience tokens', async () => {
    const restricted = await identityToken({ scope: 'password-change' });
    const wrongIssuer = await identityToken({}, 'untrusted-issuer');
    const noAudience = await identityToken({}, issuer, '');
    const wrongAudience = await identityToken({}, issuer, 'another-service');

    for (const token of [restricted, wrongIssuer, noAudience, wrongAudience]) {
      const response = await request(app).get('/api/v1/patients?q=Test')
        .set('Authorization', `Bearer ${token}`);
      expect(response.status).toBe(401);
    }
  });
});
