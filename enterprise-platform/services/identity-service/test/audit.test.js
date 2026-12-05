import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { recordAudit } from '../src/audit/records.js';
import { PASSWORD, auditRows, createTestApp, createUser } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

const INTERNAL = 'i'.repeat(40);
let pool;
let ctx;
let admin;
let adminToken;

beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  ctx = await createTestApp(pool, { INTERNAL_SERVICE_TOKEN: INTERNAL });
  admin = await createUser(pool, { username: 'admin_one', role: 'ADMIN' });
  adminToken = (await request(ctx.app).post('/api/v1/auth/login').send({ username: 'admin_one', password: PASSWORD })).body.data.accessToken;
});

const get = (path, token = adminToken) => request(ctx.app).get(path).set('Authorization', `Bearer ${token}`);
const internal = (path, body, token = INTERNAL) => request(ctx.app).post(`/api/v1/internal${path}`)
  .set('X-Internal-Token', token).set('X-Service-Name', 'appointment-svc').send(body);
const entry = (over = {}) => ({
  userId: randomUUID(), role: 'NURSE', action: 'APPOINTMENT_BOOKED', resourceType: 'APPOINTMENT',
  resourceId: randomUUID(), sourceIp: '10.0.0.7', outcome: 'SUCCESS', details: { slot: 'MORNING' }, ...over,
});

describe('GET /api/v1/audit-logs (FR-IDN-03)', () => {
  it('filters by user, action, outcome and time window, newest first, paginated', async () => {
    const nurse = randomUUID();
    for (const [action, outcome] of [['RECORD_VIEWED', 'SUCCESS'], ['RECORD_UPDATED', 'SUCCESS'], ['RECORD_UPDATED', 'DENIED']]) {
      await recordAudit(pool, { actorId: nurse, actorRole: 'NURSE', action, resourceType: 'EMR', outcome, sourceIp: '10.0.0.1' });
    }
    const mine = await get(`/api/v1/audit-logs?userId=${nurse}`);
    expect(mine.body.data.pagination.total).toBe(3);
    expect(mine.body.data.items[0]).toMatchObject({ userId: nurse, role: 'NURSE', resourceType: 'EMR', action: 'RECORD_UPDATED', outcome: 'DENIED' });
    expect((await get(`/api/v1/audit-logs?userId=${nurse}&action=RECORD_UPDATED&outcome=SUCCESS`)).body.data.items).toHaveLength(1);
    expect((await get('/api/v1/audit-logs?role=NURSE&pageSize=2&page=2')).body.data).toMatchObject({
      items: [expect.anything()], pagination: { page: 2, pageSize: 2, total: 3, totalPages: 2 },
    });
    const future = new Date(Date.now() + 60_000).toISOString();
    expect((await get(`/api/v1/audit-logs?from=${encodeURIComponent(future)}`)).body.data.items).toEqual([]);
    expect((await get(`/api/v1/audit-logs?to=${encodeURIComponent(future)}&resourceType=EMR`)).body.data.pagination.total).toBe(3);
  });

  it('422 for bad filters', async () => {
    const res = await get('/api/v1/audit-logs?from=yesterday&userId=42&outcome=OK&action=DROP;TABLE');
    expect(res.body.error.fields.map((f) => f.field)).toEqual(['from', 'userId', 'action', 'outcome']);
    const range = await get('/api/v1/audit-logs?from=2027-01-02&to=2027-01-01');
    expect(range.body.error.fields).toEqual([{ field: 'to', message: 'must not be before from' }]);
  });

  it('Admin only', async () => {
    await createUser(pool, { username: 'nurse_amina' });
    const nurse = (await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: PASSWORD })).body.data.accessToken;
    expect((await get('/api/v1/audit-logs', nurse)).status).toBe(403);
    expect((await get('/api/v1/audit-logs/export', nurse)).status).toBe(403);
    expect((await request(ctx.app).get('/api/v1/audit-logs')).status).toBe(401);
  });

  it('there is no route that changes or deletes an entry (SRS-SEC-10)', async () => {
    const [any] = await auditRows(pool);
    for (const method of ['put', 'patch', 'delete']) {
      const res = await request(ctx.app)[method](`/api/v1/audit-logs/${any.audit_id}`).set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(404);
    }
  });
});

describe('GET /api/v1/audit-logs/export (SRS-SEC-14)', () => {
  it('returns CSV, neutralises formulas, and records AUDIT_EXPORT with the filters and row count', async () => {
    await recordAudit(pool, {
      actorId: admin.user_id, actorRole: 'ADMIN', action: 'NOTE', resourceType: 'EMR', sourceIp: '10.0.0.1',
      details: { note: '=HYPERLINK("http://evil")', comma: 'a,b' },
    });
    const res = await get('/api/v1/audit-logs/export?format=csv&resourceType=EMR');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="audit-logs-.*\.csv"/);
    expect(res.headers['x-export-row-count']).toBe('1');
    const lines = res.text.trim().split('\r\n');
    expect(lines[0]).toBe('auditId,timestamp,userId,role,action,resourceType,resourceId,sourceIp,outcome,correlationId,details');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"{""note"":""=HYPERLINK(\\""http://evil\\"")"",""comma"":""a,b""}"');

    const [exp] = await auditRows(pool, 'AUDIT_EXPORT');
    expect(exp).toMatchObject({ user_id: admin.user_id, role: 'ADMIN', resource_type: 'AUDIT_LOG', details: { format: 'csv', filters: { resourceType: 'EMR' }, rowCount: 1, truncated: false } });
  });

  it('cells starting with = + - @ get a leading quote', async () => {
    await recordAudit(pool, { actorId: admin.user_id, actorRole: '=cmd', action: '+SUM', resourceType: 'X', sourceIp: '-1' });
    const res = await get('/api/v1/audit-logs/export?resourceType=X');
    expect(res.text).toContain(",'=cmd,'+SUM,X,,'-1,");
  });

  it('pdf is refused for now with 422', async () => {
    const res = await get('/api/v1/audit-logs/export?format=pdf');
    expect(res.status).toBe(422);
    expect(res.body.error.fields).toEqual([{ field: 'format', message: 'Only csv is supported for now' }]);
    expect(await auditRows(pool, 'AUDIT_EXPORT')).toHaveLength(0);
  });
});

describe('POST /api/v1/internal/audit-logs (NFR-SEC-03)', () => {
  it('appends an entry from a sibling service, keeping its time and name in details', async () => {
    const body = entry({ timestamp: '2027-01-04T08:00:00Z', correlationId: 'corr-77' });
    const res = await internal('/audit-logs', body);
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ recorded: true, duplicate: false });
    const [row] = await auditRows(pool, 'APPOINTMENT_BOOKED');
    expect(row).toMatchObject({
      user_id: body.userId, role: 'NURSE', resource_id: body.resourceId, source_ip: '10.0.0.7', outcome: 'SUCCESS', correlation_id: 'corr-77',
      details: { slot: 'MORNING', sourceService: 'appointment-svc', occurredAt: '2027-01-04T08:00:00.000Z' },
    });
    expect(row.timestamp.getFullYear()).toBe(new Date().getFullYear()); // server time, not the producer's
  });

  it('is idempotent on eventId (at-least-once delivery, SRS-INT-28)', async () => {
    const body = entry({ eventId: 'evt-123' });
    expect((await internal('/audit-logs', body)).status).toBe(201);
    const again = await internal('/audit-logs', body);
    expect(again.status).toBe(200);
    expect(again.body.data).toEqual({ recorded: false, duplicate: true });
    expect(await auditRows(pool, 'APPOINTMENT_BOOKED')).toHaveLength(1);
  });

  it('validates every field', async () => {
    const res = await internal('/audit-logs', { userId: 'x', outcome: 'MAYBE', details: [1], timestamp: 'soon', resourceId: 'y' });
    expect(res.status).toBe(422);
    expect(res.body.error.fields.map((f) => f.field)).toEqual(['userId', 'role', 'action', 'resourceType', 'sourceIp', 'resourceId', 'outcome', 'details', 'timestamp']);
  });

  it('refuses callers without the right X-Internal-Token, and everyone when no token is configured', async () => {
    expect((await internal('/audit-logs', entry(), 'nope')).status).toBe(401);
    expect((await request(ctx.app).post('/api/v1/internal/audit-logs').send(entry())).body.error).toMatchObject({
      code: 'ERR_AUTH_REQUIRED', message: 'A valid internal service token is required',
    });
    expect((await request(ctx.app).post('/api/v1/internal/audit-logs').set('Authorization', `Bearer ${adminToken}`).send(entry())).status).toBe(401);
    const unconfigured = await createTestApp(pool);
    expect((await request(unconfigured.app).post('/api/v1/internal/audit-logs').set('X-Internal-Token', '').send(entry())).status).toBe(401);
  });
});

describe('POST /api/v1/internal/auth/validate (SRS §6.2)', () => {
  it('reports a live token with the stored role, and inactive for revoked users, restricted or bad tokens', async () => {
    const nurse = await createUser(pool, { username: 'nurse_amina' });
    const token = (await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: PASSWORD })).body.data.accessToken;
    const ok = await internal('/auth/validate', { token });
    expect(ok.body.data).toMatchObject({
      active: true, userId: nurse.user_id, username: 'nurse_amina', role: 'NURSE',
      roles: ['NURSE'], profiles: ['NURSE'], permissions: expect.any(Array), deniedPermissions: [],
      expiresAt: expect.any(String),
    });

    expect((await internal('/auth/validate', { token: 'garbage' })).body.data).toEqual({ active: false });
    await pool.query('UPDATE users SET is_active = FALSE WHERE user_id = $1', [nurse.user_id]);
    expect((await internal('/auth/validate', { token })).body.data).toEqual({ active: false });

    await createUser(pool, { username: 'temp_user', mustChangePassword: true });
    const restricted = (await request(ctx.app).post('/api/v1/auth/login').send({ username: 'temp_user', password: PASSWORD })).body.data.accessToken;
    expect((await internal('/auth/validate', { token: restricted })).body.data).toEqual({ active: false });
    expect((await internal('/auth/validate', {})).status).toBe(422);
  });

  it('is not reachable without the internal token', async () => {
    expect((await request(ctx.app).post('/api/v1/internal/auth/validate').send({ token: 'x' })).status).toBe(401);
  });
});
