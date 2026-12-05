import { createLocalJWKSet, decodeJwt, jwtVerify } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PASSWORD, auditRows, createTestApp, createUser } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

let pool;
let ctx;

beforeAll(async () => {
  pool = testPool();
});
afterAll(async () => {
  await pool?.end();
});
beforeEach(async () => {
  await resetDb();
  ctx = await createTestApp(pool);
});

const post = (path, body, token) => {
  const r = request(ctx.app).post(`/api/v1/auth/${path}`).send(body);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};
const login = (username = 'nurse_amina', password = PASSWORD) => post('login', { username, password });
const userRow = async (id) => (await pool.query('SELECT * FROM users WHERE user_id = $1', [id])).rows[0];

describe('POST /api/v1/auth/login (INT-IDN-01, FR-IDN-01)', () => {
  it('TC-IDN-001: returns a verifiable RS256 access token, a refresh token and the user', async () => {
    const user = await createUser(pool);
    const res = await login().set('X-Correlation-ID', 'corr-login-1');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      accessToken: expect.any(String), refreshToken: expect.any(String), expiresIn: 900, tokenType: 'Bearer',
      user: {
        userId: user.user_id, username: 'nurse_amina', fullName: 'Amina Example', role: 'NURSE',
        activeRole: 'NURSE', roles: ['NURSE'], profiles: ['NURSE'],
        permissions: expect.any(Array), deniedPermissions: [], mustChangePassword: false,
      },
    });

    const jwks = (await request(ctx.app).get('/api/v1/auth/jwks')).body;
    const { payload, protectedHeader } = await jwtVerify(res.body.data.accessToken, createLocalJWKSet(jwks), { issuer: 'identity-svc' });
    expect(protectedHeader).toMatchObject({ alg: 'RS256', kid: jwks.keys[0].kid });
    expect(payload).toMatchObject({ sub: user.user_id, username: 'nurse_amina', role: 'NURSE' });
    expect(payload.exp - payload.iat).toBe(900);

    expect((await userRow(user.user_id)).last_login_at).toBeInstanceOf(Date);
    const [audit] = await auditRows(pool, 'LOGIN_SUCCESS');
    expect(audit).toMatchObject({
      user_id: user.user_id, role: 'NURSE', resource_type: 'SESSION', outcome: 'SUCCESS', correlation_id: 'corr-login-1',
      source_ip: expect.any(String),
    });
  });

  it('accepts the username in any case', async () => {
    await createUser(pool);
    expect((await login('Nurse_Amina')).status).toBe(200);
  });

  it('SRS-ERR-07: unknown user, wrong password and deactivated user get the identical generic 401', async () => {
    await createUser(pool);
    await createUser(pool, { username: 'gone_user', isActive: false });
    const answers = await Promise.all([login('nobody_here'), login('nurse_amina', 'Wrong-Pass-1!'), login('gone_user')]);
    for (const res of answers) {
      expect(res.status).toBe(401);
      expect(res.body.error).toMatchObject({ code: 'ERR_TOKEN_INVALID', message: 'Invalid username or password' });
      expect(res.body.error.fields).toBeUndefined();
    }
    const failures = await auditRows(pool, 'LOGIN_FAILURE');
    expect(failures.map((a) => a.details.reason).sort()).toEqual(['BAD_PASSWORD', 'INACTIVE', 'UNKNOWN_USER']);
    expect(failures.every((a) => a.outcome === 'FAILURE')).toBe(true);
    expect(JSON.stringify(failures)).not.toMatch(/Wrong-Pass|Correct-Horse/);
  });

  it('answers in French when asked', async () => {
    const res = await login('nobody_here').set('Accept-Language', 'fr-CM,fr;q=0.9');
    expect(res.body.error.message).toBe("Nom d'utilisateur ou mot de passe invalide");
  });

  it('422 with fields when username or password is missing', async () => {
    const res = await post('login', {});
    expect(res.status).toBe(422);
    expect(res.body.error.fields.map((f) => f.field)).toEqual(['username', 'password']);
  });

  it('never returns the password hash', async () => {
    await createUser(pool);
    expect(JSON.stringify((await login()).body)).not.toMatch(/\$2[aby]\$/);
  });
});

describe('account lockout (FR-IDN-05, SRS-BRL-09, TC-IDN-005)', () => {
  it('locks on the 5th consecutive failure and then refuses even the right password', async () => {
    const user = await createUser(pool);
    for (let i = 0; i < 4; i += 1) expect((await login('nurse_amina', 'Wrong-Pass-1!')).status).toBe(401);
    expect((await userRow(user.user_id)).locked_at).toBeNull();
    expect((await login('nurse_amina', 'Wrong-Pass-1!')).status).toBe(401);

    const locked = await userRow(user.user_id);
    expect(locked).toMatchObject({ failed_login_count: 5, locked_at: expect.any(Date) });
    const [lockAudit] = await auditRows(pool, 'ACCOUNT_LOCKED');
    expect(lockAudit).toMatchObject({ resource_id: user.user_id, outcome: 'DENIED' });

    const right = await login();
    expect(right.status).toBe(403);
    expect(right.body.error).toMatchObject({ code: 'ERR_FORBIDDEN', message: expect.stringMatching(/locked/) });
    expect(await auditRows(pool, 'LOGIN_BLOCKED_LOCKED')).toHaveLength(1);

    // A wrong password on a locked account still gets the generic answer: lock state is not revealed.
    expect((await login('nurse_amina', 'Wrong-Pass-1!')).status).toBe(401);
  });

  it('a successful login resets the counter (consecutive failures only)', async () => {
    const user = await createUser(pool);
    for (let i = 0; i < 4; i += 1) await login('nurse_amina', 'Wrong-Pass-1!');
    expect((await login()).status).toBe(200);
    expect((await userRow(user.user_id)).failed_login_count).toBe(0);
    for (let i = 0; i < 4; i += 1) await login('nurse_amina', 'Wrong-Pass-1!');
    expect((await userRow(user.user_id)).locked_at).toBeNull();
  });

  it('counts concurrent failures atomically and writes ACCOUNT_LOCKED once', async () => {
    const user = await createUser(pool);
    await Promise.all(Array.from({ length: 8 }, () => login('nurse_amina', 'Wrong-Pass-1!')));
    expect(await userRow(user.user_id)).toMatchObject({ failed_login_count: 5, locked_at: expect.any(Date) });
    expect(await auditRows(pool, 'ACCOUNT_LOCKED')).toHaveLength(1);
  });
});

describe('refresh, rotation and logout (INT-IDN-02/03)', () => {
  it('rotates the refresh token and keeps the session expiry', async () => {
    await createUser(pool);
    const first = (await login()).body.data;
    const res = await post('refresh', { refreshToken: first.refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ accessToken: expect.any(String), refreshToken: expect.any(String), activeRole: 'NURSE', expiresIn: 900, tokenType: 'Bearer' });
    expect(res.body.data.refreshToken).not.toBe(first.refreshToken);

    const { rows } = await pool.query('SELECT expires_at, revoke_reason, replaced_by, token_id FROM refresh_tokens ORDER BY created_at');
    expect(rows[0]).toMatchObject({ revoke_reason: 'ROTATED', replaced_by: rows[1].token_id });
    expect(rows[1].expires_at.getTime()).toBe(rows[0].expires_at.getTime());
    expect(await auditRows(pool, 'TOKEN_REFRESH')).toHaveLength(1);
  });

  it('reusing a rotated refresh token revokes every session of the user', async () => {
    await createUser(pool);
    const first = (await login()).body.data;
    const second = (await post('refresh', { refreshToken: first.refreshToken })).body.data;
    const other = (await login()).body.data;

    const replay = await post('refresh', { refreshToken: first.refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('ERR_TOKEN_INVALID');
    for (const token of [second.refreshToken, other.refreshToken]) {
      expect((await post('refresh', { refreshToken: token })).status).toBe(401);
    }
    const [reuse] = await auditRows(pool, 'REFRESH_TOKEN_REUSE');
    expect(reuse).toMatchObject({ outcome: 'DENIED', details: { revokedSessions: 2 } });
  });

  it('refuses expired tokens and tokens of users since deactivated or locked', async () => {
    const user = await createUser(pool);
    const a = (await login()).body.data;
    await pool.query(`UPDATE refresh_tokens SET expires_at = NOW() - interval '1 second'`);
    expect((await post('refresh', { refreshToken: a.refreshToken })).status).toBe(401);

    const b = (await login()).body.data;
    await pool.query('UPDATE users SET is_active = FALSE WHERE user_id = $1', [user.user_id]);
    expect((await post('refresh', { refreshToken: b.refreshToken })).status).toBe(401);
    expect((await post('refresh', { refreshToken: 'not-a-token' })).status).toBe(401);
  });

  it('logout revokes the refresh token, is idempotent and is audited', async () => {
    await createUser(pool);
    const s = (await login()).body.data;
    const out = await post('logout', { refreshToken: s.refreshToken }, s.accessToken);
    expect(out.status).toBe(200);
    expect(out.body.data).toEqual({ loggedOut: true });
    expect((await post('refresh', { refreshToken: s.refreshToken })).status).toBe(401);
    expect((await post('logout', { refreshToken: s.refreshToken }, s.accessToken)).body.data).toEqual({ loggedOut: true });
    expect(await auditRows(pool, 'LOGOUT')).toHaveLength(2);
  });

  it('a user cannot log out someone else\'s session', async () => {
    await createUser(pool);
    await createUser(pool, { username: 'doctor_tabi', role: 'DOCTOR' });
    const mine = (await login()).body.data;
    const theirs = (await login('doctor_tabi')).body.data;
    await post('logout', { refreshToken: theirs.refreshToken }, mine.accessToken);
    expect((await post('refresh', { refreshToken: theirs.refreshToken })).status).toBe(200);
  });
});

describe('access token checks (FR-IDN-02, TC-SEC-001)', () => {
  it('401 ERR_AUTH_REQUIRED without a token, ERR_TOKEN_INVALID for a tampered or foreign token', async () => {
    await createUser(pool);
    const s = (await login()).body.data;
    expect((await post('logout', { refreshToken: 'x' })).body.error.code).toBe('ERR_AUTH_REQUIRED');

    const [h, p, sig] = s.accessToken.split('.');
    const tampered = `${h}.${Buffer.from(JSON.stringify({ ...decodeJwt(s.accessToken), role: 'ADMIN' })).toString('base64url')}.${sig}`;
    expect((await post('logout', { refreshToken: 'x' }, tampered)).body.error.code).toBe('ERR_TOKEN_INVALID');
    void p;

    const otherKeys = await createTestApp(pool); // different temporary key pair
    const foreign = (await request(otherKeys.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: PASSWORD })).body.data;
    expect((await post('logout', { refreshToken: 'x' }, foreign.accessToken)).body.error.code).toBe('ERR_TOKEN_INVALID');
  });

  it('a token stops working as soon as the user is deactivated', async () => {
    const user = await createUser(pool);
    const s = (await login()).body.data;
    await pool.query('UPDATE users SET is_active = FALSE WHERE user_id = $1', [user.user_id]);
    expect((await post('logout', { refreshToken: s.refreshToken }, s.accessToken)).status).toBe(401);
  });
});

describe('temporary password and change-password (SRS-SEC-09, SRS-BRL-08)', () => {
  it('a must-change-password login gets only a role-less password-change token, then a full session after changing', async () => {
    const user = await createUser(pool, { mustChangePassword: true });
    const first = await login();
    expect(first.body.data).toMatchObject({ refreshToken: null, user: { mustChangePassword: true } });
    const claims = decodeJwt(first.body.data.accessToken);
    expect(claims).toMatchObject({ sub: user.user_id, scope: 'password_change' });
    expect(claims.role).toBeUndefined();

    const changed = await post('change-password', { currentPassword: PASSWORD, newPassword: 'Brand-New-Pass-7#' }, first.body.data.accessToken);
    expect(changed.status).toBe(200);
    expect(changed.body.data).toMatchObject({ refreshToken: expect.any(String), user: { mustChangePassword: false } });
    expect(decodeJwt(changed.body.data.accessToken).role).toBe('NURSE');
    expect((await userRow(user.user_id)).must_change_password).toBe(false);
    expect((await login('nurse_amina', 'Brand-New-Pass-7#')).status).toBe(200);
    const [audit] = await auditRows(pool, 'PASSWORD_CHANGED');
    expect(audit.details).toMatchObject({ wasTemporary: true });
  });

  it.each([
    ['Sh0rt!x', 'too short'], ['alllowercase1!', 'no uppercase'], ['NoDigitsHere!', 'no digit'], ['NoSpecial123', 'no special'],
  ])('rejects %s (%s) with 422 and the rule in the field message', async (newPassword) => {
    await createUser(pool);
    const s = (await login()).body.data;
    const res = await post('change-password', { currentPassword: PASSWORD, newPassword }, s.accessToken);
    expect(res.status).toBe(422);
    expect(res.body.error.fields).toEqual([{ field: 'newPassword', message: expect.stringMatching(/uppercase/) }]);
  });

  it('rejects a wrong current password (audited) and reusing the same password', async () => {
    await createUser(pool);
    const s = (await login()).body.data;
    const wrong = await post('change-password', { currentPassword: 'Not-It-123!', newPassword: 'Brand-New-Pass-7#' }, s.accessToken);
    expect(wrong.body.error.fields).toEqual([{ field: 'currentPassword', message: 'The current password is incorrect' }]);
    expect(await auditRows(pool, 'PASSWORD_CHANGE_FAILED')).toHaveLength(1);
    const same = await post('change-password', { currentPassword: PASSWORD, newPassword: PASSWORD }, s.accessToken);
    expect(same.body.error.fields[0].field).toBe('newPassword');
  });

  it('revokes all earlier sessions and stores a bcrypt cost-12 hash (TC-SEC-008)', async () => {
    const user = await createUser(pool);
    const old = (await login()).body.data;
    await post('change-password', { currentPassword: PASSWORD, newPassword: 'Brand-New-Pass-7#' }, old.accessToken);
    expect((await post('refresh', { refreshToken: old.refreshToken })).status).toBe(401);
    expect((await userRow(user.user_id)).password_hash).toMatch(/^\$2[aby]\$12\$/);
  });
});

describe('audit log immutability (SRS-SEC-10, TC-IDN-003)', () => {
  it.each(['UPDATE audit_logs SET action = \'X\'', 'DELETE FROM audit_logs', 'TRUNCATE audit_logs'])('%s is refused by the database', async (sql) => {
    await createUser(pool);
    await login();
    await expect(pool.query(sql)).rejects.toThrow(/append-only/);
    expect((await auditRows(pool)).length).toBeGreaterThan(0);
  });
});
