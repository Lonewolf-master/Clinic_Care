import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config.js';

const base = {
  DATABASE_URL: 'postgres://maternity:test@localhost:5432/maternity_test',
  STAFF_JWT_SECRET: '0123456789abcdef0123456789abcdef',
};

const identity = { JWKS_URL: 'http://identity-service:3002/api/v1/auth/jwks', JWT_ISSUER: 'identity-svc' };

describe('configuration decisions', () => {
  it('pins the service schema and defaults clinical extensions off', () => {
    const config = loadConfig(base);
    expect(config.dbSchema).toBe('maternity_db');
    expect(config.ancProtocols).toEqual([]);
    expect(config.partographEnabled).toBe(false);
    expect(config.deliveryCaptureEnabled).toBe(false);
  });

  it('rejects short secrets and malformed protocol configuration', () => {
    expect(() => loadConfig({ ...base, STAFF_JWT_SECRET: 'short' })).toThrow(/32 bytes/i);
    expect(() => loadConfig({ ...base, ANC_PROTOCOLS_JSON: '{' })).toThrow(/valid JSON/i);
    expect(() => loadConfig({ ...base, PARTOGRAPH_ENABLED: 'true' })).toThrow(/approved PARTOGRAPH_TEMPLATE_JSON/i);
  });

  it('requires outbound event transport in production unless explicitly optional', () => {
    const production = { DATABASE_URL: base.DATABASE_URL, NODE_ENV: 'production', ...identity };
    expect(() => loadConfig(production)).toThrow(/EVENT_BUS_URL/i);
    expect(loadConfig({ ...production, EVENT_BUS_URL: 'https://events.example.test' }).eventBusUrl)
      .toBe('https://events.example.test');
    expect(loadConfig({ ...production, EVENT_BUS_OPTIONAL: 'true' }).eventBusUrl).toBe('');
  });

  it('verifies identity-service tokens via JWKS: issuer from JWT_ISSUER, no audience, no shared secret', () => {
    const config = loadConfig({ DATABASE_URL: base.DATABASE_URL, ...identity });
    expect(config).toMatchObject({ jwksUrl: identity.JWKS_URL, staffJwtIssuer: 'identity-svc', staffJwtSecret: undefined });
    expect(config.staffJwtAudience).toBeUndefined();
    expect(loadConfig({ ...base, ...identity, STAFF_JWT_AUDIENCE: 'maternity' }).staffJwtAudience).toBe('maternity');
    expect(() => loadConfig({ ...identity, DATABASE_URL: base.DATABASE_URL, JWKS_URL: 'ftp://identity/jwks' })).toThrow(/JWKS_URL/);
  });

  it('needs JWKS_URL or a local secret, and JWKS_URL plus an issuer in production', () => {
    expect(() => loadConfig({ DATABASE_URL: base.DATABASE_URL })).toThrow(/JWKS_URL is required/);
    expect(loadConfig(base).staffJwtAudience).toBe('cliniccare-staff-portal');
    const production = { ...base, NODE_ENV: 'production', EVENT_BUS_OPTIONAL: 'true' };
    expect(() => loadConfig(production)).toThrow(/JWKS_URL is required when NODE_ENV=production/);
    expect(() => loadConfig({ ...production, JWKS_URL: identity.JWKS_URL })).toThrow(/JWT_ISSUER is required/);
  });
});
