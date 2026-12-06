// WHAT: Verifies cookies, origin checks, configuration validation, and log redaction.
// COVERS: R8 privacy, realm configuration, and CSRF protections
// USES: security middleware utilities
import { describe, expect, it } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { readConfig } from '../../src/config/env.js';
import { parseCookies, serializeCookie } from '../../src/lib/cookies.js';
import { originCheck } from '../../src/middleware/origin-check.js';
import { createLogger } from '../../src/lib/logger.js';

const valid = { JWKS_URL: 'http://identity-service:3002/api/v1/auth/jwks', JWKS_ALLOW_HTTP: 'true', JWT_ISSUER: 'identity-svc',
  PATIENT_JWT_SECRET: 'patient-secret-with-more-than-thirty-two-bytes',
  OTP_HMAC_SECRET: 'otp-secret-with-more-than-thirty-two-bytes' };
describe('security utility behavior', () => {
  it('requires identity JWKS settings and long portal secrets, and keeps the portal off without them', () => {
    expect(readConfig(valid)).toMatchObject({ jwtIssuer: 'identity-svc', staffJwtAudience: undefined, portalEnabled: true });
    expect(() => readConfig({ ...valid, OTP_HMAC_SECRET: 'tiny' })).toThrow('OTP_HMAC_SECRET');
    expect(() => readConfig({ ...valid, JWKS_URL: '' })).toThrow('JWKS_URL');
    const staffOnly = readConfig({ JWKS_URL: valid.JWKS_URL, JWKS_ALLOW_HTTP: 'true', JWT_ISSUER: valid.JWT_ISSUER });
    expect(staffOnly).toMatchObject({ portalEnabled: false, patientJwtSecret: undefined, otpHmacSecret: undefined });
    expect(readConfig({ ...valid, STAFF_JWT_AUDIENCE: 'clinic' })).toMatchObject({ staffJwtAudience: 'clinic' });
  });
  it('refuses a plain-http JWKS on another host unless pinned or explicitly allowed', () => {
    const { JWKS_ALLOW_HTTP, ...noOptIn } = valid;
    expect(() => readConfig(noOptIn)).toThrow('JWKS_URL must use https');
    expect(() => readConfig({ ...noOptIn, JWKS_ALLOW_HTTP: 'yes' })).toThrow('JWKS_URL must use https');
    expect(readConfig({ ...noOptIn, JWKS_URL: 'https://identity.example/api/v1/auth/jwks' }).jwksUrl).toMatch(/^https:/);
    expect(readConfig({ ...noOptIn, JWKS_URL: 'http://localhost:3002/api/v1/auth/jwks' }).jwksUrl).toMatch(/localhost/);
    expect(readConfig({ ...noOptIn, JWKS_URL: 'http://[::1]:3002/api/v1/auth/jwks' }).jwksUrl).toMatch(/::1/);
  });
  it('accepts a pinned RSA public key instead of the network JWKS', () => {
    const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' });
    const { JWKS_URL, JWKS_ALLOW_HTTP, ...noJwks } = valid;
    const pinned = readConfig({ ...noJwks, STAFF_JWT_PUBLIC_KEY: pem });
    expect(pinned).toMatchObject({ jwksUrl: undefined, staffPublicKey: pem.trim() });
    // a pinned key wins: the network JWKS is then not used, so its http rule does not apply
    expect(readConfig({ ...noJwks, JWKS_URL, STAFF_JWT_PUBLIC_KEY: pem }).jwksUrl).toBeUndefined();
    // single-line form with escaped newlines, as some secret stores deliver it
    expect(readConfig({ ...noJwks, STAFF_JWT_PUBLIC_KEY: pem.trim().replace(/\n/g, '\\n') }).staffPublicKey).toBe(pem.trim());
    expect(() => readConfig({ ...noJwks, STAFF_JWT_PUBLIC_KEY: 'not a key' })).toThrow('STAFF_JWT_PUBLIC_KEY');
    const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ type: 'spki', format: 'pem' });
    expect(() => readConfig({ ...noJwks, STAFF_JWT_PUBLIC_KEY: ec })).toThrow('STAFF_JWT_PUBLIC_KEY');
  });
  it('keeps configured secrets byte-for-byte, including surrounding spaces', () => {
    const padded = '  patient-secret-with-more-than-thirty-two-bytes  ';
    expect(readConfig({ ...valid, PATIENT_JWT_SECRET: padded }).patientJwtSecret).toBe(padded);
    expect(readConfig({ ...valid, PATIENT_JWT_SECRET: '   ', OTP_HMAC_SECRET: '' }).portalEnabled).toBe(false);
  });
  it('gives patient tokens the base release issuer (JWT_ISSUER) unless PATIENT_JWT_ISSUER overrides it', () => {
    expect(readConfig(valid).patientJwtIssuer).toBe('identity-svc');
    expect(readConfig({ ...valid, PATIENT_JWT_ISSUER: 'patient-svc' }).patientJwtIssuer).toBe('patient-svc');
    expect(readConfig({ ...valid, PATIENT_JWT_ISSUER: '' }).patientJwtIssuer).toBeUndefined();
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
