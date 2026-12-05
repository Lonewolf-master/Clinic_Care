import { readdirSync } from 'node:fs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createTokenVerifier } from '../src/auth/authenticate.js';
import { loadConfig } from '../src/config.js';
import { loadOpenApi } from '../src/http/docs.js';
import { TEST_JWT_SECRET, TEST_PHI_KEY } from './helpers/app.js';

const MIGRATIONS = readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql'));
const METHODS = ['get', 'put', 'post', 'patch', 'delete'];

function fakePool(applied, { down = false } = {}) {
  return {
    async query(sql) {
      if (down) throw new Error('connection refused');
      if (sql.includes('schema_migrations')) return { rows: applied.map((name) => ({ name })) };
      return { rows: [] };
    },
  };
}
const appWith = (pool, env = { API_DOCS_ENABLED: 'false' }) => {
  const config = loadConfig({ JWT_SECRET: TEST_JWT_SECRET, CLINICAL_PHI_ENCRYPTION_KEY: TEST_PHI_KEY, ...env });
  return createApp({ config, pool, verifyToken: createTokenVerifier(config.auth) });
};

describe('health probes', () => {
  it('/health/live never touches the database', async () => {
    const res = await request(appWith(fakePool([], { down: true }))).get('/health/live');
    expect(res.body.data).toEqual({ service: 'clinical-svc', status: 'alive' });
  });
  it.each(['/health/ready', '/health'])('%s: 200 when ready, 503 with pending migrations or no database', async (path) => {
    expect((await request(appWith(fakePool(MIGRATIONS))).get(path)).status).toBe(200);
    const pending = await request(appWith(fakePool(MIGRATIONS.slice(0, -1)))).get(path);
    expect(pending.status).toBe(503);
    expect(pending.body.error.details.checks).toEqual({ database: 'up', migrations: 'pending' });
    expect((await request(appWith(fakePool([], { down: true }))).get(path)).body.error.details.checks.database).toBe('down');
  });
  it('unknown routes get the error envelope', async () => {
    expect((await request(appWith(fakePool([]))).get('/nope')).body.error.code).toBe('ERR_NOT_FOUND');
  });
});

describe('OpenAPI contract (AGENTS.md §7)', () => {
  const spec = loadOpenApi();
  const documented = Object.entries(spec.paths)
    .flatMap(([p, item]) => METHODS.filter((m) => item[m]).map((m) => `${m.toUpperCase()} ${p}`)).sort();

  function registered() {
    const out = [];
    const walk = (stack, prefix) => {
      for (const layer of stack) {
        if (layer.route) {
          for (const m of Object.keys(layer.route.methods)) {
            out.push(`${m.toUpperCase()} ${prefix}${layer.route.path}`.replace(/:(\w+)/g, '{$1}').replace(/(.)\/$/, '$1'));
          }
        } else if (layer.name === 'router' && layer.handle.stack) {
          const mount = layer.regexp.source.replace('^\\', '').replace('\\/?(?=\\/|$)', '').replace(/\\\//g, '/');
          walk(layer.handle.stack, prefix + mount);
        }
      }
    };
    walk(appWith(fakePool([]))._router.stack, '');
    return out.sort();
  }

  it('documents exactly the routes the service registers', () => {
    expect(documented).toEqual(registered());
  });

  it('every operation has an operationId, tag, summary, description, requirement ids and explicit security', () => {
    for (const [p, item] of Object.entries(spec.paths)) {
      for (const m of METHODS.filter((x) => item[x])) {
        const op = item[m];
        expect(op.operationId, p).toMatch(/^[a-z][A-Za-z]+$/);
        expect(op.tags?.length && op.summary && op.description?.length > 20, `${m} ${p}`).toBeTruthy();
        if (p.startsWith('/health')) expect(op.security).toEqual([]);
        else if (p.startsWith('/api/v1/internal/')) expect(op.security, p).toEqual([{ internalToken: [] }]);
        else {
          expect(op.security, p).toBeUndefined();
          expect(op['x-requirements']?.length, p).toBeGreaterThan(0);
        }
      }
    }
  });

  it('every $ref resolves', () => {
    for (const ref of JSON.stringify(spec).match(/"\$ref":"#\/[^"]+"/g) ?? []) {
      expect(ref.slice(10, -1).split('/').reduce((n, k) => n?.[k], spec), ref).toBeDefined();
    }
  });

  it('serves the contract and Swagger UI when enabled, not in production', async () => {
    const on = appWith(fakePool([]), { API_DOCS_ENABLED: 'true' });
    expect((await request(on).get('/docs/openapi.json')).body).toEqual(spec);
    const prod = appWith(fakePool([]), { NODE_ENV: 'production', JWKS_URL: 'http://identity/jwks' });
    expect((await request(prod).get('/docs/openapi.json')).status).toBe(404);
  });
});

describe('configuration guards', () => {
  const ok = { JWT_SECRET: 'x'.repeat(40), CLINICAL_PHI_ENCRYPTION_KEY: TEST_PHI_KEY };
  it.each([
    [{ CLINICAL_PHI_ENCRYPTION_KEY: TEST_PHI_KEY }, /JWKS_URL/],
    [{ ...ok, NODE_ENV: 'production' }, /required when NODE_ENV=production/],
    [{ ...ok, INTERNAL_SERVICE_TOKEN: 'short' }, /32 bytes/],
    [{ ...ok, DB_SCHEMA: 'Bad-Name' }, /DB_SCHEMA/],
    [{ JWT_SECRET: 'x'.repeat(40) }, /CLINICAL_PHI_ENCRYPTION_KEY is required/],
    [{ ...ok, CLINICAL_PHI_ENCRYPTION_KEY: 'short' }, /32 bytes/],
  ])('refuses %o', (env, msg) => {
    expect(() => loadConfig(env)).toThrow(msg);
  });
  it('defaults: port 3003, schema clinical_svc, no patient lookup', () => {
    expect(loadConfig(ok)).toMatchObject({ port: 3003, dbSchema: 'clinical_svc', clients: { patientSvcUrl: '' } });
  });
  it('refuses a relative PATIENT_SVC_URL', () => {
    expect(() => loadConfig({ ...ok, PATIENT_SVC_URL: 'http://patient-service:5001' })).not.toThrow();
    expect(() => loadConfig({ ...ok, PATIENT_SVC_URL: '/patients' })).toThrow(/absolute URL/);
  });
});
