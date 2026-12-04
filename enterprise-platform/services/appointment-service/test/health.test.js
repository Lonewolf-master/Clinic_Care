import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const config = loadConfig({ API_DOCS_ENABLED: 'false' });
/** A fake pool: SELECT 1 answers; schema_migrations lists the given names. */
function fakePool(applied, { down = false } = {}) {
  return {
    async query(sql) {
      if (down) throw new Error('connection refused');
      if (sql.includes('schema_migrations')) return { rows: applied.map((name) => ({ name })) };
      return { rows: [{ '?column?': 1 }] };
    },
  };
}
const { readdirSync } = await import('node:fs');
const MIGRATIONS = readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql'));

describe('health probes (AGENTS.md §10.2)', () => {
  it('/health/live is 200 without touching the database', async () => {
    const res = await request(createApp({ config, pool: fakePool([], { down: true }) })).get('/health/live');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ service: 'appointment-svc', status: 'alive' });
  });

  it.each(['/health/ready', '/health'])('%s is 200 when the database answers and all migrations are applied', async (path) => {
    const res = await request(createApp({ config, pool: fakePool(MIGRATIONS) })).get(path);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ service: 'appointment-svc', status: 'ready', checks: { database: 'up', migrations: 'applied' } });
    expect(res.body.meta.requestId).toEqual(expect.any(String));
  });

  it('/health/ready is 503 while migrations are pending', async () => {
    const res = await request(createApp({ config, pool: fakePool(MIGRATIONS.slice(0, -1)) })).get('/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.error).toMatchObject({ code: 'SERVICE_UNAVAILABLE', details: { checks: { database: 'up', migrations: 'pending' } } });
  });

  it('/health/ready is 503 when the database is down', async () => {
    const res = await request(createApp({ config, pool: fakePool([], { down: true }) })).get('/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.error.details.checks).toEqual({ database: 'down', migrations: 'unknown' });
  });
});
