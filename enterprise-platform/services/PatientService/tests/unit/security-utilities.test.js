// WHAT: Verifies cookies, origin checks, configuration validation, and log redaction.
// COVERS: R8 privacy, realm configuration, and CSRF protections
// USES: security middleware utilities
import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { readConfig } from '../../src/config/env.js';
import { parseCookies, serializeCookie } from '../../src/lib/cookies.js';
import { originCheck } from '../../src/middleware/origin-check.js';
import { createLogger } from '../../src/lib/logger.js';

const valid = { STAFF_JWT_SECRET: 'staff-secret-with-more-than-thirty-two-bytes',
  PATIENT_JWT_SECRET: 'patient-secret-with-more-than-thirty-two-bytes',
  OTP_HMAC_SECRET: 'otp-secret-with-more-than-thirty-two-bytes' };
const identityPublicKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey
  .export({ type: 'spki', format: 'pem' }).toString();
describe('security utility behavior', () => {
  it('requires different long-lived JWT secrets', () => {
    expect(() => readConfig({ ...valid, PATIENT_JWT_SECRET: valid.STAFF_JWT_SECRET })).toThrow();
    expect(() => readConfig({ ...valid, OTP_HMAC_SECRET: 'tiny' })).toThrow();
  });
  it('requires trusted Identity public key material and issuer in production', () => {
    const production = {
      ...valid,
      NODE_ENV: 'production',
      IDENTITY_JWT_PUBLIC_KEY: identityPublicKey,
      JWT_ISSUER: 'identity-svc',
      IDENTITY_SVC_URL: 'http://identity-service:3002',
      INTERNAL_SERVICE_TOKEN: 'internal-service-token-that-is-long-enough'
    };
    expect(readConfig(production)).toMatchObject({
      identityJwtPublicKey: identityPublicKey,
      staffApiAudience: 'cliniccare-staff-apis',
      jwtIssuer: 'identity-svc'
    });
    expect(readConfig({ ...production, IDENTITY_JWT_PUBLIC_KEY: undefined, JWT_PUBLIC_KEY: identityPublicKey }))
      .toMatchObject({ identityJwtPublicKey: identityPublicKey });
    expect(() => readConfig({ ...production, IDENTITY_JWT_PUBLIC_KEY: 'not a public key' }))
      .toThrow('IDENTITY_JWT_PUBLIC_KEY');
    expect(() => readConfig({ ...production, IDENTITY_JWT_PUBLIC_KEY: '' })).toThrow('IDENTITY_JWT_PUBLIC_KEY');
    expect(() => readConfig({ ...production, JWT_ISSUER: '' })).toThrow('JWT_ISSUER');
    expect(() => readConfig({ ...production, IDENTITY_SVC_URL: '' })).toThrow('IDENTITY_SVC_URL');
    expect(() => readConfig({ ...production, INTERNAL_SERVICE_TOKEN: 'short' })).toThrow('INTERNAL_SERVICE_TOKEN');
  });
  it('parses and safely serializes strict cookies', () => {
    expect(parseCookies('a=hello%20there; b=value')).toEqual({ a: 'hello there', b: 'value' });
    expect(serializeCookie('cc_staff_token', 'abc', { maxAge: 50 })).toContain('HttpOnly; SameSite=Strict');
  });
  it('rejects cross-origin page requests', () => {
    const middleware = originCheck({ allowedOrigins: ['http://localhost:8002'] });
    const req = { method: 'POST', get: (name) => name === 'origin' ? 'https://evil.example' : undefined };
    let caught;
    middleware(req, {}, (error) => { caught = error; });
    expect(caught.code).toBe('ERR_CSRF');
  });
  it('redacts patient-like fields before writing structured logs', () => {
    let output = '';
    const logger = createLogger({ level: 'info', destination: { write: (chunk) => { output += chunk; } } });
    logger.info({ firstName: 'SyntheticName', phoneNumber: '671234567', password: 'SyntheticSecret' }, 'test');
    expect(output).not.toContain('SyntheticName');
    expect(output).not.toContain('671234567');
    expect(output).not.toContain('SyntheticSecret');
  });
});
