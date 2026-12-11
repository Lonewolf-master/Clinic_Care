import { generateKeyPairSync } from 'node:crypto';
import { readdirSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createKeyStore } from '../src/auth/tokens.js';
import { loadConfig } from '../src/config.js';
import { loadOpenApi } from '../src/http/docs.js';
import { silentLogger } from '../src/logger.js';
import { ensureBootstrapAdmin } from '../src/users/bootstrap.js';
import { auditRows } from './helpers/app.js';
import { TEST_SCHEMA, resetDb, testPool } from './helpers/db.js';

const MIGRATIONS = readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql'));
const METHODS = ['get', 'put', 'post', 'patch', 'delete'];
const keysP = createKeyStore(loadConfig({}).jwt, { nodeEnv: 'test', logger: silentLogger });

function fakePool(applied, { down = false } = {}) {
  return {
    async query(sql) {
      if (down) throw new Error('connection refused');
      if (sql.includes('schema_migrations')) return { rows: applied.map((name) => ({ name })) };
      return { rows: [] };
    },
  };
}
const appWith = async (pool, env = { API_DOCS_ENABLED: 'false' }) =>
  createApp({ config: loadConfig(env), pool, keys: await keysP });

describe('health probes (AGENTS.md §10.2)', () => {
  it('/health/live is 200 without touching the database', async () => {
    const res = await request(await appWith(fakePool([], { down: true }))).get('/health/live');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ service: 'identity-svc', status: 'alive' });
  });

  it.each(['/health/ready', '/health'])('%s is 200 with the database up and all migrations applied', async (path) => {
    const res = await request(await appWith(fakePool(MIGRATIONS))).get(path);
    expect(res.status).toBe(200);
    expect(res.body.data.checks).toEqual({ database: 'up', migrations: 'applied' });
  });

  it('/health/ready is 503 while migrations are pending or the database is down', async () => {
    const pending = await request(await appWith(fakePool(MIGRATIONS.slice(0, -1)))).get('/health/ready');
    expect(pending.status).toBe(503);
    expect(pending.body.error).toMatchObject({ code: 'ERR_SERVICE_UNAVAILABLE', details: { checks: { migrations: 'pending' } } });
    const down = await request(await appWith(fakePool([], { down: true }))).get('/health/ready');
    expect(down.body.error.details.checks).toEqual({ database: 'down', migrations: 'unknown' });
  });

  it('unknown routes get the SRS-ERR-01 envelope', async () => {
    const res = await request(await appWith(fakePool([]))).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ status: 'error', error: { code: 'ERR_NOT_FOUND', message: 'No such endpoint', requestId: expect.any(String), timestamp: expect.any(String) } });
  });
});

describe('OpenAPI contract (AGENTS.md §7)', () => {
  const spec = loadOpenApi();
  const documented = Object.entries(spec.paths)
    .flatMap(([path, item]) => METHODS.filter((m) => item[m]).map((m) => `${m.toUpperCase()} ${path}`)).sort();

  /** Every route the app registers, read from Express's router stack. */
  async function registered() {
    const app = await appWith(fakePool([]));
    const out = [];
    const walk = (stack, prefix) => {
      for (const layer of stack) {
        if (layer.route) {
          for (const m of Object.keys(layer.route.methods)) out.push(`${m.toUpperCase()} ${prefix}${layer.route.path}`.replace(/:(\w+)/g, '{$1}').replace(/(.)\/$/, '$1'));
        } else if (layer.name === 'router' && layer.handle.stack) {
          const mount = layer.regexp.source.replace('^\\', '').replace('\\/?(?=\\/|$)', '').replace(/\\\//g, '/');
          walk(layer.handle.stack, prefix + mount);
        }
      }
    };
    walk(app._router.stack, '');
    return out.sort();
  }

  it('documents exactly the routes the service registers', async () => {
    expect(documented).toEqual(await registered());
  });

  it('every operation has an operationId, tag, summary, description and explicit public/secured status', () => {
    for (const [path, item] of Object.entries(spec.paths)) {
      for (const m of METHODS.filter((x) => item[x])) {
        const op = item[m];
        expect(op.operationId, path).toMatch(/^[a-z][A-Za-z]+$/);
        expect(op.tags?.length && op.summary && op.description?.length > 20, `${m} ${path}`).toBeTruthy();
        const isPublic = path.startsWith('/health') || ['/api/v1/auth/login', '/api/v1/auth/refresh', '/api/v1/auth/activate', '/api/v1/auth/jwks', '/api/v1/auth/mfa/setup', '/api/v1/auth/mfa/verify', '/api/v1/auth/forgot-password', '/api/v1/auth/verify-reset-code', '/api/v1/auth/reset-password', '/api/v1/auth/resend-reset-code'].includes(path);
        if (isPublic) expect(op.security, path).toEqual([]);
        else if (path.startsWith('/api/v1/internal/')) expect(op.security, path).toEqual([{ internalToken: [] }]);
        else if (path === '/api/v1/users/{id}' && m === 'get') expect(op.security, path).toEqual([{ bearerAuth: [] }, { internalToken: [] }]);
        else expect(op.security, path).toBeUndefined();
      }
    }
  });

  it('every $ref resolves', () => {
    for (const ref of JSON.stringify(spec).match(/"\$ref":"#\/[^"]+"/g) ?? []) {
      expect(ref.slice(10, -1).split('/').reduce((n, k) => n?.[k], spec), ref).toBeDefined();
    }
  });

  it('serves the contract and Swagger UI when API_DOCS_ENABLED, not in production', async () => {
    const on = await appWith(fakePool([]), { API_DOCS_ENABLED: 'true' });
    expect((await request(on).get('/docs/openapi.json')).body).toEqual(spec);
    expect((await request(on).get('/docs/').redirects(1)).text).toMatch(/swagger-ui/i);
    const prod = await appWith(fakePool([]), { NODE_ENV: 'production' });
    expect((await request(prod).get('/docs/openapi.json')).status).toBe(404);
  });
});

describe('configuration guards (configuration.md, SRS-SEC-08, OD-02)', () => {
  it.each([
    [{ BCRYPT_COST: '10' }, /BCRYPT_COST/],
    [{ JWT_ALG: 'HS256', JWT_SECRET: 'short' }, /256 bits/],
    [{ MFA_METHOD: 'SMS_OTP' }, /OD-02/],
    [{ JWT_ALG: 'none' }, /JWT_ALG/],
    [{ INTERNAL_SERVICE_TOKEN: 'short' }, /32 bytes/],
  ])('refuses %o', (env, msg) => {
    expect(() => loadConfig(env)).toThrow(msg);
  });

  it('defaults follow the [PROPOSED] SRS values', () => {
    expect(loadConfig({})).toMatchObject({
      accessTokenTtlSec: 900, refreshTokenTtlSec: 28_800, idleTimeoutSec: 1800, bcryptCost: 12,
      mfaMethod: 'NONE', jwt: { audience: 'cliniccare-staff-apis' },
    });
  });

  it('requires a real signing key in production', async () => {
    await expect(createKeyStore(loadConfig({}).jwt, { nodeEnv: 'production', logger: silentLogger })).rejects.toThrow(/JWT_PRIVATE_KEY/);
  });

  it('accepts a one-line JWT_PRIVATE_KEY with literal \\n escapes (env file / compose form)', async () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    const oneLine = privateKey.trim().split('\n').join('\\n');
    const cfg = loadConfig({ JWT_PRIVATE_KEY: oneLine });
    expect(cfg.jwt.privateKey).toBe(privateKey.trim());
    const keys = await createKeyStore(cfg.jwt, { nodeEnv: 'production', logger: silentLogger });
    expect(keys.jwks.keys).toHaveLength(1);
  });

  it('HS256 publishes an empty key set', async () => {
    const keys = await createKeyStore(loadConfig({ JWT_ALG: 'HS256', JWT_SECRET: 'x'.repeat(32) }).jwt, { nodeEnv: 'test', logger: silentLogger });
    expect(keys.jwks).toEqual({ keys: [] });
  });
});

describe('bootstrap Admin (migrations.md V005)', () => {
  let pool;
  beforeAll(() => { pool = testPool(); });
  afterAll(async () => { await pool?.end(); });
  beforeEach(async () => { await resetDb(); });

  const cfg = (env) => loadConfig({ DB_SCHEMA: TEST_SCHEMA, ...env });
  const logger = () => ({ ...silentLogger, info: vi.fn(), warn: vi.fn() });

  it('creates one ADMIN that must change its password and has MFA flagged, audited as SYSTEM', async () => {
    const config = cfg({ BOOTSTRAP_ADMIN_USERNAME: 'clinic_admin', BOOTSTRAP_ADMIN_PASSWORD: 'First-Admin-1!' });
    expect(await ensureBootstrapAdmin({ pool, config, logger: logger() })).toBe('created');
    expect(await ensureBootstrapAdmin({ pool, config, logger: logger() })).toBe('exists');
    const { rows } = await pool.query('SELECT * FROM users');
    expect(rows).toEqual([expect.objectContaining({ username: 'clinic_admin', role: 'ADMIN', must_change_password: true, mfa_enabled: true })]);
    const [audit] = await auditRows(pool, 'USER_CREATED');
    expect(audit).toMatchObject({ role: 'SYSTEM', resource_id: rows[0].user_id, details: { bootstrap: true, role: 'ADMIN' } });
  });

  it('warns and does nothing without credentials; refuses weak ones', async () => {
    const log = logger();
    expect(await ensureBootstrapAdmin({ pool, config: cfg({}), logger: log })).toBe('skipped');
    expect(log.warn).toHaveBeenCalled();
    await expect(ensureBootstrapAdmin({
      pool, config: cfg({ BOOTSTRAP_ADMIN_USERNAME: 'clinic_admin', BOOTSTRAP_ADMIN_PASSWORD: 'weakpass' }), logger: log,
    })).rejects.toThrow(/SRS-BRL-08/);
  });
});
