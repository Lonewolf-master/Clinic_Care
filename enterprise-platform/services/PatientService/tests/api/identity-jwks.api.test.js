import { createServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';
import { buildTestApp } from '../helpers/build-test-app.js';
import { makeValidRegistration } from '../helpers/factories.js';

const issuer = 'identity-svc';
const subject = '00000000-0000-4000-8000-000000000002';
const keyId = 'patient-service-test-key';
let app;
let privateKey;
let jwksServer;
let jwksUrl;

async function identityToken(claims = {}, tokenIssuer = issuer) {
  return new SignJWT({
    role: 'NURSE',
    permissions: ['register', 'search'],
    deniedPermissions: [],
    ...claims
  })
    .setProtectedHeader({ alg: 'RS256', kid: keyId })
    .setIssuer(tokenIssuer)
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
}

describe('IdentityService JWKS staff authentication', () => {
  beforeAll(async () => {
    const keys = await generateKeyPair('RS256');
    privateKey = keys.privateKey;
    const publicJwk = await exportJWK(keys.publicKey);
    const publishedKey = { ...publicJwk, kid: keyId, alg: 'RS256', use: 'sig' };
    jwksServer = createServer((req, res) => {
      if (req.url !== '/jwks') {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' });
      res.end(JSON.stringify({ keys: [publishedKey] }));
    });
    await new Promise((resolve, reject) => {
      jwksServer.once('error', reject);
      jwksServer.listen(0, '127.0.0.1', resolve);
    });
    const address = jwksServer.address();
    jwksUrl = `http://127.0.0.1:${address.port}/jwks`;
    ({ app } = await buildTestApp({ config: { jwksUrl, jwtIssuer: issuer } }));
  });

  afterAll(async () => {
    if (jwksServer?.listening) {
      await new Promise((resolve, reject) => {
        jwksServer.close((error) => error ? reject(error) : resolve());
      });
    }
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

  it('rejects restricted-scope and wrong-issuer tokens', async () => {
    const restricted = await identityToken({ scope: 'password-change' });
    const wrongIssuer = await identityToken({}, 'untrusted-issuer');

    for (const token of [restricted, wrongIssuer]) {
      const response = await request(app).get('/api/v1/patients?q=Test')
        .set('Authorization', `Bearer ${token}`);
      expect(response.status).toBe(401);
    }
  });
});
