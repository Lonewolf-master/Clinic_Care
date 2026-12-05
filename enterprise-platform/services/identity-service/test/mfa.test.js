import { decodeJwt } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { open, parseKey, seal } from '../src/auth/secret-box.js';
import { base32Decode, base32Encode, matchTotp, otpauthUri, timeStep, totpAt } from '../src/auth/totp.js';
import { loadConfig } from '../src/config.js';
import { PASSWORD, auditRows, createTestApp, createUser } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

const KEY = 'ab'.repeat(32);
const TOTP_ENV = { MFA_METHOD: 'TOTP', MFA_ENCRYPTION_KEY: KEY };

describe('TOTP (RFC 6238) and secret encryption', () => {
  it('matches the RFC 6238 SHA-1 test vectors', () => {
    const secret = base32Encode(Buffer.from('12345678901234567890'));
    // RFC 6238 Appendix B (8 digits) — last 6 digits are the 6-digit code
    expect(totpAt(secret, Math.floor(59 / 30))).toBe('287082');
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe('081804');
    expect(totpAt(secret, Math.floor(2000000000 / 30))).toBe('279037');
    expect(base32Decode(secret).toString()).toBe('12345678901234567890');
  });

  it('accepts ±1 step, refuses older steps and replays, and malformed codes', () => {
    const secret = base32Encode(Buffer.from('12345678901234567890'));
    const now = 1_700_000_000_000;
    const step = timeStep(now);
    expect(matchTotp(secret, totpAt(secret, step), { nowMs: now })).toBe(step);
    expect(matchTotp(secret, totpAt(secret, step - 1), { nowMs: now })).toBe(step - 1);
    expect(matchTotp(secret, totpAt(secret, step - 2), { nowMs: now })).toBeNull();
    expect(matchTotp(secret, totpAt(secret, step), { nowMs: now, lastStep: step })).toBeNull();
    expect(matchTotp(secret, '12345', { nowMs: now })).toBeNull();
    expect(otpauthUri({ issuer: 'ClinicCare', account: 'admin_one', secret })).toMatch(/^otpauth:\/\/totp\/ClinicCare%3Aadmin_one\?secret=/);
  });

  it('encrypts secrets with AES-256-GCM and detects tampering', () => {
    const key = parseKey(KEY);
    const sealed = seal(key, 'JBSWY3DPEHPK3PXP');
    expect(sealed).not.toContain('JBSWY3DP');
    expect(open(key, sealed)).toBe('JBSWY3DPEHPK3PXP');
    const parts = sealed.split('.');
    parts[3] = Buffer.from('tampered!!').toString('base64url');
    expect(() => open(key, parts.join('.'))).toThrow();
    expect(() => parseKey('short')).toThrow(/32 bytes/);
  });

  it('rejects encrypted secrets with invalid IV or authentication-tag lengths', () => {
    const key = parseKey(KEY);
    const [version, iv, , data] = seal(key, 'secret').split('.');
    for (const tagLength of [15, 17]) {
      const tag = Buffer.alloc(tagLength).toString('base64url');
      expect(() => open(key, [version, iv, tag, data].join('.'))).toThrow(/invalid secret format/);
    }
    const shortIv = Buffer.alloc(11).toString('base64url');
    const tag = Buffer.alloc(16).toString('base64url');
    expect(() => open(key, [version, shortIv, tag, data].join('.'))).toThrow(/invalid secret format/);
  });

  it('MFA_METHOD=TOTP needs MFA_ENCRYPTION_KEY', () => {
    expect(() => loadConfig({ MFA_METHOD: 'TOTP' })).toThrow(/MFA_ENCRYPTION_KEY/);
    expect(loadConfig(TOTP_ENV).mfaMethod).toBe('TOTP');
  });
});

describe('Admin MFA login (FR-IDN-04)', () => {
  let pool;
  let ctx;
  beforeAll(() => { pool = testPool(); });
  afterAll(async () => { await pool?.end(); });
  beforeEach(async () => {
    await resetDb();
    ctx = await createTestApp(pool, TOTP_ENV);
  });

  const post = (path, body, token) => {
    const r = request(ctx.app).post(path).send(body);
    return token ? r.set('Authorization', `Bearer ${token}`) : r;
  };
  const login = (username = 'admin_one', password = PASSWORD) => post('/api/v1/auth/login', { username, password });
  const adminUser = async (over = {}) => {
    const u = await createUser(pool, { username: 'admin_one', role: 'ADMIN', ...over });
    await pool.query('UPDATE users SET mfa_enabled = TRUE WHERE user_id = $1', [u.user_id]);
    return u;
  };
  /** Login → setup → first code. Returns { user, secret, session }. */
  async function enrol() {
    const user = await adminUser();
    const { challengeToken } = (await login()).body.data;
    const { secret } = (await post('/api/v1/auth/mfa/setup', { challengeToken })).body.data;
    const session = await post('/api/v1/auth/mfa/verify', { challengeToken, code: totpAt(secret, timeStep()) });
    return { user, secret, session };
  }
  const userRow = async (id) => (await pool.query('SELECT * FROM users WHERE user_id = $1', [id])).rows[0];

  it('password step returns only a short challenge token, which no other endpoint accepts', async () => {
    await adminUser();
    const res = await login();
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ mfaRequired: true, mfaEnrolled: false, challengeToken: expect.any(String), expiresIn: 300 });
    const claims = decodeJwt(res.body.data.challengeToken);
    expect(claims).toMatchObject({ scope: 'mfa_challenge' });
    expect(claims.role).toBeUndefined();
    expect(claims.exp - claims.iat).toBe(300);
    expect((await request(ctx.app).get('/api/v1/users').set('Authorization', `Bearer ${res.body.data.challengeToken}`)).status).toBe(401);
    expect((await post('/api/v1/auth/logout', { refreshToken: 'x' }, res.body.data.challengeToken)).status).toBe(401);
    expect(await auditRows(pool, 'LOGIN_SUCCESS')).toHaveLength(0);
    expect(await auditRows(pool, 'LOGIN_MFA_CHALLENGE')).toHaveLength(1);
  });

  it('first login: setup gives a secret once, the first code completes enrolment and the session', async () => {
    const { user, secret, session } = await enrol();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(session.status).toBe(200);
    expect(session.body.data).toMatchObject({ accessToken: expect.any(String), refreshToken: expect.any(String), user: { role: 'ADMIN' } });
    expect(decodeJwt(session.body.data.accessToken).role).toBe('ADMIN');

    const row = await userRow(user.user_id);
    expect(row.mfa_enrolled_at).toBeInstanceOf(Date);
    expect(row.mfa_secret_encrypted).toMatch(/^v1\./);
    expect(row.mfa_secret_encrypted).not.toContain(secret);
    expect(await auditRows(pool, 'MFA_ENROLLED')).toHaveLength(1);
    expect((await auditRows(pool, 'LOGIN_SUCCESS'))[0].details).toEqual({ mfa: 'TOTP' });
    expect(JSON.stringify(await auditRows(pool))).not.toContain(secret);
  });

  it('an enrolled account cannot be re-enrolled with just the password', async () => {
    await enrol();
    const { challengeToken, mfaEnrolled } = (await login()).body.data;
    expect(mfaEnrolled).toBe(true);
    const res = await post('/api/v1/auth/mfa/setup', { challengeToken });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/already set up/);
  });

  it('verify before setup is refused; a code cannot be used twice', async () => {
    await adminUser();
    const first = (await login()).body.data.challengeToken;
    expect((await post('/api/v1/auth/mfa/verify', { challengeToken: first, code: '123456' })).body.error.message).toMatch(/not set up/);

    const { secret } = (await post('/api/v1/auth/mfa/setup', { challengeToken: first })).body.data;
    const code = totpAt(secret, timeStep());
    expect((await post('/api/v1/auth/mfa/verify', { challengeToken: first, code })).status).toBe(200);
    const again = (await login()).body.data.challengeToken;
    const replay = await post('/api/v1/auth/mfa/verify', { challengeToken: again, code });
    expect(replay.status).toBe(401);
    expect(replay.body.error).toMatchObject({ code: 'ERR_TOKEN_INVALID', message: 'Invalid verification code' });
    // the stored last step makes an already-used code fail like a wrong one
    expect((await auditRows(pool, 'MFA_FAILURE')).map((a) => a.details.reason)).toEqual(['BAD_CODE']);
  });

  it('wrong codes count towards lockout, and logging in again does not reset the counter', async () => {
    const { user } = await enrol();
    for (let i = 0; i < 4; i += 1) {
      const { challengeToken } = (await login()).body.data; // correct password each time
      expect((await post('/api/v1/auth/mfa/verify', { challengeToken, code: '000000' })).status).toBe(401);
    }
    expect((await userRow(user.user_id)).failed_login_count).toBe(4);
    const { challengeToken } = (await login()).body.data;
    await post('/api/v1/auth/mfa/verify', { challengeToken, code: '000000' });
    expect((await userRow(user.user_id)).locked_at).toBeInstanceOf(Date);
    expect(await auditRows(pool, 'ACCOUNT_LOCKED')).toHaveLength(1);
    expect((await login()).status).toBe(403);
    expect((await post('/api/v1/auth/mfa/verify', { challengeToken, code: '000000' })).status).toBe(403);
  });

  it('refuses a full access token or garbage as a challenge token', async () => {
    await createUser(pool, { username: 'nurse_amina' });
    const nurse = (await login('nurse_amina')).body.data;
    expect(nurse.refreshToken).toEqual(expect.any(String)); // non-Admins are not asked for MFA
    expect((await post('/api/v1/auth/mfa/setup', { challengeToken: nurse.accessToken })).status).toBe(401);
    expect((await post('/api/v1/auth/mfa/verify', { challengeToken: 'garbage', code: '123456' })).status).toBe(401);
    expect((await post('/api/v1/auth/mfa/verify', {})).body.error.fields.map((f) => f.field)).toEqual(['challengeToken']);
  });

  it('a temporary-password Admin changes the password first, then must still pass MFA', async () => {
    await adminUser({ mustChangePassword: true });
    const first = (await login()).body.data;
    expect(first).toMatchObject({ refreshToken: null, user: { mustChangePassword: true } });
    const changed = await post('/api/v1/auth/change-password', { currentPassword: PASSWORD, newPassword: 'Brand-New-Pass-7#' }, first.accessToken);
    expect(changed.body.data).toEqual({ mfaRequired: true, mfaEnrolled: false, challengeToken: expect.any(String), expiresIn: 300 });
    expect(changed.body.data.accessToken).toBeUndefined();
  });

  it('internal token validation treats a challenge token as inactive', async () => {
    const internal = await createTestApp(pool, { ...TOTP_ENV, INTERNAL_SERVICE_TOKEN: 'k'.repeat(40) });
    await adminUser();
    const { challengeToken } = (await request(internal.app).post('/api/v1/auth/login').send({ username: 'admin_one', password: PASSWORD })).body.data;
    const res = await request(internal.app).post('/api/v1/internal/auth/validate').set('X-Internal-Token', 'k'.repeat(40)).send({ token: challengeToken });
    expect(res.body.data).toEqual({ active: false });
  });

  it('an Admin can reset another Admin\'s MFA (not their own); the user enrols again', async () => {
    const { user, session } = await enrol();
    const other = await createUser(pool, { username: 'admin_two', role: 'ADMIN' });
    const token = session.body.data.accessToken;
    const res = await post(`/api/v1/users/${user.user_id}/reset-mfa`, {}, token);
    expect(res.status).toBe(403); // own account
    await pool.query('UPDATE users SET mfa_secret_encrypted = $2, mfa_enrolled_at = NOW() WHERE user_id = $1', [other.user_id, 'v1.x.y.z']);
    const reset = await post(`/api/v1/users/${other.user_id}/reset-mfa`, {}, token);
    expect(reset.status).toBe(200);
    expect(reset.body.data).toMatchObject({ mfaEnrolled: false });
    expect((await userRow(other.user_id)).mfa_secret_encrypted).toBeNull();
    expect((await auditRows(pool, 'MFA_RESET_BY_ADMIN'))[0].details).toMatchObject({ wasEnrolled: true });
  });
});

describe('MFA switched off (default, MFA_METHOD=NONE)', () => {
  let pool;
  beforeAll(() => { pool = testPool(); });
  afterAll(async () => { await pool?.end(); });

  it('Admins log in with the password only and /auth/mfa/* refuse every call', async () => {
    await resetDb();
    const ctx = await createTestApp(pool);
    const u = await createUser(pool, { username: 'admin_one', role: 'ADMIN' });
    await pool.query('UPDATE users SET mfa_enabled = TRUE WHERE user_id = $1', [u.user_id]);
    const res = await request(ctx.app).post('/api/v1/auth/login').send({ username: 'admin_one', password: PASSWORD });
    expect(res.body.data.refreshToken).toEqual(expect.any(String));
    expect((await request(ctx.app).post('/api/v1/auth/mfa/setup').send({ challengeToken: res.body.data.accessToken })).status).toBe(401);
  });
});
