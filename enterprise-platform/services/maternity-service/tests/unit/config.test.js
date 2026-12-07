import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config.js';

const base = {
  DATABASE_URL: 'postgres://maternity:test@localhost:5432/maternity_test',
  STAFF_JWT_SECRET: '0123456789abcdef0123456789abcdef',
};

const identity = { JWKS_URL: 'http://identity-service:3002/api/v1/auth/jwks', JWKS_ALLOW_HTTP: 'true', JWT_ISSUER: 'identity-svc' };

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

  it('refuses a plain-http JWKS on another host unless explicitly allowed', () => {
    const { JWKS_ALLOW_HTTP, ...noOptIn } = { DATABASE_URL: base.DATABASE_URL, ...identity };
    expect(() => loadConfig(noOptIn)).toThrow(/JWKS_URL must use https/);
    expect(() => loadConfig({ ...noOptIn, JWKS_ALLOW_HTTP: 'yes' })).toThrow();
    expect(loadConfig({ ...noOptIn, JWKS_URL: 'https://identity.example.test/jwks' }).jwksUrl).toMatch(/^https:/);
    expect(loadConfig({ ...noOptIn, JWKS_URL: 'http://localhost:3002/api/v1/auth/jwks' }).jwksUrl).toMatch(/localhost/);
    expect(loadConfig({ ...noOptIn, JWKS_ALLOW_HTTP }).jwksUrl).toBe(identity.JWKS_URL);
  });

  it('treats empty opt-in flags (as left by the env template) as unset, never as true', () => {
    const config = loadConfig({ ...base, JWKS_ALLOW_HTTP: '', EVENT_BUS_OPTIONAL: '', EVENT_BUS_ALLOW_HTTP: '' });
    expect(config.jwksUrl).toBeUndefined();
    expect(() => loadConfig({ DATABASE_URL: base.DATABASE_URL, ...identity, JWKS_ALLOW_HTTP: '' })).toThrow(/JWKS_URL must use https/);
    expect(() => loadConfig({ DATABASE_URL: base.DATABASE_URL, ...identity, NODE_ENV: 'production', EVENT_BUS_OPTIONAL: '' })).toThrow(/EVENT_BUS_URL/);
  });

  it('sends the event-bus token only over https, to localhost, or with an explicit isolated-network opt-in', () => {
    const bus = { ...base, EVENT_BUS_TOKEN: 'bus-token' };
    expect(() => loadConfig({ ...bus, EVENT_BUS_URL: 'http://events.internal:9000/events' })).toThrow(/must use https when EVENT_BUS_TOKEN/);
    expect(loadConfig({ ...bus, EVENT_BUS_URL: 'https://events.example.test/events' }).eventBusToken).toBe('bus-token');
    expect(loadConfig({ ...bus, EVENT_BUS_URL: 'http://localhost:9000/events' }).eventBusUrl).toMatch(/localhost/);
    expect(loadConfig({ ...bus, EVENT_BUS_URL: 'http://events.internal:9000/events', EVENT_BUS_ALLOW_HTTP: 'true' }).eventBusUrl).toMatch(/events\.internal/);
    // without a token nothing secret is sent, so plain http stays allowed as before
    expect(loadConfig({ ...base, EVENT_BUS_URL: 'http://events.internal:9000/events' }).eventBusUrl).toMatch(/events\.internal/);
  });

  it('forwards staff tokens to PatientService only over https, to localhost, or with an explicit opt-in', () => {
    expect(loadConfig(base).patientServiceUrl).toBe('http://localhost:8002');
    expect(() => loadConfig({ ...base, PATIENT_SERVICE_URL: 'http://patient-service:8002' })).toThrow(/PATIENT_SERVICE_URL must use https/);
    expect(() => loadConfig({ ...base, PATIENT_SERVICE_URL: 'http://patient-service:8002', PATIENT_SERVICE_ALLOW_HTTP: '' })).toThrow(/must use https/);
    expect(loadConfig({ ...base, PATIENT_SERVICE_URL: 'http://patient-service:8002', PATIENT_SERVICE_ALLOW_HTTP: 'true' }).patientServiceUrl)
      .toBe('http://patient-service:8002');
    expect(loadConfig({ ...base, PATIENT_SERVICE_URL: 'https://patients.example.test' }).patientServiceUrl).toBe('https://patients.example.test');
  });

  it('needs JWKS_URL or a local secret, and JWKS_URL plus an issuer in production', () => {
    expect(() => loadConfig({ DATABASE_URL: base.DATABASE_URL })).toThrow(/JWKS_URL is required/);
    expect(loadConfig(base).staffJwtAudience).toBe('cliniccare-staff-portal');
    const production = { ...base, NODE_ENV: 'production', EVENT_BUS_OPTIONAL: 'true' };
    expect(() => loadConfig(production)).toThrow(/JWKS_URL is required when NODE_ENV=production/);
    expect(() => loadConfig({ ...production, JWKS_URL: identity.JWKS_URL, JWKS_ALLOW_HTTP: 'true' })).toThrow(/JWT_ISSUER is required/);
  });
});
