import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createTokenVerifier } from '../src/auth/authenticate.js';
import { classifyResult } from '../src/services/reference-range.js';
import { as, haemoglobin, labEvent, outbox, sendEvent, testConfig, tokenFor } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

const LAB_ID = randomUUID();
const REVIEWER_ID = randomUUID();
let pool;
let app;
let admin;
let lab;
let reviewer;
let doctor;

beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  const config = testConfig({ CLINIC_NAME: 'Santé Plus <Polyclinic>', CLINIC_ADDRESS: 'Douala' });
  const identity = { displayName: async (id) => (id === REVIEWER_ID ? 'Dr Ngo Biyong' : null) };
  app = createApp({ config, pool, verifyToken: createTokenVerifier(config.auth), identity });
  admin = as(app, await tokenFor('ADMIN'));
  lab = as(app, await tokenFor('LABORATORY', { userId: LAB_ID }));
  reviewer = as(app, await tokenFor('LABORATORY', { userId: REVIEWER_ID }));
  doctor = as(app, await tokenFor('DOCTOR'));
});

const addTest = async (over) => (await admin.post('/api/v1/test-catalogue', haemoglobin(over))).body.data;
async function readyRequest(over = {}) {
  const t = await addTest(over.test);
  const evt = labEvent(t.testId);
  await sendEvent(app, evt);
  const id = evt.data.labRequestId;
  await lab.put(`/api/v1/lab-requests/${id}/status`, { status: 'SPECIMEN_RECEIVED' });
  return { id, evt };
}
const enter = (id, body, who = lab) => who.put(`/api/v1/lab-requests/${id}/result`, body);
const validate = (id, body = {}, who = reviewer) => who.put(`/api/v1/lab-requests/${id}/validate`, body);
const raw = async (id) => (await pool.query('SELECT * FROM lab_request WHERE lab_request_id = $1', [id])).rows[0];
const audits = async () => (await outbox(pool, 'audit.recorded.v1')).map((r) => r.payload);

describe('reference range classification (FR-LAB-03)', () => {
  it.each([
    ['13.5 g/dL', 'NORMAL'], ['11.5', 'NORMAL'], ['16.5', 'NORMAL'], ['9,8 g/dL', 'CRITICAL_LOW'], ['18.2 g/dL', 'CRITICAL_HIGH'],
    ['<5', 'CRITICAL_LOW'], ['Positive', 'NOT_APPLICABLE'], [null, 'NOT_APPLICABLE'],
  ])('%s → %s', (value, flag) => {
    expect(classifyResult(value, { low: 11.5, high: 16.5 })).toBe(flag);
  });
  it('no range → NOT_APPLICABLE', () => expect(classifyResult('3', { low: null, high: null })).toBe('NOT_APPLICABLE'));
});

describe('result entry (INT-LAB-03, FR-LAB-03)', () => {
  it('first entry starts processing automatically, encrypts the result and awaits validation', async () => {
    const { id } = await readyRequest();
    const res = await enter(id, { resultValue: '13.5 g/dL', clinicalNotes: 'Sample slightly haemolysed' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ saved: true, status: 'RESULT_PENDING_VALIDATION', resultValue: '13.5 g/dL', resultFlag: 'NORMAL', resultNotes: 'Sample slightly haemolysed', resultEnteredBy: LAB_ID, labTechnicianId: LAB_ID });
    expect(res.body.data.clinicalNotes).toBe('Fatigue, check for anaemia'); // doctor's order note untouched
    const row = await raw(id);
    expect(row.result_value).toMatch(/^v1\./);
    expect(row.result_value).not.toContain('13.5');
    const actions = (await audits()).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['LAB_RESULT_ENTERED', 'LAB_REQUEST_STATUS_CHANGED']));
    expect(JSON.stringify(await audits())).not.toContain('13.5'); // no PHI in audit details
  });

  it('out of range without confirmation: warning, nothing saved; with confirmation: saved and audited as override', async () => {
    const { id } = await readyRequest();
    const warn = await enter(id, { resultValue: '18.2 g/dL' });
    expect(warn.status).toBe(200);
    expect(warn.body.data).toEqual({
      saved: false, warning: 'RESULT_OUT_OF_RANGE', resultFlag: 'CRITICAL_HIGH', refRangeLow: 11.5, refRangeHigh: 16.5, refRangeUnit: 'g/dL',
      message: 'Result is outside the reference range (11.5–16.5 g/dL). This may indicate a critical value. Confirm to proceed.',
    });
    expect(JSON.stringify(warn.body)).not.toContain('18.2');
    expect((await raw(id)).status).toBe('SPECIMEN_RECEIVED');
    const ok = await enter(id, { resultValue: '18.2 g/dL', outOfRangeAcknowledged: true });
    expect(ok.body.data).toMatchObject({ saved: true, resultFlag: 'CRITICAL_HIGH', outOfRangeAcknowledged: true });
    const override = (await audits()).find((a) => a.action === 'LAB_RESULT_OUT_OF_RANGE_OVERRIDE');
    expect(override).toMatchObject({ userId: LAB_ID, details: { resultFlag: 'CRITICAL_HIGH', referenceRangeLow: 11.5, referenceRangeHigh: 16.5 } });
  });

  it('a result can be corrected before validation; a file-only result is accepted', async () => {
    const { id } = await readyRequest();
    await enter(id, { resultValue: '13.5 g/dL' });
    const fixed = await enter(id, { resultValue: '14.1 g/dL' });
    expect(fixed.body.data).toMatchObject({ status: 'RESULT_PENDING_VALIDATION', resultValue: '14.1 g/dL' });
    expect((await audits()).map((a) => a.action)).toContain('LAB_RESULT_CORRECTED');
    const other = await readyRequest({ test: { testCode: 'XR', testName: 'Culture', referenceRangeLow: null, referenceRangeHigh: null, referenceRangeUnit: null } });
    expect((await enter(other.id, { resultFileUrl: 'https://storage.internal/reports/x.pdf' })).body.data).toMatchObject({ resultFlag: 'NOT_APPLICABLE', resultFileUrl: 'https://storage.internal/reports/x.pdf' });
  });

  it('refuses entry before the specimen is received and after release; validates input without echoing it', async () => {
    const t = await addTest();
    const evt = labEvent(t.testId);
    await sendEvent(app, evt);
    const early = await enter(evt.data.labRequestId, { resultValue: '13' });
    expect(early.status).toBe(422);
    expect(early.body.error.details).toEqual({ rule: 'SM-LAB-01', status: 'REQUESTED' });
    const { id } = await readyRequest({ test: { testCode: 'HB2' } });
    const bad = await enter(id, { resultValue: 'x'.repeat(2001), resultFileUrl: 'ftp://secret-value', outOfRangeAcknowledged: 'yes', extra: 1 });
    expect(bad.body.error.fields.map((f) => f.field)).toEqual(['extra', 'resultValue', 'resultFileUrl', 'outOfRangeAcknowledged']);
    expect(JSON.stringify(bad.body)).not.toContain('secret-value');
    expect((await enter(id, {})).body.error.fields).toEqual([{ field: 'resultValue', message: 'Provide resultValue or resultFileUrl' }]);
  });

  it('only LABORATORY enters results', async () => {
    const { id } = await readyRequest();
    expect((await enter(id, { resultValue: '13' }, admin)).status).toBe(403);
    expect((await enter(id, { resultValue: '13' }, doctor)).status).toBe(403);
  });
});

describe('validation and release (INT-LAB-04, FR-LAB-04, SRS-BRL-04)', () => {
  it('validates, releases (AVAILABLE) and queues a PHI-free lab.result.validated.v1', async () => {
    const { id, evt } = await readyRequest();
    await enter(id, { resultValue: '13.5 g/dL' });
    expect((await doctor.get(`/api/v1/lab-requests/${id}`)).status).toBe(404); // not yet visible
    const res = await validate(id, { validationNotes: 'Reviewed, consistent with history' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'AVAILABLE', validatedBy: REVIEWER_ID, validationNotes: 'Reviewed, consistent with history', releasedAt: expect.any(String) });
    const [event] = await outbox(pool, 'lab.result.validated.v1');
    expect(event.payload).toEqual({
      labRequestId: id, encounterId: evt.data.encounterId, patientId: evt.data.patientId, testId: evt.data.testId, testName: 'Haemoglobin',
      requestedBy: evt.data.requestedBy, validatedAt: res.body.data.validatedAt, validatedBy: REVIEWER_ID,
    });
    expect(JSON.stringify(event.payload)).not.toMatch(/13\.5|anaemia|Reviewed/);
    // now the doctor sees it, in the worklist and in full
    expect((await doctor.get('/api/v1/lab-requests')).body.data.items.map((i) => i.labRequestId)).toEqual([id]);
    expect((await doctor.get(`/api/v1/lab-requests/${id}`)).body.data).toMatchObject({ resultValue: '13.5 g/dL', status: 'AVAILABLE' });
    expect((await audits()).map((a) => a.action)).toContain('LAB_RESULT_VALIDATED');
  });

  it('cannot validate twice, before a result, or as a non-LABORATORY user; released results are frozen', async () => {
    const { id } = await readyRequest();
    const early = await validate(id);
    expect(early.status).toBe(422);
    expect(early.body.error.details).toEqual({ rule: 'SRS-BRL-04', status: 'SPECIMEN_RECEIVED' });
    await enter(id, { resultValue: '13.5' });
    expect((await validate(id, {}, admin)).status).toBe(403);
    expect((await validate(id, {}, doctor)).status).toBe(403);
    await validate(id);
    expect((await validate(id)).body.error.details.status).toBe('AVAILABLE');
    expect((await enter(id, { resultValue: '1' })).status).toBe(422);
    expect((await lab.put(`/api/v1/lab-requests/${id}/status`, { status: 'CANCELLED', cancellationReason: 'x' })).status).toBe(422);
    await expect(pool.query(`UPDATE lab_request SET validated_by = $2 WHERE lab_request_id = $1`, [id, randomUUID()])).rejects.toThrow(/can no longer change/);
  });

  it('concurrent validations: exactly one succeeds and one event is queued', async () => {
    const { id } = await readyRequest();
    await enter(id, { resultValue: '13.5' });
    const results = await Promise.all(Array.from({ length: 4 }, () => validate(id)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await outbox(pool, 'lab.result.validated.v1')).toHaveLength(1);
  });
});

describe('reviewed-revision precondition (expectedResultRevision)', () => {
  it('every result write increments resultRevision; requests start at 0', async () => {
    const { id } = await readyRequest();
    expect((await lab.get(`/api/v1/lab-requests/${id}`)).body.data.resultRevision).toBe(0);
    expect((await enter(id, { resultValue: '13.5 g/dL' })).body.data.resultRevision).toBe(1);
    expect((await enter(id, { resultValue: '13.6 g/dL', expectedResultRevision: 1 })).body.data.resultRevision).toBe(2);
  });

  it('validation releases only the revision the validator reviewed', async () => {
    const { id } = await readyRequest();
    await enter(id, { resultValue: '13.5 g/dL' });
    // Another technician corrects the result after the validator opened revision 1.
    expect((await enter(id, { resultValue: '14.1 g/dL', expectedResultRevision: 1 })).status).toBe(200);

    const stale = await validate(id, { expectedResultRevision: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toMatchObject({ code: 'ERR_CONFLICT', details: { reason: 'RESULT_CHANGED' } });
    expect(JSON.stringify(stale.body)).not.toContain('14.1');
    expect((await raw(id)).status).toBe('RESULT_PENDING_VALIDATION');
    expect(await outbox(pool, 'lab.result.validated.v1')).toHaveLength(0);

    const fresh = await validate(id, { expectedResultRevision: 2 });
    expect(fresh.status).toBe(200);
    expect(fresh.body.data).toMatchObject({ status: 'AVAILABLE', resultValue: '14.1 g/dL' });
  });

  it('a stale correction is refused even when both corrections carry the same timestamp', async () => {
    const { id } = await readyRequest();
    await enter(id, { resultValue: '13.5 g/dL', resultFileUrl: 'https://files.example/r1.pdf' });
    expect((await enter(id, { resultValue: '13.5 g/dL', resultFileUrl: 'https://files.example/r2.pdf', expectedResultRevision: 1 }, reviewer)).status).toBe(200);
    // Simulate two writes stamped in the same millisecond: the timestamp no longer tells them apart, the revision does.
    await pool.query('UPDATE lab_request SET result_entered_at = $2 WHERE lab_request_id = $1', [id, new Date('2026-12-13T09:40:00.123Z')]);
    const stale = await enter(id, { resultValue: '13.5 g/dL', resultFileUrl: 'https://files.example/r1.pdf', resultNotes: 'Notes only', expectedResultRevision: 1 });
    expect(stale.status).toBe(409);
    expect((await lab.get(`/api/v1/lab-requests/${id}`)).body.data.resultFileUrl).toBe('https://files.example/r2.pdf');
  });

  it('the database advances the revision for any writer, so an older service cannot leave a stale token valid', async () => {
    const { id } = await readyRequest();
    // An older laboratory-service (no revision logic) enters the first result straight into the row,
    // following SM-LAB-01 (the table's own transition guard).
    await pool.query("UPDATE lab_request SET status = 'IN_PROGRESS' WHERE lab_request_id = $1", [id]);
    expect((await raw(id)).result_revision).toBe(0);
    await pool.query(
      "UPDATE lab_request SET result_value = 'old-writer-1', result_entered_at = NOW(), status = 'RESULT_PENDING_VALIDATION' WHERE lab_request_id = $1",
      [id],
    );
    expect((await raw(id)).result_revision).toBe(1);
    // A first-entry form opened before that write still expects 0: refused.
    expect((await enter(id, { resultValue: '12.0 g/dL', expectedResultRevision: 0 })).status).toBe(409);

    // The older writer corrects it again; the validator's screen still shows revision 1.
    await pool.query("UPDATE lab_request SET result_notes = 'old-writer-2' WHERE lab_request_id = $1", [id]);
    expect((await raw(id)).result_revision).toBe(2);
    expect((await validate(id, { expectedResultRevision: 1 })).status).toBe(409);
    expect((await raw(id)).status).toBe('RESULT_PENDING_VALIDATION');
    expect(await outbox(pool, 'lab.result.validated.v1')).toHaveLength(0);

    // A writer cannot set or rewind the revision itself, and non-result updates leave it alone.
    await pool.query('UPDATE lab_request SET result_revision = 0, specimen_type = $2 WHERE lab_request_id = $1', [id, 'Serum']);
    expect((await raw(id)).result_revision).toBe(2);
  });

  it('a first entry expecting no result (revision 0) is refused once someone else entered one', async () => {
    const { id } = await readyRequest();
    expect((await enter(id, { resultValue: '13.5 g/dL', expectedResultRevision: 0 })).status).toBe(200);
    expect((await enter(id, { resultValue: '12.0 g/dL', expectedResultRevision: 0 }, reviewer)).status).toBe(409);
  });

  it('is optional, and a malformed value is a validation error', async () => {
    const { id } = await readyRequest();
    expect((await enter(id, { resultValue: '13.5 g/dL' })).status).toBe(200);
    for (const bad of [-1, 1.5, '1', '2026-12-13T09:40:00.000Z']) {
      const res = await validate(id, { expectedResultRevision: bad });
      expect(res.status).toBe(422);
      expect(res.body.error.fields.map((f) => f.field)).toContain('expectedResultRevision');
    }
    expect((await validate(id, {})).status).toBe(200);
  });
});

describe('printable report (FR-LAB-05)', () => {
  it('HTML report of a released result, escaped, not cached, audited', async () => {
    const { id, evt } = await readyRequest();
    await enter(id, { resultValue: '18.2 <b>g/dL</b>', outOfRangeAcknowledged: true, resultNotes: 'Repeat advised' });
    await validate(id, { validationNotes: 'Critical value phoned to ward' });
    const res = await lab.get(`/api/v1/lab-requests/${id}/report`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).toContain('Santé Plus &lt;Polyclinic&gt;');
    expect(res.text).toContain('18.2 &lt;b&gt;g/dL&lt;/b&gt;');
    expect(res.text).not.toContain('<b>g/dL</b>');
    expect(res.text).toContain('CRITICAL HIGH');
    expect(res.text).toContain('11.5 – 16.5 g/dL');
    expect(res.text).toContain('Dr Ngo Biyong');
    expect(res.text).toContain(evt.data.patientId);
    expect(res.text).toContain('Critical value phoned to ward');
    expect((await audits()).map((a) => a.action)).toContain('LAB_REPORT_GENERATED');
  });

  it('only for released results, only for LABORATORY', async () => {
    const { id } = await readyRequest();
    expect((await lab.get(`/api/v1/lab-requests/${id}/report`)).body.error.details).toEqual({ rule: 'SRS-BRL-04', status: 'SPECIMEN_RECEIVED' });
    expect((await doctor.get(`/api/v1/lab-requests/${id}/report`)).status).toBe(403);
    expect((await lab.get(`/api/v1/lab-requests/${randomUUID()}/report`)).status).toBe(404);
  });
});
