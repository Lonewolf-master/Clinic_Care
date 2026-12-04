import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createTokenVerifier } from '../../src/auth/authenticate.js';
import { loadConfig } from '../../src/config.js';
import { TEST_SCHEMA } from './db.js';

export const TEST_JWT_SECRET = 'test-only-secret-at-least-32-bytes-long!!';

export function createTestApp(pool, env = {}) {
  const config = loadConfig({ DB_SCHEMA: TEST_SCHEMA, API_DOCS_ENABLED: 'false', JWT_SECRET: TEST_JWT_SECRET, ...env });
  return createApp({ config, pool, verifyToken: createTokenVerifier(config.auth) });
}

/** HS256 test token shaped like identity-svc's (sub, role, username). */
export async function tokenFor(role, { userId = randomUUID(), claims = {} } = {}) {
  const token = await new SignJWT({ role, username: `${role.toLowerCase()}_user`, ...claims })
    .setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuedAt().setExpirationTime('10m')
    .sign(new TextEncoder().encode(TEST_JWT_SECRET));
  return token;
}

/** request(app) with a bearer token: as(app, token).post(path, body) */
export const as = (app, token) => ({
  get: (p) => request(app).get(p).set('Authorization', `Bearer ${token}`),
  post: (p, b) => request(app).post(p).set('Authorization', `Bearer ${token}`).send(b),
  patch: (p, b) => request(app).patch(p).set('Authorization', `Bearer ${token}`).send(b),
});

export const amoxicillin = (over = {}) => ({
  drugName: 'Amoxicillin 500mg', brandName: 'Amoxil', unit: 'capsule', category: 'Antibiotic',
  dosageForms: 'capsule, suspension', isControlledSubstance: false, minimumStockLevel: 20, ...over,
});

export const outbox = async (pool, eventType) => (await pool.query(
  `SELECT * FROM outbox_events ${eventType ? 'WHERE event_type = $1' : ''} ORDER BY created_at, outbox_id`, eventType ? [eventType] : [],
)).rows;
