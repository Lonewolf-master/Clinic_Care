import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { exportSPKI, generateKeyPair, SignJWT } from 'jose';
import { createApp } from '../src/app.js';
import { authorize, createTokenVerifier } from '../src/auth/authenticate.js';
import { ALL_ROLES, PERMISSIONS } from '../src/auth/permissions.js';
import { loadConfig } from '../src/config.js';
import { sendSuccess } from '../src/http/envelope.js';
import { badRequest } from '../src/http/errors.js';
import { bearer, makeToken, verifyToken } from './helpers/auth.js';

/**
 * CC-M2-SPEC-v1.0 §1.4 Role Access Matrix, transcribed independently of
 * src/auth/permissions.js so a mistake in one is caught by the other.
 * Columns: Doctor, Nurse, Lab Tech, Pharmacy Tech, Cashier, Admin.
 */
const SPEC_MATRIX = {
  BOOK_APPOINTMENT: [0, 1, 0, 0, 0, 1],
  MODIFY_APPOINTMENT: [0, 1, 0, 0, 0, 1],
  // Not in SPEC §1.4 — from CONS (api.md §3 / security-privacy.md §1):
  VIEW_APPOINTMENT_HISTORY: [1, 1, 0, 0, 0, 1], // Doctor own only (checked in the service)
  CANCEL_QUEUE_ENTRY: [0, 1, 0, 0, 0, 0], // CMP-APT-010; Admin override open under OD-M2-18
  CANCEL_APPOINTMENT: [0, 1, 0, 0, 0, 1],
  CHECK_IN: [0, 1, 0, 0, 0, 1],
  VIEW_QUEUE: [1, 1, 0, 0, 0, 1],
  CALL_NEXT: [1, 0, 0, 0, 0, 0],
  MARK_NO_SHOW: [0, 1, 0, 0, 0, 1],
  ADD_WALK_IN: [0, 1, 0, 0, 0, 1],
  CONFIGURE_SCHEDULE: [0, 0, 0, 0, 0, 1],
  VIEW_CALENDAR: [1, 1, 0, 0, 1, 1],
  READ_SCHEDULE_CONFIG: [1, 1, 1, 1, 1, 1],
};
const COLUMNS = ['DOCTOR', 'NURSE', 'LABORATORY', 'PHARMACY', 'CASHIER', 'ADMIN'];

const config = loadConfig({});
const pool = { query: async () => ({ rows: [] }) };

/** Test app with one probe route per action, plus routes exercising the envelope. */
function buildApp() {
  const probes = (router) => {
    for (const action of Object.keys(PERMISSIONS)) {
      router.get(`/probe/${action}`, authorize(action), (req, res) => sendSuccess(req, res, { ok: true }));
    }
    router.get('/probe-error', (_req, _res, next) => next(badRequest('SLOT_UNAVAILABLE', 'Doctor has an existing appointment at this time slot')));
    router.get('/probe-crash', () => { throw new Error('boom'); });
  };
  return createApp({ config, pool, verifyToken, routes: [probes] });
}

describe('role access matrix (§1.4)', () => {
  it('permissions.js covers exactly the actions in the spec matrix', () => {
    expect(Object.keys(PERMISSIONS).sort()).toEqual(Object.keys(SPEC_MATRIX).sort());
    expect(ALL_ROLES).toEqual(COLUMNS);
  });

  const app = buildApp();
  for (const [action, cells] of Object.entries(SPEC_MATRIX)) {
    COLUMNS.forEach((role, i) => {
      const expected = cells[i] ? 200 : 403;
      it(`${role} → ${action} = ${expected}`, async () => {
        const res = await request(app).get(`/api/probe/${action}`).set('Authorization', await bearer({ role }));
        expect(res.status).toBe(expected);
        if (expected === 403) expect(res.body.error.code).toBe('FORBIDDEN');
      });
    });
  }
});

describe('authentication', () => {
  const app = buildApp();

  it('verifies pinned Identity keys and requires the configured issuer and staff audience', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    const pem = await exportSPKI(publicKey);
    const verifier = createTokenVerifier({
      ...loadConfig({
        IDENTITY_JWT_PUBLIC_KEY: pem.replace(/\n/g, '\\n'),
        JWT_ISSUER: 'identity-svc',
        STAFF_API_AUDIENCE: 'cliniccare-staff-apis',
      }),
    });
    const sign = async (audience) => {
      const token = new SignJWT({ role: 'NURSE' })
        .setProtectedHeader({ alg: 'RS256' })
        .setIssuer('identity-svc')
        .setSubject('00000000-0000-4000-8000-000000000001')
        .setIssuedAt()
        .setExpirationTime('5m');
      if (audience) token.setAudience(audience);
      return token.sign(privateKey);
    };

    await expect(verifier(await sign('cliniccare-staff-apis'))).resolves.toMatchObject({ role: 'NURSE' });
    await expect(verifier(await sign('other-service'))).rejects.toThrow();
    await expect(verifier(await sign(''))).rejects.toThrow();
  });

  it('vetoes a denied action for an otherwise permitted role while allowing other actions', async () => {
    const token = await bearer({ role: 'NURSE', deniedPermissions: ['CHECK_IN'] });
    const denied = await request(app).get('/api/probe/CHECK_IN').set('Authorization', token);
    const unaffected = await request(app).get('/api/probe/VIEW_QUEUE').set('Authorization', token);

    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
    expect(unaffected.status).toBe(200);
  });

  it('limits a NURSE to the narrow Reception allow-list before role checks', async () => {
    const token = await bearer({
      role: 'NURSE',
      permissions: ['register', 'search', 'BOOK_APPOINTMENT', 'CHECK_IN', 'VIEW_QUEUE'],
    });
    const allowedAppointmentAction = await request(app).get('/api/probe/BOOK_APPOINTMENT').set('Authorization', token);
    const allowedQueueAction = await request(app).get('/api/probe/VIEW_QUEUE').set('Authorization', token);
    const excludedNurseAction = await request(app).get('/api/probe/MODIFY_APPOINTMENT').set('Authorization', token);

    expect(allowedAppointmentAction.status).toBe(200);
    expect(allowedQueueAction.status).toBe(200);
    expect(excludedNurseAction.status).toBe(403);
  });

  it('keeps legacy tokens without deniedPermissions working', async () => {
    expect((await request(app).get('/api/probe/VIEW_QUEUE').set('Authorization', await bearer({ role: 'NURSE' }))).status).toBe(200);
  });

  it('rejects a request with no token with 401', async () => {
    const res = await request(app).get('/api/probe/VIEW_QUEUE');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a token signed with the wrong secret', async () => {
    const token = await makeToken({ role: 'ADMIN', secret: 'wrong-secret' });
    const res = await request(app).get('/api/probe/VIEW_QUEUE').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const token = await makeToken({ role: 'ADMIN', expiresIn: '-1m' });
    const res = await request(app).get('/api/probe/VIEW_QUEUE').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it('rejects an unknown role or non-UUID subject', async () => {
    for (const opts of [{ role: 'Janitor' }, { role: 'ADMIN', sub: 'not-a-uuid' }]) {
      const res = await request(app).get('/api/probe/VIEW_QUEUE').set('Authorization', await bearer(opts));
      expect(res.status).toBe(401);
    }
  });

  it('keeps the health probe open without a token', async () => {
    const res = await request(app).get('/health/live');
    expect(res.status).toBe(200);
  });
});

describe('response envelope', () => {
  const app = buildApp();

  function expectMeta(body, requestId) {
    expect(body.meta.requestId).toBe(requestId);
    expect(new Date(body.meta.timestamp).toISOString()).toBe(body.meta.timestamp);
  }

  it('wraps success responses', async () => {
    const res = await request(app).get('/api/probe/VIEW_QUEUE').set('Authorization', await bearer({ role: 'NURSE' }));
    expect(res.body).toMatchObject({ status: 'success', data: { ok: true } });
    expectMeta(res.body, res.headers['x-request-id']);
  });

  it('wraps spec errors with their exact code and HTTP status', async () => {
    const res = await request(app).get('/api/probe-error').set('Authorization', await bearer({ role: 'NURSE' }));
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      status: 'error',
      data: null,
      error: { code: 'SLOT_UNAVAILABLE', message: 'Doctor has an existing appointment at this time slot' },
    });
    expectMeta(res.body, res.headers['x-request-id']);
  });

  it('wraps 401, 404 and unexpected 500 errors', async () => {
    const auth = await bearer({ role: 'NURSE' });
    const unauth = await request(app).get('/api/probe/VIEW_QUEUE');
    const missing = await request(app).get('/nope');
    const crash = await request(app).get('/api/probe-crash').set('Authorization', auth);
    for (const res of [unauth, missing, crash]) {
      expect(res.body.status).toBe('error');
      expectMeta(res.body, res.headers['x-request-id']);
    }
    expect(crash.status).toBe(500);
    expect(crash.body.error.message).not.toMatch(/boom/);
  });

  it('reuses an incoming X-Request-Id', async () => {
    const res = await request(app).get('/health').set('X-Request-Id', 'abc-123');
    expect(res.body.meta.requestId).toBe('abc-123');
  });
});
