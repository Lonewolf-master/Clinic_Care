import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createTokenVerifier } from '../../src/auth/authenticate.js';
import { loadConfig } from '../../src/config.js';
import { TEST_SCHEMA } from './db.js';

export const TEST_JWT_SECRET = 'test-only-secret-at-least-32-bytes-long!!';
export const TEST_PHI_KEY = 'a'.repeat(64);
export const TEST_INTERNAL_TOKEN = 'i'.repeat(40);

export const testConfig = (env = {}) => loadConfig({
  DB_SCHEMA: TEST_SCHEMA, API_DOCS_ENABLED: 'false', JWT_SECRET: TEST_JWT_SECRET,
  CLINICAL_PHI_ENCRYPTION_KEY: TEST_PHI_KEY, INTERNAL_SERVICE_TOKEN: TEST_INTERNAL_TOKEN, ...env,
});

/** Patient Service stand-in: every patient ACTIVE unless listed; records the calls it received. */
export function fakePatients(statuses = {}) {
  const calls = [];
  return {
    enabled: true,
    calls,
    async patientStatus(patientId, ctx) {
      calls.push({ patientId, ...ctx });
      const s = statuses[patientId] ?? 'ACTIVE';
      if (s instanceof Error) throw s;
      return s;
    },
  };
}

export function createTestApp(pool, { env = {}, patients = fakePatients(), ...deps } = {}) {
  const config = testConfig(env);
  return createApp({ config, pool, verifyToken: createTokenVerifier(config.auth), patients, ...deps });
}

/** HS256 test token shaped like identity-svc's (sub, role, username). */
export async function tokenFor(role, { userId = randomUUID(), claims = {} } = {}) {
  return new SignJWT({ role, username: `${role.toLowerCase()}_user`, ...claims })
    .setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuedAt().setExpirationTime('10m')
    .sign(new TextEncoder().encode(TEST_JWT_SECRET));
}

/** request(app) with a bearer token. */
export const as = (app, token) => ({
  get: (p) => request(app).get(p).set('Authorization', `Bearer ${token}`),
  post: (p, b) => request(app).post(p).set('Authorization', `Bearer ${token}`).send(b),
  put: (p, b) => request(app).put(p).set('Authorization', `Bearer ${token}`).send(b),
  delete: (p) => request(app).delete(p).set('Authorization', `Bearer ${token}`),
});

export const outbox = async (pool, eventType) => (await pool.query(
  `SELECT * FROM outbox_events ${eventType ? 'WHERE event_type = $1' : ''} ORDER BY created_at, outbox_id`, eventType ? [eventType] : [],
)).rows;

export const audits = async (pool) => (await outbox(pool, 'audit.recorded.v1')).map((r) => r.payload);
