import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config.js';

const base = {
  DATABASE_URL: 'postgres://maternity:test@localhost:5432/maternity_test',
  STAFF_JWT_SECRET: '0123456789abcdef0123456789abcdef',
};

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

  it('requires outbound event transport in production', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production' })).toThrow(/EVENT_BUS_URL/i);
    expect(loadConfig({ ...base, NODE_ENV: 'production', EVENT_BUS_URL: 'https://events.example.test' }).eventBusUrl)
      .toBe('https://events.example.test');
  });
});
