// WHAT: Backup monitor and restore drills (FR-ADM-08/11, NFR-REL-04): internal backup-run recording
// with strict validation (label-only destinations), the Admin status summary (RPO posture,
// verification), histories, and restore-drill recording with server-derived RTO outcome.
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PASSWORD, auditRows, createTestApp, createUser } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

const INTERNAL = 's'.repeat(40);
const iso = (date) => date.toISOString();

let pool;
let ctx;
let adminToken;

beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  ctx = await createTestApp(pool, { INTERNAL_SERVICE_TOKEN: INTERNAL });
  await createUser(pool, { username: 'admin_one', role: 'ADMIN' });
  adminToken = await request(ctx.app).post('/api/v1/auth/login').send({ username: 'admin_one', password: PASSWORD })
    .then((res) => res.body.data.accessToken);
});

const as = (token) => ({
  get: (p) => request(ctx.app).get(p).set('Authorization', `Bearer ${token}`),
  post: (p, b) => request(ctx.app).post(p).set('Authorization', `Bearer ${token}`).send(b),
});
const recordRun = (body) =>
  request(ctx.app).post('/api/v1/internal/backups').set('X-Internal-Token', INTERNAL).send(body);

const successRun = (overrides = {}) => ({
  status: 'SUCCESS', backupType: 'INCREMENTAL', startedAt: iso(new Date(Date.now() - 12 * 60_000)),
  finishedAt: iso(new Date()), destination: 'nas-secondary', encrypted: true, sizeBytes: 412345678,
  verified: true, ...overrides,
});

describe('POST /api/v1/internal/backups', () => {
  it('records a run for the backup agent; anonymous or wrong token 401', async () => {
    const res = await recordRun(successRun());
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'SUCCESS', backupType: 'INCREMENTAL', destination: 'nas-secondary',
      encrypted: true, verified: true, backupId: expect.any(String),
    });
    expect((await request(ctx.app).post('/api/v1/internal/backups').send(successRun())).status).toBe(401);
    expect((await request(ctx.app).post('/api/v1/internal/backups')
      .set('X-Internal-Token', 't'.repeat(40)).send(successRun())).status).toBe(401);
    expect((await auditRows(pool, 'BACKUP_RECORDED'))).toHaveLength(1);
  });

  it('422 for bad enums, finished before started and URI-shaped destinations (label only)', async () => {
    const bad = await recordRun({
      status: 'MAYBE', backupType: 'WAL', startedAt: iso(new Date()), finishedAt: iso(new Date()),
      destination: 'nas-secondary',
    });
    expect(bad.status).toBe(422);
    expect(bad.body.error.fields.map((f) => f.field)).toEqual(['status']);

    const backwards = await recordRun(successRun({
      startedAt: iso(new Date()), finishedAt: iso(new Date(Date.now() - 60_000)),
    }));
    expect(backwards.status).toBe(422);
    expect(backwards.body.error.fields.map((f) => f.field)).toEqual(['finishedAt']);

    const uri = await recordRun(successRun({ destination: 'https://user:secret@nas.example/path' }));
    expect(uri.status).toBe(422);
    expect(uri.body.error.fields.map((f) => f.field)).toEqual(['destination']);
  });
});

describe('GET /api/v1/backup/status', () => {
  it('Admin only; reports last runs, RPO posture and verification', async () => {
    expect((await request(ctx.app).get('/api/v1/backup/status')).status).toBe(401);
    await createUser(pool, { username: 'nurse_amina' });
    const nurse = await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: PASSWORD });
    expect((await as(nurse.body.data.accessToken).get('/api/v1/backup/status')).status).toBe(403);

    expect((await recordRun(successRun({
      startedAt: iso(new Date(Date.now() - 2 * 3600_000 - 600_000)),
      finishedAt: iso(new Date(Date.now() - 2 * 3600_000)),
    }))).status).toBe(201);
    expect((await recordRun({ ...successRun(), status: 'FAILED', verified: false, failureReason: 'NAS unreachable' })).status).toBe(201);

    const res = await as(adminToken).get('/api/v1/backup/status');
    expect(res.status).toBe(200);
    expect(res.body.data.lastSuccessfulBackup).toMatchObject({ status: 'SUCCESS', destination: 'nas-secondary' });
    expect(res.body.data.lastFailedBackup).toMatchObject({ status: 'FAILED', failureReason: 'NAS unreachable' });
    // The last success is 2 hours old: past the 60-minute RPO target.
    expect(res.body.data.rpo).toMatchObject({ targetMinutes: 60, breached: true });
    expect(res.body.data.rpo.minutesSinceLastSuccess).toBeGreaterThanOrEqual(119);
    expect(res.body.data.verification).toMatchObject({ dailyExpected: true });
    expect(res.body.data.lastRestoreDrill).toBeNull();
  });

  it('with no runs at all the posture is breached; a fresh run clears it', async () => {
    const empty = await as(adminToken).get('/api/v1/backup/status');
    expect(empty.body.data).toMatchObject({
      lastSuccessfulBackup: null, lastFailedBackup: null,
      rpo: { minutesSinceLastSuccess: null, breached: true },
    });
    await recordRun(successRun());
    const fresh = await as(adminToken).get('/api/v1/backup/status');
    expect(fresh.body.data.rpo).toMatchObject({ breached: false });
    expect(fresh.body.data.rpo.minutesSinceLastSuccess).toBe(0);
    expect(fresh.body.data.verification.lastVerifiedAt).not.toBeNull();
  });
});

describe('GET/POST /api/v1/backup/runs and /api/v1/backup/drills', () => {
  it('lists runs newest first with pagination', async () => {
    for (let i = 3; i >= 1; i -= 1) {
      await recordRun(successRun({ finishedAt: iso(new Date(Date.now() - i * 60_000)), sizeBytes: 1000 * i }));
    }
    const res = await as(adminToken).get('/api/v1/backup/runs?pageSize=2');
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(2);
    expect(res.body.data.pagination).toMatchObject({ page: 1, pageSize: 2, total: 3, totalPages: 2 });
    expect(res.body.data.items[0].sizeBytes).toBe(1000);
  });

  it('records a restore drill with a server-derived RTO outcome and audits it', async () => {
    const run = await recordRun(successRun());
    const quick = await as(adminToken).post('/api/v1/backup/drills', {
      executedAt: iso(new Date()), durationMinutes: 45, backupId: run.body.data.backupId,
      notes: 'Quarterly drill: full restore verified against checksums.',
    });
    expect(quick.status).toBe(201);
    expect(quick.body.data).toMatchObject({ durationMinutes: 45, rtoMet: true, rtoTargetMinutes: 120 });

    const slow = await as(adminToken).post('/api/v1/backup/drills', {
      executedAt: iso(new Date()), durationMinutes: 180, notes: 'Slow restore from cold archive; investigate.',
    });
    expect(slow.body.data.rtoMet).toBe(false);

    expect((await auditRows(pool, 'RESTORE_DRILL_RECORDED'))).toHaveLength(2);
    const list = await as(adminToken).get('/api/v1/backup/drills');
    expect(list.body.data.items).toHaveLength(2);
    expect(list.body.data.items[0]).toMatchObject({ durationMinutes: 180, rtoMet: false, rtoTargetMinutes: 120 });

    const status = await as(adminToken).get('/api/v1/backup/status');
    expect(status.body.data.lastRestoreDrill).toMatchObject({ durationMinutes: 180 });
  });

  it('422 for missing notes or an out-of-range duration; non-Admins 403', async () => {
    const bad = await as(adminToken).post('/api/v1/backup/drills', { executedAt: iso(new Date()), durationMinutes: 0, notes: 'x' });
    expect(bad.status).toBe(422);
    expect(bad.body.error.fields.map((f) => f.field).sort()).toEqual(['durationMinutes']);

    const noNotes = await as(adminToken).post('/api/v1/backup/drills', { executedAt: iso(new Date()), durationMinutes: 30, notes: '  ' });
    expect(noNotes.status).toBe(422);
    expect(noNotes.body.error.fields.map((f) => f.field)).toEqual(['notes']);

    await createUser(pool, { username: 'nurse_amina' });
    const nurse = await request(ctx.app).post('/api/v1/auth/login').send({ username: 'nurse_amina', password: PASSWORD });
    expect((await as(nurse.body.data.accessToken).post('/api/v1/backup/drills', {
      executedAt: iso(new Date()), durationMinutes: 30, notes: 'Not allowed.',
    })).status).toBe(403);
  });
});
