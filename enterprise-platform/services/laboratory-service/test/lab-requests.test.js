import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { as, createTestApp, haemoglobin, labEvent, outbox, sendEvent, tokenFor } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

const LAB_ID = randomUUID();
let pool;
let app;
let admin;
let lab;
let doctor;

beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  app = createTestApp(pool);
  admin = as(app, await tokenFor('ADMIN'));
  lab = as(app, await tokenFor('LABORATORY', { userId: LAB_ID }));
  doctor = as(app, await tokenFor('DOCTOR'));
});

const addTest = async (over) => (await admin.post('/api/v1/test-catalogue', haemoglobin(over))).body.data;
const receive = async (testId, over, envelope) => {
  const evt = labEvent(testId, over, envelope);
  const res = await sendEvent(app, evt);
  expect(res.status).toBe(201);
  return evt.data.labRequestId;
};
const setStatus = (id, body, who = lab) => who.put(`/api/v1/lab-requests/${id}/status`, body);
const raw = async (id) => (await pool.query('SELECT * FROM lab_request WHERE lab_request_id = $1', [id])).rows[0];

describe('test catalogue (FR-LAB-06, TC-LAB-006)', () => {
  it('vetoes only the denied action for an otherwise permitted laboratory user', async () => {
    const restricted = as(app, await tokenFor('LABORATORY', { claims: { deniedPermissions: ['VIEW_LAB_REQUESTS'] } }));
    expect((await restricted.get('/api/v1/lab-requests')).status).toBe(403);
    expect((await restricted.get('/api/v1/test-catalogue')).status).toBe(200);
  });

  it('does not grant laboratory routes absent from a signed allow-list', async () => {
    const reception = as(app, await tokenFor('LABORATORY', {
      claims: { permissions: ['register', 'search', 'BOOK_APPOINTMENT', 'CHECK_IN', 'VIEW_QUEUE'] },
    }));
    expect((await reception.get('/api/v1/test-catalogue')).status).toBe(403);
  });

  it('Admin creates a test; code is stored upper-case; audited', async () => {
    const res = await admin.post('/api/v1/test-catalogue', haemoglobin({ testCode: 'hb-1' }));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ testCode: 'HB-1', testName: 'Haemoglobin', referenceRangeLow: 11.5, referenceRangeHigh: 16.5, referenceRangeUnit: 'g/dL', isActive: true });
    expect((await outbox(pool, 'audit.recorded.v1'))[0].payload).toMatchObject({ action: 'TEST_CREATED', role: 'ADMIN', resourceType: 'LAB_TEST' });
  });

  it('validates fields and the reference range', async () => {
    const bad = await admin.post('/api/v1/test-catalogue', { testCode: 'bad code!', testName: '', referenceRangeLow: 'x', colour: 1 });
    expect(bad.status).toBe(422);
    expect(bad.body.error.fields.map((f) => f.field)).toEqual(['colour', 'testCode', 'testName', 'specimenType', 'referenceRangeLow']);
    const order = await admin.post('/api/v1/test-catalogue', haemoglobin({ referenceRangeLow: 20 }));
    expect(order.body.error.fields).toEqual([{ field: 'referenceRangeHigh', message: 'must be greater than referenceRangeLow' }]);
    const unit = await admin.post('/api/v1/test-catalogue', haemoglobin({ referenceRangeUnit: undefined }));
    expect(unit.body.error.fields[0].field).toBe('referenceRangeUnit');
    const qualitative = await admin.post('/api/v1/test-catalogue', { testCode: 'HIV', testName: 'HIV rapid test', specimenType: 'Blood' });
    expect(qualitative.body.data).toMatchObject({ referenceRangeLow: null, referenceRangeHigh: null, turnaroundTimeMinutes: null });
  });

  it('active codes are unique; deactivate keeps history and frees the code; reactivation can clash', async () => {
    const t = await addTest();
    expect((await admin.post('/api/v1/test-catalogue', haemoglobin({ testCode: 'hb' }))).status).toBe(409);
    const off = await admin.put(`/api/v1/test-catalogue/${t.testId}/deactivate`);
    expect(off.body.data.isActive).toBe(false);
    expect((await admin.post('/api/v1/test-catalogue', haemoglobin())).status).toBe(201);
    expect((await admin.put(`/api/v1/test-catalogue/${t.testId}`, { isActive: true })).status).toBe(409);
    expect((await outbox(pool, 'audit.recorded.v1')).map((r) => r.payload.action)).toContain('TEST_DEACTIVATED');
  });

  it('update merges with the stored range; empty and unknown changes are refused', async () => {
    const t = await addTest();
    expect((await admin.put(`/api/v1/test-catalogue/${t.testId}`, { referenceRangeHigh: 10 })).body.error.fields[0].field).toBe('referenceRangeHigh');
    expect((await admin.put(`/api/v1/test-catalogue/${t.testId}`, { referenceRangeHigh: 17.5 })).body.data.referenceRangeHigh).toBe(17.5);
    expect((await admin.put(`/api/v1/test-catalogue/${t.testId}`, {})).body.error.fields[0].field).toBe('body');
    expect((await admin.put(`/api/v1/test-catalogue/${t.testId}`, { createdBy: 'x' })).body.error.fields[0].field).toBe('createdBy');
    expect((await admin.put(`/api/v1/test-catalogue/${randomUUID()}`, { testName: 'X' })).status).toBe(404);
  });

  it('lab staff and doctors read the catalogue (active by default) but cannot change it', async () => {
    await addTest();
    const old = await addTest({ testCode: 'OLD', testName: 'Old test' });
    await admin.put(`/api/v1/test-catalogue/${old.testId}/deactivate`);
    expect((await doctor.get('/api/v1/test-catalogue')).body.data.items.map((t) => t.testCode)).toEqual(['HB']);
    expect((await lab.get('/api/v1/test-catalogue?isActive=false')).body.data.items.map((t) => t.testCode)).toEqual(['OLD']);
    expect((await lab.get('/api/v1/test-catalogue?search=haemo')).body.data.pagination.total).toBe(1);
    expect((await lab.post('/api/v1/test-catalogue', haemoglobin({ testCode: 'X' }))).status).toBe(403);
    expect((await doctor.put(`/api/v1/test-catalogue/${old.testId}`, { testName: 'X' })).status).toBe(403);
    expect((await as(app, await tokenFor('NURSE')).get('/api/v1/test-catalogue')).status).toBe(403);
  });
});

describe('lab.request.created.v1 intake (FR-LAB-01, SRS-INT-28)', () => {
  it('creates a REQUESTED request with a test snapshot; repeats change nothing; notes are encrypted at rest', async () => {
    const t = await addTest();
    const evt = labEvent(t.testId, { urgency: 'URGENT' });
    expect((await sendEvent(app, evt)).body.data).toEqual({ applied: true, duplicate: false });
    expect((await sendEvent(app, evt)).body.data).toEqual({ applied: false, duplicate: true });
    expect((await sendEvent(app, { ...evt, eventId: randomUUID() })).body.data).toEqual({ applied: false, duplicate: true });
    const row = await raw(evt.data.labRequestId);
    expect(row).toMatchObject({ status: 'REQUESTED', urgency: 'URGENT', test_code: 'HB', test_name: 'Haemoglobin', ref_range_unit: 'g/dL' });
    expect(row.clinical_notes).toMatch(/^v1\./);
    expect(row.clinical_notes).not.toContain('anaemia');
  });

  it('a later catalogue change does not alter the snapshot (OD-LAB-003)', async () => {
    const t = await addTest();
    const id = await receive(t.testId);
    await admin.put(`/api/v1/test-catalogue/${t.testId}`, { referenceRangeHigh: 18 });
    expect((await lab.get(`/api/v1/lab-requests/${id}`)).body.data.referenceRange).toEqual({ low: 11.5, high: 16.5, unit: 'g/dL' });
  });

  it('accepts the platform envelope; refuses unknown tests, bad events and callers without the token', async () => {
    const t = await addTest();
    const { data, ...rest } = labEvent(t.testId);
    expect((await sendEvent(app, { ...rest, payload: data })).status).toBe(201);
    const unknown = await sendEvent(app, labEvent(randomUUID()));
    expect(unknown.body.error.fields).toEqual([{ field: 'data.testId', message: 'is not a test in the catalogue' }]);
    const bad = await sendEvent(app, { eventId: 'e', eventType: 'lab.result.validated.v1', data: { urgency: 'NOW' } });
    expect(bad.body.error.fields.map((f) => f.field)).toEqual(['eventType', 'data.labRequestId', 'data.encounterId', 'data.patientId', 'data.testId', 'data.requestedBy', 'data.urgency']);
    expect((await sendEvent(app, labEvent(t.testId), 'wrong')).status).toBe(401);
  });
});

describe('worklist and detail by role (INT-LAB-01, SRS-BRL-04)', () => {
  it('lab staff see STAT first, oldest first; cancelled hidden unless asked; entries carry no PHI', async () => {
    const t = await addTest();
    const routine = await receive(t.testId, { urgency: 'ROUTINE', requestedAt: '2027-01-04T08:00:00Z' });
    const stat = await receive(t.testId, { urgency: 'STAT', requestedAt: '2027-01-04T09:00:00Z' });
    const urgent = await receive(t.testId, { urgency: 'URGENT', requestedAt: '2027-01-04T07:00:00Z' });
    const gone = await receive(t.testId);
    await setStatus(gone, { status: 'CANCELLED', cancellationReason: 'Duplicate order' });
    const list = await lab.get('/api/v1/lab-requests');
    expect(list.body.data.items.map((i) => i.labRequestId)).toEqual([stat, urgent, routine]);
    expect(JSON.stringify(list.body.data)).not.toContain('anaemia');
    expect((await lab.get('/api/v1/lab-requests?status=CANCELLED')).body.data.items.map((i) => i.labRequestId)).toEqual([gone]);
    expect((await lab.get('/api/v1/lab-requests?urgency=STAT&limit=1')).body.data.pagination).toMatchObject({ total: 1, pageSize: 1 });
    expect((await lab.get('/api/v1/lab-requests?status=DONE&urgency=NOW&limit=500')).body.error.fields.map((f) => f.field)).toEqual(['pageSize', 'status', 'urgency']);
  });

  it('a doctor sees nothing before release: empty worklist, 404 on detail', async () => {
    const t = await addTest();
    const id = await receive(t.testId);
    expect((await doctor.get('/api/v1/lab-requests')).body.data.items).toEqual([]);
    expect((await doctor.get('/api/v1/lab-requests?status=REQUESTED')).body.data.items).toEqual([]);
    expect((await doctor.get(`/api/v1/lab-requests/${id}`)).status).toBe(404);
  });

  it('lab staff get PHI decrypted (audited); admin gets metadata only', async () => {
    const t = await addTest();
    const id = await receive(t.testId);
    const labView = await lab.get(`/api/v1/lab-requests/${id}`);
    expect(labView.body.data).toMatchObject({ labRequestId: id, status: 'REQUESTED', clinicalNotes: 'Fatigue, check for anaemia', resultValue: null });
    expect((await outbox(pool, 'audit.recorded.v1')).map((r) => r.payload.action)).toContain('LAB_REQUEST_VIEWED');
    const adminView = await admin.get(`/api/v1/lab-requests/${id}`);
    expect(adminView.body.data.labRequestId).toBe(id);
    expect(adminView.body.data).not.toHaveProperty('clinicalNotes');
    expect(adminView.body.data).not.toHaveProperty('resultValue');
    expect((await lab.get(`/api/v1/lab-requests/${randomUUID()}`)).status).toBe(404);
    expect((await as(app, await tokenFor('PHARMACY')).get('/api/v1/lab-requests')).status).toBe(403);
  });
});

describe('status transitions (INT-LAB-02, FR-LAB-02, state-machines.md)', () => {
  it('specimen receipt records server time, collection details and the technician', async () => {
    const t = await addTest();
    const id = await receive(t.testId);
    const collector = randomUUID();
    const res = await setStatus(id, { status: 'SPECIMEN_RECEIVED', specimenCollectedAt: '2026-01-04T08:10:00Z', collectorId: collector, specimenReceivedAt: '1999-01-01T00:00:00Z' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'SPECIMEN_RECEIVED', specimenType: 'Blood', specimenCollectedAt: '2026-01-04T08:10:00.000Z', collectorId: collector, labTechnicianId: LAB_ID });
    expect(Date.now() - Date.parse(res.body.data.specimenReceivedAt)).toBeLessThan(60_000); // server time, client value ignored
    expect((await setStatus(id, { status: 'IN_PROGRESS' })).body.data.status).toBe('IN_PROGRESS');
    const audits = (await outbox(pool, 'audit.recorded.v1')).filter((r) => r.payload.action === 'LAB_REQUEST_STATUS_CHANGED');
    expect(audits.map((a) => a.payload.details)).toEqual([{ from: 'REQUESTED', to: 'SPECIMEN_RECEIVED' }, { from: 'SPECIMEN_RECEIVED', to: 'IN_PROGRESS' }]);
  });

  it('forbidden transitions are 422; cancelled is terminal; reason required', async () => {
    const t = await addTest();
    const id = await receive(t.testId);
    const skip = await setStatus(id, { status: 'IN_PROGRESS' });
    expect(skip.status).toBe(422);
    expect(skip.body.error).toMatchObject({ code: 'ERR_BUSINESS_RULE', details: { rule: 'SM-LAB-01', from: 'REQUESTED', to: 'IN_PROGRESS' } });
    expect((await setStatus(id, { status: 'VALIDATED' })).body.error.fields[0]).toEqual({ field: 'status', message: 'must be SPECIMEN_RECEIVED, IN_PROGRESS or CANCELLED' });
    expect((await setStatus(id, { status: 'CANCELLED' })).body.error.fields[0].field).toBe('cancellationReason');
    const cancelled = await setStatus(id, { status: 'CANCELLED', cancellationReason: 'Patient left' }, admin);
    expect(cancelled.body.data).toMatchObject({ status: 'CANCELLED', cancellationReason: 'Patient left' });
    expect((await setStatus(id, { status: 'SPECIMEN_RECEIVED' })).body.error.details).toMatchObject({ from: 'CANCELLED' });
    expect((await setStatus(id, { status: 'SPECIMEN_RECEIVED', specimenCollectedAt: '2999-01-01T00:00:00Z' })).body.error.fields[0].field).toBe('specimenCollectedAt');
  });

  it('admin may only cancel; doctors cannot change status', async () => {
    const t = await addTest();
    const id = await receive(t.testId);
    const res = await setStatus(id, { status: 'SPECIMEN_RECEIVED' }, admin);
    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe('Admin may only cancel a lab request');
    expect((await setStatus(id, { status: 'CANCELLED', cancellationReason: 'x' }, doctor)).status).toBe(403);
  });

  it('concurrent receipts: exactly one succeeds', async () => {
    const t = await addTest();
    const id = await receive(t.testId);
    const results = await Promise.all(Array.from({ length: 5 }, () => setStatus(id, { status: 'SPECIMEN_RECEIVED' })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 422)).toHaveLength(4);
  });

  it('the database itself refuses illegal transitions, edits after cancellation and deletes', async () => {
    const t = await addTest();
    const id = await receive(t.testId);
    await expect(pool.query(`UPDATE lab_request SET status = 'AVAILABLE' WHERE lab_request_id = $1`, [id])).rejects.toThrow(/not allowed/);
    await expect(pool.query('DELETE FROM lab_request WHERE lab_request_id = $1', [id])).rejects.toThrow(/never deleted/);
    await setStatus(id, { status: 'CANCELLED', cancellationReason: 'x' });
    await expect(pool.query(`UPDATE lab_request SET urgency = 'STAT' WHERE lab_request_id = $1`, [id])).rejects.toThrow(/can no longer change/);
    expect((await raw(id)).status).toBe('CANCELLED');
  });

  it('unauthenticated calls are refused; French on request', async () => {
    const res = await request(app).get('/api/v1/lab-requests').set('Accept-Language', 'fr');
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Authentification requise');
  });
});
