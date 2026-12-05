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
  LAB_PHI_ENCRYPTION_KEY: TEST_PHI_KEY, INTERNAL_SERVICE_TOKEN: TEST_INTERNAL_TOKEN, ...env,
});

export function createTestApp(pool, env = {}) {
  const config = testConfig(env);
  return createApp({ config, pool, verifyToken: createTokenVerifier(config.auth) });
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
});

export const haemoglobin = (over = {}) => ({
  testCode: 'HB', testName: 'Haemoglobin', specimenType: 'Blood', turnaroundTimeMinutes: 60,
  referenceRangeLow: 11.5, referenceRangeHigh: 16.5, referenceRangeUnit: 'g/dL', ...over,
});

export const outbox = async (pool, eventType) => (await pool.query(
  `SELECT * FROM outbox_events ${eventType ? 'WHERE event_type = $1' : ''} ORDER BY created_at, outbox_id`, eventType ? [eventType] : [],
)).rows;

/** lab.request.created.v1 as the Clinical Service sends it. */
export const labEvent = (testId, over = {}, envelope = {}) => ({
  eventId: randomUUID(), eventType: 'lab.request.created.v1', occurredAt: new Date().toISOString(),
  data: {
    labRequestId: randomUUID(), encounterId: randomUUID(), patientId: randomUUID(), testId, testCode: 'HB',
    urgency: 'ROUTINE', requestedBy: randomUUID(), requestedAt: new Date().toISOString(),
    clinicalNotes: 'Fatigue, check for anaemia', ...over,
  },
  ...envelope,
});

export const sendEvent = (app, body, token = TEST_INTERNAL_TOKEN) => request(app).post('/api/v1/internal/events')
  .set('X-Internal-Token', token).set('X-Service-Name', 'clinical-svc').send(body);
