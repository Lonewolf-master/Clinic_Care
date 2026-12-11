// WHAT: Security policy and session management (FR-ADM-03/06, FR-IDN-04): policy read/update with
// validation and auditing, policy-driven password checks, 2FA enforcement, session inventory and
// revocation, idle-timeout enforcement.
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { timeStep, totpAt } from '../src/auth/totp.js';
import { PASSWORD, auditRows, createTestApp, createUser } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

const KEY = 'ab'.repeat(32);
const TOTP_ENV = { MFA_METHOD: 'TOTP', MFA_ENCRYPTION_KEY: KEY };

let pool;
let ctx;
let admin;
let adminToken;

beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  ctx = await createTestApp(pool);
  admin = await createUser(pool, { username: 'admin_one', role: 'ADMIN' });
  adminToken = await tokenFor('admin_one');
});

async function tokenFor(username, password = PASSWORD, app = ctx.app) {
  const res = await request(app).post('/api/v1/auth/login').send({ username, password });
  return res.body.data.accessToken;
}

const as = (token, app = ctx.app) => ({
  get: (p) => request(app).get(p).set('Authorization', `Bearer ${token}`),
  put: (p, b) => request(app).put(p).set('Authorization', `Bearer ${token}`).send(b),
  delete: (p) => request(app).delete(p).set('Authorization', `Bearer ${token}`),
});

const login = (username, password = PASSWORD, app = ctx.app) =>
  request(app).post('/api/v1/auth/login').send({ username, password });
const refresh = (refreshToken, app = ctx.app) =>
  request(app).post('/api/v1/auth/refresh').send({ refreshToken });

describe('GET/PUT /api/v1/security/policy (FR-ADM-03/06)', () => {
  it('returns the enforced baseline to any authenticated staff member; anonymous 401', async () => {
    const res = await as(adminToken).get('/api/v1/security/policy');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      minPasswordLength: 8, requireUppercase: true, requireLowercase: false, requireDigit: true,
      requireSpecial: true, mfaRequired: false, sessionIdleTimeoutMinutes: 15,
    });
    expect((await request(ctx.app).get('/api/v1/security/policy')).status).toBe(401);
  });

  it('an Admin can tighten the policy (audited); non-Admins are refused', async () => {
    await createUser(pool, { username: 'nurse_amina' });
    const nurse = await tokenFor('nurse_amina');
    expect((await as(nurse).put('/api/v1/security/policy', { mfaRequired: true })).status).toBe(403);

    const res = await as(adminToken).put('/api/v1/security/policy', {
      minPasswordLength: 12, requireLowercase: true, sessionIdleTimeoutMinutes: 5,
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ minPasswordLength: 12, requireLowercase: true, sessionIdleTimeoutMinutes: 5 });
    const [audit] = await auditRows(pool, 'SECURITY_POLICY_CHANGED');
    expect(audit).toMatchObject({ user_id: admin.user_id, details: { fields: { minPasswordLength: 12 } } });
  });

  it('422 for out-of-range values, empty updates and a policy with every class rule disabled', async () => {
    const range = await as(adminToken).put('/api/v1/security/policy', { sessionIdleTimeoutMinutes: 60 });
    expect(range.status).toBe(422);
    expect(range.body.error.fields).toEqual([{ field: 'sessionIdleTimeoutMinutes', message: 'is outside the allowed range' }]);

    const empty = await as(adminToken).put('/api/v1/security/policy', {});
    expect(empty.status).toBe(422);
    expect(empty.body.error.fields.map((f) => f.field)).toEqual(['body']);

    const weak = await as(adminToken).put('/api/v1/security/policy', {
      requireUppercase: false, requireLowercase: false, requireDigit: false, requireSpecial: false,
    });
    expect(weak.status).toBe(422);
    expect(weak.body.error.fields.map((f) => f.field)).toEqual(['requireSpecial']);
  });

  it('password validation follows the configured policy', async () => {
    await createUser(pool, { username: 'nurse_amina' });
    const nurse = await login('nurse_amina');
    await as(adminToken).put('/api/v1/security/policy', { minPasswordLength: 20, requireLowercase: true });

    const tooShort = await request(ctx.app).post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${nurse.body.data.accessToken}`)
      .send({ currentPassword: PASSWORD, newPassword: 'Fine-9!x' });
    expect(tooShort.status).toBe(422);
    expect(tooShort.body.error.fields.map((f) => f.field)).toEqual(['newPassword']);

    const ok = await request(ctx.app).post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${nurse.body.data.accessToken}`)
      .send({ currentPassword: PASSWORD, newPassword: 'Correct-Horse-Battery-9!' });
    expect(ok.status).toBe(200);
  });
});

describe('GET/DELETE /api/v1/security/sessions (FR-ADM-02/06)', () => {
  it('lists own sessions; other accounts are Admin-only; a revoked session cannot refresh', async () => {
    const adminLogin = await login('admin_one');
    await createUser(pool, { username: 'nurse_amina' });
    const nurseLogin = await login('nurse_amina');

    const own = await as(nurseLogin.body.data.accessToken).get('/api/v1/security/sessions');
    expect(own.status).toBe(200);
    expect(own.body.data.items).toHaveLength(1);
    expect(own.body.data.items[0]).toMatchObject({ status: 'ACTIVE', revokeReason: null });
    expect(JSON.stringify(own.body)).not.toMatch(/token_hash|tokenHash/);

    expect((await as(nurseLogin.body.data.accessToken)
      .get(`/api/v1/security/sessions?userId=${admin.user_id}`)).status).toBe(403);

    const id = own.body.data.items[0].sessionId;
    const del = await as(adminToken).delete(`/api/v1/security/sessions/${id}`);
    expect(del.status).toBe(200);
    expect((await refresh(nurseLogin.body.data.refreshToken)).status).toBe(401);
    expect((await refresh(adminLogin.body.data.refreshToken)).status).toBe(200);
    expect((await auditRows(pool, 'SESSION_REVOKED'))[0]).toMatchObject({ user_id: admin.user_id });
  });

  it('revoke-all (logout everywhere) ends every session of the account', async () => {
    await createUser(pool, { username: 'nurse_amina' });
    const one = await login('nurse_amina');
    const two = await login('nurse_amina');

    const res = await as(one.body.data.accessToken).delete('/api/v1/security/sessions');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ userId: expect.any(String), revokedSessions: 2 });
    expect((await refresh(one.body.data.refreshToken)).status).toBe(401);
    expect((await refresh(two.body.data.refreshToken)).status).toBe(401);
    expect((await auditRows(pool, 'SESSIONS_REVOKED'))[0].details).toMatchObject({ revokedSessions: 2, reason: 'SELF_REVOKED' });
  });

  it('an idle session is closed server-side (FR-ADM-06)', async () => {
    const s = await login('admin_one');
    await pool.query(`UPDATE refresh_tokens SET last_used_at = NOW() - interval '20 minutes'`);
    expect((await refresh(s.body.data.refreshToken)).status).toBe(401);
    expect(await auditRows(pool, 'SESSION_IDLE_TIMEOUT')).toHaveLength(1);
  });
});

describe('2FA enforcement (FR-IDN-04)', () => {
  it('mfaRequired forces the challenge and enrolment flow for every account', async () => {
    await createUser(pool, { username: 'nurse_amina' });
    const ctxTotp = await createTestApp(pool, TOTP_ENV);
    expect((await as(adminToken).put('/api/v1/security/policy', { mfaRequired: true })).status).toBe(200);

    const res = await login('nurse_amina', PASSWORD, ctxTotp.app);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ mfaRequired: true, mfaEnrolled: false });
    const { challengeToken } = res.body.data;

    const setup = await request(ctxTotp.app).post('/api/v1/auth/mfa/setup').send({ challengeToken });
    expect(setup.status).toBe(200);
    const code = totpAt(setup.body.data.secret, timeStep(Date.now()));
    const verify = await request(ctxTotp.app).post('/api/v1/auth/mfa/verify').send({ challengeToken, code });
    expect(verify.status).toBe(200);
    expect(verify.body.data).toMatchObject({ accessToken: expect.any(String), refreshToken: expect.any(String) });
    expect((await auditRows(pool, 'MFA_ENROLLED'))).toHaveLength(1);
  });
});
