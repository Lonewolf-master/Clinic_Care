import { decodeJwt } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PERMISSIONS, effectivePermissions, listRoleProfiles, resolveProfiles } from '../src/permissions/catalog.js';
import { PASSWORD, auditRows, createTestApp, createUser } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

let pool;
let ctx;
let admin;
let adminToken;

beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  ctx = await createTestApp(pool);
  admin = await createUser(pool, { username: 'admin_one', role: 'ADMIN', fullName: 'Admin One' });
  adminToken = await tokenFor('admin_one');
});

async function tokenFor(username, password = PASSWORD) {
  const res = await request(ctx.app).post('/api/v1/auth/login').send({ username, password });
  return res.body.data.accessToken;
}
const as = (token) => ({
  get: (p) => request(ctx.app).get(p).set('Authorization', `Bearer ${token}`),
  post: (p, b) => request(ctx.app).post(p).set('Authorization', `Bearer ${token}`).send(b),
  put: (p, b) => request(ctx.app).put(p).set('Authorization', `Bearer ${token}`).send(b),
});
const userRow = async (id) => (await pool.query('SELECT * FROM users WHERE user_id = $1', [id])).rows[0];

describe('POST /api/v1/users (FR-IDN-06)', () => {
  it('creates an inactive invited user and activates with a single-use token', async () => {
    const res = await as(adminToken).post('/api/v1/users', {
      username: 'Nurse_Bih', fullName: ' Bih Example ', profiles: ['NURSE'], email: 'bih@example.org', phone: '+237650000001', deliveryChannel: 'EMAIL',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({
      username: 'nurse_bih', fullName: 'Bih Example', role: 'NURSE', profiles: ['NURSE'],
      isActive: false, activationStatus: 'PENDING', mfaEnabled: false,
    });
    expect(res.body.data.invitation).toMatchObject({ deliveryStatus: 'manual', failureCode: 'PROVIDER_NOT_CONFIGURED' });
    const activationToken = new URL(res.body.data.invitation.activationUrl).searchParams.get('token');
    expect(activationToken).toEqual(expect.any(String));
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash|mfaSecret/);

    const activation = await request(ctx.app).post('/api/v1/auth/activate').send({ token: activationToken, password: 'Bih-Strong-Pass-7!' });
    expect(activation.status).toBe(200);
    expect((await request(ctx.app).post('/api/v1/auth/activate').send({ token: activationToken, password: 'Bih-Strong-Pass-7!' })).status).toBe(410);
    const login = await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_bih', password: 'Bih-Strong-Pass-7!' });
    expect(login.status).toBe(200);

    const [audit] = await auditRows(pool, 'USER_CREATED');
    expect(audit).toMatchObject({ user_id: admin.user_id, role: 'ADMIN', resource_id: res.body.data.user.userId, details: { roles: ['NURSE'], profiles: ['NURSE'], accountStatus: 'INVITED' } });
    expect(JSON.stringify(audit)).not.toContain(activationToken);
    expect((await userRow(res.body.data.user.userId)).created_by).toBe(admin.user_id);
  });

  it('supports multiple selected profiles and restricts permissions to their union minus denied actions', async () => {
    const res = await as(adminToken).post('/api/v1/users', {
      username: 'doctor_nurse', fullName: 'Doctor Nurse', profiles: ['DOCTOR', 'NURSE'],
      deniedPermissions: ['history'], email: 'doctor.nurse@example.org', phone: '+237650000002', deliveryChannel: 'EMAIL',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({
      profiles: ['DOCTOR', 'NURSE'], roles: ['DOCTOR', 'NURSE'], deniedPermissions: ['history'],
    });
    expect(res.body.data.user.permissions).not.toContain('history');
  });

  it('flags MFA for an Admin profile and does not issue a password during account creation', async () => {
    const res = await as(adminToken).post('/api/v1/users', {
      username: 'admin_two', fullName: 'Admin Two', profiles: ['ADMIN'],
      email: 'admin.two@example.org', phone: '+237650000003', deliveryChannel: 'EMAIL',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ mfaEnabled: true, mustChangePassword: false, isActive: false });
    expect(res.body.data.temporaryPassword).toBeUndefined();
  });

  it('the Admin token carries identity, system set-up, and deactivation correction without patient-read access', async () => {
    const { permissions } = decodeJwt(adminToken);
    expect(permissions).toEqual(expect.arrayContaining([
      'IDENTITY_CREATE_USER', 'IDENTITY_VIEW_AUDIT', 'CONFIGURE_SCHEDULE', 'READ_SCHEDULE_CONFIG', 'VIEW_FORMULARY', 'MANAGE_FORMULARY',
      'VIEW_CATALOGUE', 'MANAGE_CATALOGUE', 'BILLING_VIEW_TARIFFS', 'BILLING_CREATE_TARIFF', 'BILLING_UPDATE_TARIFF',
      'REPORT_DASHBOARD', 'REPORT_FINANCIAL_REVENUE', 'REPORT_WAIT_TIMES', 'deactivate',
      'VIEW_QUEUE', 'CHECK_IN', 'ADD_WALK_IN',
    ]));
    for (const clinical of ['VIEW_INVENTORY', 'VIEW_PRESCRIPTIONS', 'VIEW_LAB_REQUESTS', 'VIEW_CALENDAR', 'CALL_NEXT', 'CANCEL_QUEUE_ENTRY', 'BOOK_APPOINTMENT', 'get', 'search', 'BILLING_GET_INVOICE', 'RECORD_STOCK_MOVEMENT']) {
      expect(permissions).not.toContain(clinical);
    }
  });

  it('every ADMIN-only action is grantable by its approved profile', () => {
    const adminOnly = PERMISSIONS.filter(({ roles }) => roles.length === 1 && roles[0] === 'ADMIN').map(({ code }) => code);
    const grantable = new Set(listRoleProfiles().flatMap(({ id }) => resolveProfiles([id]).permissions));
    expect(adminOnly.filter((code) => !grantable.has(code))).toEqual([]);
  });

  it('preserves an explicit Admin denial of patient deactivation', async () => {
    const res = await as(adminToken).post('/api/v1/users', {
      username: 'admin_no_deactivate', fullName: 'Restricted Admin', profiles: ['ADMIN'],
      deniedPermissions: ['deactivate'], email: 'admin.restricted@example.org', phone: '+237650000013', deliveryChannel: 'EMAIL',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.permissions).not.toContain('deactivate');
  });

  it('422 lists every invalid field', async () => {
    const res = await as(adminToken).post('/api/v1/users', {
      username: 'ab', fullName: '', profiles: ['Lab Tech'], email: 'nope', deliveryChannel: 'FAX',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.fields.map((f) => f.field)).toEqual(['username', 'fullName', 'email', 'phone', 'deliveryChannel', 'profiles']);
  });

  it('409 ERR_DUPLICATE for a taken username (case-insensitive)', async () => {
    const res = await as(adminToken).post('/api/v1/users', {
      username: 'ADMIN_ONE', fullName: 'X', profiles: ['NURSE'], email: 'x@example.org', phone: '+237650000004', deliveryChannel: 'EMAIL',
    });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'ERR_DUPLICATE', message: 'That username is already taken' });
  });

  it('TC-IDN-002 / NFR-SEC-02: non-Admins get 403, anonymous callers 401', async () => {
    await createUser(pool, { username: 'doctor_tabi', role: 'DOCTOR' });
    const doctor = await tokenFor('doctor_tabi');
    expect((await as(doctor).post('/api/v1/users', { username: 'x_user', fullName: 'X', role: 'NURSE' })).status).toBe(403);
    expect((await as(doctor).get('/api/v1/users')).body.error.code).toBe('ERR_FORBIDDEN');
    expect((await request(ctx.app).get('/api/v1/users')).status).toBe(401);
  });

  it('an Admin holding only a password-change token cannot manage users', async () => {
    await createUser(pool, { username: 'admin_new', role: 'ADMIN', mustChangePassword: true });
    const restricted = await tokenFor('admin_new');
    const res = await as(restricted).get('/api/v1/users');
    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/change your password/);
  });
});

describe('GET /api/v1/users', () => {
  it('lists with filters and pagination, never exposing hashes', async () => {
    await createUser(pool, { username: 'doctor_tabi', role: 'DOCTOR', fullName: 'Tabi Example' });
    await createUser(pool, { username: 'nurse_amina', role: 'NURSE' });
    await createUser(pool, { username: 'nurse_gone', role: 'NURSE', isActive: false });
    await createUser(pool, { username: 'nurse_locked', role: 'NURSE', lockedAt: new Date(), failedLoginCount: 5 });

    const all = await as(adminToken).get('/api/v1/users?pageSize=2');
    expect(all.body.data.pagination).toEqual({ page: 1, pageSize: 2, total: 5, totalPages: 3 });
    expect(all.body.data.items.map((u) => u.username)).toEqual(['admin_one', 'doctor_tabi']);
    expect(JSON.stringify(all.body)).not.toMatch(/\$2[aby]\$/);

    const nurses = await as(adminToken).get('/api/v1/users?role=NURSE&isActive=true');
    expect(nurses.body.data.items.map((u) => u.username)).toEqual(['nurse_amina', 'nurse_locked']);
    const locked = await as(adminToken).get('/api/v1/users?isLocked=true');
    expect(locked.body.data.items).toEqual([expect.objectContaining({ username: 'nurse_locked', isLocked: true, failedLoginCount: 5 })]);
    const search = await as(adminToken).get('/api/v1/users?q=tabi');
    expect(search.body.data.items.map((u) => u.username)).toEqual(['doctor_tabi']);
    expect((await as(adminToken).get('/api/v1/users?q=%25')).body.data.items).toEqual([]);

    const bad = await as(adminToken).get('/api/v1/users?role=Doctor&isActive=yes&pageSize=500');
    expect(bad.body.error.fields.map((f) => f.field)).toEqual(['pageSize', 'role', 'isActive']);
  });

  it('GET /{id}: Admin or a service with X-Internal-Token; 404 for unknown or malformed ids', async () => {
    const nurse = await createUser(pool, { username: 'nurse_amina' });
    const internal = await createTestApp(pool, { INTERNAL_SERVICE_TOKEN: 's'.repeat(40) });

    expect((await as(adminToken).get(`/api/v1/users/${nurse.user_id}`)).body.data).toMatchObject({ userId: nurse.user_id, role: 'NURSE' });
    const svc = await request(internal.app).get(`/api/v1/users/${nurse.user_id}`).set('X-Internal-Token', 's'.repeat(40));
    expect(svc.body.data).toMatchObject({ userId: nurse.user_id, isActive: true });
    expect((await request(internal.app).get(`/api/v1/users/${nurse.user_id}`).set('X-Internal-Token', 'wrong')).status).toBe(401);
    expect((await request(ctx.app).get(`/api/v1/users/${nurse.user_id}`).set('X-Internal-Token', '')).status).toBe(401);

    expect((await as(adminToken).get('/api/v1/users/00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await as(adminToken).get('/api/v1/users/not-a-uuid')).body.error.code).toBe('ERR_NOT_FOUND');
  });
});

describe('PUT /api/v1/users/{id}', () => {
  it('a role change takes effect at once: sessions revoked, old access token refused, audited ROLE_CHANGED', async () => {
    const nurse = await createUser(pool, { username: 'nurse_amina' });
    const login = (await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: PASSWORD })).body.data;

    const res = await as(adminToken).put(`/api/v1/users/${nurse.user_id}`, { profiles: ['ADMIN'], fullName: 'Amina Promoted' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ role: 'ADMIN', fullName: 'Amina Promoted', mfaEnabled: true });
    expect((await request(ctx.app).post('/api/v1/auth/refresh').send({ refreshToken: login.refreshToken })).status).toBe(401);
    // Access tokens minted for a previous profile bundle are refused immediately.
    expect(decodeJwt(login.accessToken).role).toBe('NURSE');
    expect((await as(login.accessToken).get('/api/v1/users')).status).toBe(401);
    const promotedToken = await tokenFor('nurse_amina');
    expect((await as(promotedToken).get('/api/v1/users')).status).toBe(200);

    expect((await auditRows(pool, 'ROLE_CHANGED'))[0].details).toMatchObject({ from: ['NURSE'], to: ['ADMIN'], primaryRole: 'ADMIN', revokedSessions: 1 });
    expect((await auditRows(pool, 'USER_UPDATED'))[0].details).toEqual({ fields: ['fullName'] });
  });

  it('deactivation blocks login and existing tokens; reactivation is audited as USER_UPDATED', async () => {
    const nurse = await createUser(pool, { username: 'nurse_amina' });
    const token = await tokenFor('nurse_amina');
    await as(adminToken).put(`/api/v1/users/${nurse.user_id}`, { isActive: false });
    expect((await as(token).post('/api/v1/auth/logout', { refreshToken: 'x' })).status).toBe(401);
    expect((await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: PASSWORD })).status).toBe(401);
    expect(await auditRows(pool, 'USER_DEACTIVATED')).toHaveLength(1);

    await as(adminToken).put(`/api/v1/users/${nurse.user_id}`, { isActive: true });
    expect((await auditRows(pool, 'USER_UPDATED'))[0].details).toEqual({ fields: ['isActive'] });
  });

  it('an Admin cannot deactivate or demote themselves, but can edit their own name', async () => {
    expect((await as(adminToken).put(`/api/v1/users/${admin.user_id}`, { isActive: false })).body.error).toMatchObject({
      code: 'ERR_FORBIDDEN', message: 'Administrators cannot deactivate, demote or reset their own account',
    });
    expect((await as(adminToken).put(`/api/v1/users/${admin.user_id}`, { role: 'NURSE' })).status).toBe(403);
    expect((await as(adminToken).put(`/api/v1/users/${admin.user_id}`, { fullName: 'Still Me' })).status).toBe(200);
  });

  it('migration 010 backfill: a multi-profile Admin keeps denials, can still edit their own name, and is not signed out by others', async () => {
    // State of an ADMIN + PHARMACY account written before migration 010 (identity codes first, then pharmacy codes),
    // with REPORT_PHARMACY explicitly denied. Then the 010 backfill runs on it.
    const multi = await createUser(pool, { username: 'admin_pharm', role: 'ADMIN', fullName: 'Admin Pharm' });
    const before = resolveProfiles(['PHARMACY']).permissions.filter((c) => c !== 'REPORT_PHARMACY');
    await pool.query(`UPDATE users SET profiles = ARRAY['ADMIN','PHARMACY'], roles = ARRAY['ADMIN','PHARMACY'],
        denied_permissions = ARRAY['REPORT_PHARMACY'], permissions = ARRAY[
        'IDENTITY_CREATE_USER','IDENTITY_LIST_USERS','IDENTITY_EDIT_USER','IDENTITY_UNLOCK_USER','IDENTITY_RESET_PASSWORD',
        'IDENTITY_RESET_MFA','IDENTITY_RESEND_INVITATION','IDENTITY_VIEW_AUDIT'] || $2::text[] WHERE user_id = $1`, [multi.user_id, before]);
    const sql = readFileSync(new URL('../migrations/010_admin_setup_permissions.sql', import.meta.url), 'utf8');
    await pool.query(sql.slice(sql.indexOf('UPDATE users u')));
    const row = (await pool.query('SELECT permissions, denied_permissions FROM users WHERE user_id = $1', [multi.user_id])).rows[0];
    expect(row.permissions).not.toContain('REPORT_PHARMACY');
    expect(row.permissions).toEqual(expect.arrayContaining(['MANAGE_FORMULARY', 'CONFIGURE_SCHEDULE', 'VIEW_PRESCRIPTIONS']));
    expect(row.permissions.filter((c) => c === 'VIEW_FORMULARY')).toHaveLength(1);
    // Later migrations run too in a real deploy (011 adds clinical codes, 013 the high-risk grant authority,
    // and 018 the approved Admin deactivation correction): afterward the stored set equals the app's bundle.
    const sql011 = readFileSync(new URL('../migrations/011_clinical_permissions.sql', import.meta.url), 'utf8');
    await pool.query(sql011.slice(sql011.indexOf('UPDATE users u')));
    const sql013 = readFileSync(new URL('../migrations/013_grant_high_risk_permission.sql', import.meta.url), 'utf8');
    await pool.query(sql013.slice(sql013.indexOf('UPDATE users u')));
    const sql018 = readFileSync(new URL('../migrations/018_admin_patient_deactivation_permission.sql', import.meta.url), 'utf8');
    await pool.query(sql018.slice(sql018.indexOf('UPDATE users u')));
    const sql019 = readFileSync(new URL('../migrations/019_admin_appointment_queue_permissions.sql', import.meta.url), 'utf8');
    await pool.query(sql019.slice(0, sql019.indexOf('UPDATE users u')));
    await pool.query(sql019.slice(sql019.indexOf('UPDATE users u')));
    await pool.query(sql019.slice(sql019.indexOf('UPDATE users u')));
    const after = (await pool.query('SELECT permissions FROM users WHERE user_id = $1', [multi.user_id])).rows[0].permissions;
    expect([...after].sort()).toEqual([...effectivePermissions(['ADMIN', 'PHARMACY'], ['REPORT_PHARMACY'])].sort());

    const multiToken = await tokenFor('admin_pharm');
    expect((await as(multiToken).put(`/api/v1/users/${multi.user_id}`, { fullName: 'Admin Pharm Renamed' })).status).toBe(200);
    expect((await as(adminToken).put(`/api/v1/users/${multi.user_id}`, { fullName: 'Admin Pharm Again' })).status).toBe(200);
    expect((await as(multiToken).get('/api/v1/users')).status).toBe(200); // still signed in
    expect(await auditRows(pool, 'ROLE_CHANGED')).toHaveLength(0);
  });

  it('migration 019 adds only approved Admin appointment permissions and preserves denials', async () => {
    const olderAdmin = await createUser(pool, { username: 'admin_older_bundle', role: 'ADMIN' });
    await pool.query(
      `UPDATE users SET permissions = array_remove(array_remove(array_remove(permissions, 'VIEW_QUEUE'), 'CHECK_IN'), 'ADD_WALK_IN'),
        denied_permissions = ARRAY['VIEW_QUEUE'] WHERE user_id = $1`,
      [olderAdmin.user_id],
    );
    const migration = readFileSync(new URL('../migrations/019_admin_appointment_queue_permissions.sql', import.meta.url), 'utf8');
    await pool.query(migration.slice(0, migration.indexOf('UPDATE users u')));
    await pool.query(migration.slice(migration.indexOf('UPDATE users u')));
    await pool.query(migration.slice(migration.indexOf('UPDATE users u')));

    const stored = (await pool.query('SELECT permissions FROM users WHERE user_id = $1', [olderAdmin.user_id])).rows[0].permissions;
    expect(stored).not.toContain('VIEW_QUEUE');
    expect(stored).toEqual(expect.arrayContaining(['CHECK_IN', 'ADD_WALK_IN']));
    const legacy = await pool.query(
      `INSERT INTO users (username, password_hash, role, full_name)
       VALUES ('legacy_admin_queue', 'x', 'ADMIN', 'Legacy Admin') RETURNING permissions`,
    );
    expect(legacy.rows[0].permissions).toEqual(expect.arrayContaining(['VIEW_QUEUE', 'CHECK_IN', 'ADD_WALK_IN']));
    expect(legacy.rows[0].permissions).not.toContain('VIEW_CALENDAR');
  });

  it('migration 020 gives doctors formulary read only, preserving denials (approved 2026-12-13)', async () => {
    const older = await createUser(pool, { username: 'doctor_older_bundle', role: 'DOCTOR' });
    const denied = await createUser(pool, { username: 'doctor_no_formulary', role: 'DOCTOR' });
    const nurse = await createUser(pool, { username: 'nurse_no_formulary', role: 'NURSE' });
    await pool.query(`UPDATE users SET permissions = array_remove(permissions, 'VIEW_FORMULARY') WHERE user_id = ANY($1)`,
      [[older.user_id, denied.user_id, nurse.user_id]]);
    await pool.query(`UPDATE users SET denied_permissions = ARRAY['VIEW_FORMULARY'] WHERE user_id = $1`, [denied.user_id]);
    const migration = readFileSync(new URL('../migrations/020_doctor_formulary_read.sql', import.meta.url), 'utf8');
    await pool.query(migration.slice(0, migration.indexOf('UPDATE users u')));
    await pool.query(migration.slice(migration.indexOf('UPDATE users u')));
    await pool.query(migration.slice(migration.indexOf('UPDATE users u'))); // repeat-safe

    const stored = async (id) => (await pool.query('SELECT permissions FROM users WHERE user_id = $1', [id])).rows[0].permissions;
    expect((await stored(older.user_id)).filter((c) => c === 'VIEW_FORMULARY')).toHaveLength(1);
    expect(await stored(denied.user_id)).not.toContain('VIEW_FORMULARY');
    expect(await stored(nurse.user_id)).not.toContain('VIEW_FORMULARY');
    const legacy = await pool.query(
      `INSERT INTO users (username, password_hash, role, full_name)
       VALUES ('legacy_doctor_formulary', 'x', 'DOCTOR', 'Legacy Doctor') RETURNING permissions`,
    );
    expect(legacy.rows[0].permissions).toContain('VIEW_FORMULARY');
    expect(legacy.rows[0].permissions).not.toContain('MANAGE_FORMULARY');
  });

  it('the DOCTOR profile reads the formulary but cannot manage it or see pharmacy stock and prescriptions', () => {
    const { permissions } = resolveProfiles(['DOCTOR']);
    expect(permissions).toContain('VIEW_FORMULARY');
    for (const code of ['MANAGE_FORMULARY', 'VIEW_INVENTORY', 'VIEW_PRESCRIPTIONS', 'DISPENSE', 'RECORD_STOCK_MOVEMENT', 'CANCEL_PRESCRIPTION']) {
      expect(permissions).not.toContain(code);
    }
    expect(resolveProfiles(['NURSE']).permissions).not.toContain('VIEW_FORMULARY');
    expect(resolveProfiles(['RECEPTION']).permissions).not.toContain('VIEW_FORMULARY');
  });

  it('clinical-svc grants: DOCTOR and NURSE get their clinical actions, ADMIN only unlock, RECEPTION none', () => {
    const clinical = (profile) => resolveProfiles([profile]).permissions.filter((c) => PERMISSIONS.find((x) => x.code === c)?.portal === 'clinical');
    expect(clinical('DOCTOR')).toEqual(['CREATE_ENCOUNTER', 'VIEW_ENCOUNTER', 'WRITE_SOAP', 'RECORD_VITALS', 'MANAGE_DIAGNOSES', 'SEARCH_ICD10',
      'CREATE_PRESCRIPTION', 'CREATE_LAB_REQUEST', 'CREATE_REFERRAL', 'FINALISE_ENCOUNTER']);
    expect(clinical('NURSE')).toEqual(['VIEW_ENCOUNTER', 'RECORD_VITALS', 'SEARCH_ICD10']);
    expect(clinical('ADMIN')).toEqual(['UNLOCK_ENCOUNTER']);
    expect(clinical('RECEPTION')).toEqual([]);
    expect(clinical('LABORATORY')).toEqual([]);
  });

  it('maternity-svc grants: DOCTOR and NURSE get the maternity actions, ADMIN and RECEPTION none', () => {
    const maternity = (profile) => resolveProfiles([profile]).permissions.filter((c) => PERMISSIONS.find((x) => x.code === c)?.portal === 'maternity');
    const all = ['VIEW_PREGNANCY', 'ENROL_PREGNANCY', 'RECORD_ANC_VISIT', 'RECORD_LABOUR'];
    expect(maternity('DOCTOR')).toEqual(all);
    expect(maternity('NURSE')).toEqual(all);
    expect(maternity('ADMIN')).toEqual([]);
    expect(maternity('RECEPTION')).toEqual([]);
    expect(maternity('LABORATORY')).toEqual([]);
    expect(maternity('PHARMACY')).toEqual([]);
    expect(maternity('CASHIER')).toEqual([]);
  });

  it('migration 012 backfill: doctors and nurses gain maternity codes, denials are kept, Reception and Admin gain none', async () => {
    const doc = await createUser(pool, { username: 'doctor_mat', role: 'DOCTOR' });
    const nurse = await createUser(pool, { username: 'nurse_mat', role: 'NURSE' });
    const reception = await createUser(pool, { username: 'reception_mat', role: 'NURSE' });
    const maternityCodes = new Set(PERMISSIONS.filter((x) => x.portal === 'maternity').map((x) => x.code));
    // Pre-012 state: bundles without maternity codes; the nurse has RECORD_LABOUR denied.
    for (const [u, profile, denied] of [[doc, 'DOCTOR', []], [nurse, 'NURSE', ['RECORD_LABOUR']], [reception, 'RECEPTION', []]]) {
      const old = resolveProfiles([profile]).permissions.filter((c) => !maternityCodes.has(c));
      await pool.query('UPDATE users SET profiles = $2, permissions = $3, denied_permissions = $4 WHERE user_id = $1', [u.user_id, [profile], old, denied]);
    }
    const adminBefore = (await pool.query('SELECT permissions FROM users WHERE user_id = $1', [admin.user_id])).rows[0].permissions;

    const sql = readFileSync(new URL('../migrations/012_maternity_permissions.sql', import.meta.url), 'utf8');
    await pool.query(sql.slice(sql.indexOf('UPDATE users u')));
    await pool.query(sql.slice(sql.indexOf('UPDATE users u'))); // repeat-safe

    const perms = async (id) => (await pool.query('SELECT permissions FROM users WHERE user_id = $1', [id])).rows[0].permissions;
    expect([...(await perms(doc.user_id))].sort()).toEqual([...effectivePermissions(['DOCTOR'])].sort());
    expect([...(await perms(nurse.user_id))].sort()).toEqual([...effectivePermissions(['NURSE'], ['RECORD_LABOUR'])].sort());
    expect(await perms(nurse.user_id)).not.toContain('RECORD_LABOUR');
    expect((await perms(reception.user_id)).filter((c) => maternityCodes.has(c))).toEqual([]);
    expect(await perms(admin.user_id)).toEqual(adminBefore);
    expect(decodeJwt(await tokenFor('doctor_mat')).permissions).toContain('VIEW_PREGNANCY');
  });

  it('migration 012 trigger: a legacy NURSE insert gets the maternity codes in its default bundle', async () => {
    const sql = readFileSync(new URL('../migrations/012_maternity_permissions.sql', import.meta.url), 'utf8');
    await pool.query(sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION'), sql.indexOf('UPDATE users u')));
    const { rows: [row] } = await pool.query(
      `INSERT INTO users (username, password_hash, role, full_name) VALUES ('legacy_nurse', 'x', 'NURSE', 'Legacy Nurse') RETURNING permissions`,
    );
    expect([...row.permissions].sort()).toEqual([...effectivePermissions(['NURSE'])].sort());
  });

  it('migration 011 backfill: existing doctors and nurses gain clinical codes, denials are kept, the set matches the app', async () => {
    const doc = await createUser(pool, { username: 'doctor_old', role: 'DOCTOR' });
    const nurse = await createUser(pool, { username: 'nurse_old', role: 'NURSE' });
    const clinicalCodes = new Set(PERMISSIONS.filter((x) => x.portal === 'clinical').map((x) => x.code));
    // Pre-011 state: the bundles without clinical codes; the doctor has CREATE_REFERRAL denied.
    for (const [u, profile, denied] of [[doc, 'DOCTOR', ['CREATE_REFERRAL']], [nurse, 'NURSE', []]]) {
      const old = resolveProfiles([profile]).permissions.filter((c) => !clinicalCodes.has(c));
      await pool.query('UPDATE users SET permissions = $2, denied_permissions = $3 WHERE user_id = $1', [u.user_id, old, denied]);
    }
    const adminBefore = resolveProfiles(['ADMIN']).permissions.filter((c) => c !== 'UNLOCK_ENCOUNTER');
    await pool.query('UPDATE users SET permissions = $2 WHERE user_id = $1', [admin.user_id, adminBefore]);

    const sql = readFileSync(new URL('../migrations/011_clinical_permissions.sql', import.meta.url), 'utf8');
    await pool.query(sql.slice(sql.indexOf('UPDATE users u')));
    await pool.query(sql.slice(sql.indexOf('UPDATE users u'))); // repeat-safe

    const perms = async (id) => (await pool.query('SELECT permissions FROM users WHERE user_id = $1', [id])).rows[0].permissions;
    expect([...(await perms(doc.user_id))].sort()).toEqual([...effectivePermissions(['DOCTOR'], ['CREATE_REFERRAL'])].sort());
    expect(await perms(doc.user_id)).not.toContain('CREATE_REFERRAL');
    expect([...(await perms(nurse.user_id))].sort()).toEqual([...effectivePermissions(['NURSE'])].sort());
    expect([...(await perms(admin.user_id))].sort()).toEqual([...effectivePermissions(['ADMIN'])].sort());
    expect(decodeJwt(await tokenFor('doctor_old')).permissions).toContain('CREATE_ENCOUNTER');
  });

  it('two Admins demoting each other at the same moment: one wins, one active Admin always remains', async () => {
    const other = await createUser(pool, { username: 'admin_two', role: 'ADMIN' });
    const otherToken = await tokenFor('admin_two');
    const results = await Promise.all([
      as(adminToken).put(`/api/v1/users/${other.user_id}`, { role: 'NURSE' }),
      as(otherToken).put(`/api/v1/users/${admin.user_id}`, { isActive: false }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, expect.any(Number)]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    // the loser is refused either because it is no longer an Admin (403/401) or by the last-Admin rule (422)
    expect([401, 403, 422]).toContain(results.find((r) => r.status !== 200).status);
    const { rows: [{ n }] } = await pool.query(`SELECT count(*)::int AS n FROM users WHERE role = 'ADMIN' AND is_active`);
    expect(n).toBe(1);
  });

  it('422 for an empty or invalid body; 404 for an unknown user', async () => {
    const nurse = await createUser(pool, { username: 'nurse_amina' });
    expect((await as(adminToken).put(`/api/v1/users/${nurse.user_id}`, {})).body.error.fields[0].field).toBe('body');
    const bad = await as(adminToken).put(`/api/v1/users/${nurse.user_id}`, { role: 'Nurse', isActive: 'no', email: 'x' });
    expect(bad.body.error.fields.map((f) => f.field)).toEqual(['role', 'email', 'isActive']);
    expect((await as(adminToken).put('/api/v1/users/00000000-0000-4000-8000-000000000000', { fullName: 'X' })).status).toBe(404);
  });
});

describe('unlock and reset password (FR-IDN-05, SRS-SEC-09)', () => {
  it('TC-IDN-005: unlock needs a reason, resets the counter and is audited with it', async () => {
    const nurse = await createUser(pool, { username: 'nurse_amina', lockedAt: new Date(), failedLoginCount: 5 });
    expect((await as(adminToken).post(`/api/v1/users/${nurse.user_id}/unlock`, {})).body.error.fields).toEqual([{ field: 'reason', message: 'is required' }]);
    const res = await as(adminToken).post(`/api/v1/users/${nurse.user_id}/unlock`, { reason: 'Identity confirmed by phone' });
    expect(res.body.data).toMatchObject({ isLocked: false, failedLoginCount: 0 });
    expect((await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: PASSWORD })).status).toBe(200);
    expect((await auditRows(pool, 'ACCOUNT_UNLOCKED'))[0]).toMatchObject({
      user_id: admin.user_id, resource_id: nurse.user_id, details: { reason: 'Identity confirmed by phone', wasLocked: true, failedLoginCount: 5 },
    });
  });

  it('reset gives a one-time password, forces a change and ends every session', async () => {
    const nurse = await createUser(pool, { username: 'nurse_amina' });
    const s = (await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: PASSWORD })).body.data;
    const res = await as(adminToken).post(`/api/v1/users/${nurse.user_id}/reset-password`, {});
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ temporaryPassword: expect.any(String), user: { mustChangePassword: true } });

    expect((await request(ctx.app).post('/api/v1/auth/refresh').send({ refreshToken: s.refreshToken })).status).toBe(401);
    expect((await as(s.accessToken).get('/api/v1/users')).status).toBe(403); // password change pending
    expect((await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: PASSWORD })).status).toBe(401);
    const temp = await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: res.body.data.temporaryPassword });
    expect(temp.body.data.refreshToken).toBeNull();
    const [audit] = await auditRows(pool, 'PASSWORD_RESET_BY_ADMIN');
    expect(audit.details).toEqual({ revokedSessions: 1 });
    expect(JSON.stringify(audit)).not.toContain(res.body.data.temporaryPassword);
  });

  it('an Admin cannot reset their own password here', async () => {
    expect((await as(adminToken).post(`/api/v1/users/${admin.user_id}/reset-password`, {})).status).toBe(403);
  });
});

describe('high-risk grant policy (Scenario F)', () => {
  /** An ADMIN-account whose IDENTITY_GRANT_HIGH_RISK authority is withheld via deniedPermissions. */
  async function limitedAdminToken() {
    const created = await as(adminToken).post('/api/v1/users', {
      username: 'admin_limited', fullName: 'Limited Admin', profiles: ['ADMIN'],
      deniedPermissions: ['IDENTITY_GRANT_HIGH_RISK'], phone: '+237650000005', deliveryChannel: 'SMS',
    });
    expect(created.status).toBe(201);
    const activationToken = new URL(created.body.data.invitation.activationUrl).searchParams.get('token');
    expect((await request(ctx.app).post('/api/v1/auth/activate')
      .send({ token: activationToken, password: 'Limit-Strong-Pass-7!' })).status).toBe(200);
    return tokenFor('admin_limited', 'Limit-Strong-Pass-7!');
  }

  it('an Admin without the authority cannot assign the ADMIN profile; routine grants still work', async () => {
    const limited = await limitedAdminToken();
    const target = await createUser(pool, { username: 'nurse_amina' });

    const escalate = await as(limited).put(`/api/v1/users/${target.user_id}`, { profiles: ['ADMIN'] });
    expect(escalate.status).toBe(403);
    expect(escalate.body.error.code).toBe('ERR_FORBIDDEN');
    expect(escalate.body.error.message).toMatch(/high-risk permissions/);

    const routine = await as(limited).put(`/api/v1/users/${target.user_id}`, { profiles: ['NURSE', 'RECEPTION'] });
    expect(routine.status).toBe(200);
    expect(routine.body.data.profiles).toEqual(['NURSE', 'RECEPTION']);

    const authorized = await as(adminToken).put(`/api/v1/users/${target.user_id}`, { profiles: ['ADMIN'] });
    expect(authorized.status).toBe(200);
    expect(authorized.body.data.role).toBe('ADMIN');
  });

  it('an Admin without the authority cannot create an administrator account', async () => {
    const limited = await limitedAdminToken();
    const create = await as(limited).post('/api/v1/users', {
      username: 'admin_two', fullName: 'Second Admin', profiles: ['ADMIN'], phone: '+237650000006', deliveryChannel: 'SMS',
    });
    expect(create.status).toBe(403);
    expect(create.body.error.code).toBe('ERR_FORBIDDEN');
    expect(create.body.error.message).toMatch(/high-risk permissions/);

    const routine = await as(limited).post('/api/v1/users', {
      username: 'nurse_bih', fullName: 'Bih Example', profiles: ['NURSE'], phone: '+237650000007', deliveryChannel: 'SMS',
    });
    expect(routine.status).toBe(201);
  });

  it('demotions and denials never require the high-risk authority', async () => {
    const limited = await limitedAdminToken();
    const adminTwo = await createUser(pool, { username: 'admin_two', role: 'ADMIN' });

    const demote = await as(limited).put(`/api/v1/users/${adminTwo.user_id}`, { profiles: ['DOCTOR'] });
    expect(demote.status).toBe(200);
    expect(demote.body.data.role).toBe('DOCTOR');
  });
});
