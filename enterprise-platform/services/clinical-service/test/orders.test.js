import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLabCatalogueClient } from '../src/clients/lab-catalogue-client.js';
import { toEnvelope } from '../src/events/dispatcher.js';
import { openPayload } from '../src/events/outbox.js';
import { AppError } from '../src/http/errors.js';
import { TEST_INTERNAL_TOKEN, TEST_PHI_KEY, as, audits, createTestApp, outbox, tokenFor } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

const DOCTOR_ID = randomUUID();
const KEY = Buffer.from(TEST_PHI_KEY, 'hex');
const TEST_ID = randomUUID();
const INACTIVE_TEST = randomUUID();
const DOWN_TEST = randomUUID();
let pool;
let app;
let doctor;
let nurse;
let admin;

/** laboratory-svc catalogue stand-in (FR-CLN-06). */
const fakeLabCatalogue = () => ({
  enabled: true,
  async findTest(testId) {
    if (testId === TEST_ID) return { testId, testName: 'Full blood count', isActive: true };
    if (testId === INACTIVE_TEST) return { testId, testName: 'Old test', isActive: false };
    if (testId === DOWN_TEST) throw new AppError(503, 'ERR_SERVICE_UNAVAILABLE', 'LAB_SERVICE_UNAVAILABLE');
    return null;
  },
});

beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  app = createTestApp(pool, { labCatalogue: fakeLabCatalogue() });
  doctor = as(app, await tokenFor('DOCTOR', { userId: DOCTOR_ID }));
  nurse = as(app, await tokenFor('NURSE'));
  admin = as(app, await tokenFor('ADMIN'));
});

const newEncounter = async () => (await doctor.post('/api/v1/encounters', { patientId: randomUUID(), encounterType: 'OPD' })).body.data;
const finalise = async (id) => {
  await doctor.put(`/api/v1/encounters/${id}/soap`, { soapAssessment: 'Community-acquired pneumonia (J18.9)' });
  await doctor.post(`/api/v1/encounters/${id}/diagnoses`, { icd10Code: 'J18.9' });
  expect((await doctor.post(`/api/v1/encounters/${id}/finalise`, {})).status).toBe(200);
};
const item = (over = {}) => ({ drugId: randomUUID(), drugName: 'Amoxicillin', dosage: '500mg', frequency: '3x daily', duration: '7 days', route: 'oral', ...over });
const events = async (type) => (await outbox(pool, type)).map((r) => ({ ...r, data: openPayload(r.payload, KEY) }));
const sendEvent = (body, token = TEST_INTERNAL_TOKEN) => request(app).post('/api/v1/internal/events')
  .set('X-Internal-Token', token).set('X-Service-Name', 'laboratory-svc').send(body);
const resultEvent = (labRequestId, over = {}) => ({
  eventId: randomUUID(), eventType: 'lab.result.validated.v1', timestamp: new Date().toISOString(), source: 'laboratory-svc',
  data: { labRequestId, validatedAt: '2027-01-05T10:00:00.000Z', validatedBy: randomUUID(), ...over },
});

describe('prescriptions (INT-CLN-03, FR-CLN-05)', () => {
  it('creates a PENDING prescription, queues a sealed prescription.created.v1 and audits without item text', async () => {
    const e = await newEncounter();
    const items = [item(), item({ drugName: 'Paracetamol', notes: 'after meals' })];
    const res = await doctor.post(`/api/v1/encounters/${e.encounterId}/prescriptions`, { items }).set('X-Request-Id', 'corr-rx');
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ encounterId: e.encounterId, patientId: e.patientId, prescribedBy: DOCTOR_ID, status: 'PENDING', items: [expect.objectContaining({ drugName: 'Amoxicillin', notes: null }), expect.objectContaining({ notes: 'after meals' })] });

    const [evt] = await events('prescription.created.v1');
    expect(typeof evt.payload.sealed).toBe('string');
    expect(JSON.stringify(evt.payload)).not.toContain('after meals');
    expect(evt.data).toMatchObject({ prescriptionId: res.body.data.prescriptionId, encounterId: e.encounterId, patientId: e.patientId, prescribedBy: DOCTOR_ID, items: [expect.objectContaining({ drugId: items[0].drugId }), expect.objectContaining({ notes: 'after meals' })] });
    expect(evt.data.patientName).toBeUndefined(); // OD-PHA-007: pharmacy accepts events without a name

    const audit = (await audits(pool)).find((a) => a.action === 'PRESCRIPTION_CREATED');
    expect(audit.details).toEqual({ encounterId: e.encounterId, patientId: e.patientId, itemCount: 2 });

    const view = await doctor.get(`/api/v1/encounters/${e.encounterId}`);
    expect(view.body.data.prescriptions).toHaveLength(1);
  });

  it('validates items (1–50, drugId once, required fields) and is DOCTOR only', async () => {
    const e = await newEncounter();
    const url = `/api/v1/encounters/${e.encounterId}/prescriptions`;
    expect((await doctor.post(url, { items: [] })).body.error.fields).toEqual([{ field: 'items', message: expect.any(String) }]);
    expect((await doctor.post(url, { items: Array.from({ length: 51 }, () => item()) })).status).toBe(422);
    const dup = randomUUID();
    const res = await doctor.post(url, { items: [item({ drugId: dup }), item({ drugId: dup })] });
    expect(res.body.error.fields.map((f) => f.field)).toEqual(['items[1].drugId']);
    const missing = await doctor.post(url, { items: [{ drugName: 'X', extra: 1 }] });
    expect(missing.body.error.fields.map((f) => f.field)).toEqual(expect.arrayContaining(['items[0].extra', 'items[0].drugId', 'items[0].dosage']));
    expect((await nurse.post(url, { items: [item()] })).status).toBe(403);
    expect((await doctor.post(`/api/v1/encounters/${randomUUID()}/prescriptions`, { items: [item()] })).status).toBe(404);
    expect(await outbox(pool, 'prescription.created.v1')).toHaveLength(0);
  });

  it('the database refuses edits and deletes of a prescription', async () => {
    const e = await newEncounter();
    const { prescriptionId } = (await doctor.post(`/api/v1/encounters/${e.encounterId}/prescriptions`, { items: [item()] })).body.data;
    await expect(pool.query(`UPDATE prescription SET items = '[]' WHERE prescription_id = $1`, [prescriptionId])).rejects.toThrow();
    await expect(pool.query('DELETE FROM prescription WHERE prescription_id = $1', [prescriptionId])).rejects.toThrow(/cannot be deleted/);
  });
});

describe('lab requests (INT-CLN-04, FR-CLN-06)', () => {
  it('confirms the test in the catalogue, stores its name, encrypts notes and queues lab.request.created.v1', async () => {
    const e = await newEncounter();
    const res = await doctor.post(`/api/v1/encounters/${e.encounterId}/lab-requests`, { testId: TEST_ID, testName: 'typo', urgency: 'STAT', clinicalNotes: 'suspect anaemia' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ testId: TEST_ID, testName: 'Full blood count', urgency: 'STAT', clinicalNotes: 'suspect anaemia', status: 'PENDING', resultAvailableAt: null });

    const raw = (await pool.query('SELECT clinical_notes FROM lab_request')).rows[0];
    expect(raw.clinical_notes).not.toContain('anaemia');
    const [evt] = await events('lab.request.created.v1');
    expect(JSON.stringify(evt.payload)).not.toContain('anaemia');
    expect(evt.data).toMatchObject({ labRequestId: res.body.data.labRequestId, encounterId: e.encounterId, patientId: e.patientId, requestedBy: DOCTOR_ID, testId: TEST_ID, urgency: 'STAT', clinicalNotes: 'suspect anaemia' });
    const audit = (await audits(pool)).find((a) => a.action === 'LAB_REQUEST_CREATED');
    expect(JSON.stringify(audit)).not.toContain('anaemia');
    expect(audit.details).toMatchObject({ testVerified: true, urgency: 'STAT' });
  });

  it('refuses unknown (422) and withdrawn (422) tests, and creates nothing when the lab cannot be reached (503)', async () => {
    const e = await newEncounter();
    const url = `/api/v1/encounters/${e.encounterId}/lab-requests`;
    const unknown = await doctor.post(url, { testId: randomUUID() });
    expect(unknown.status).toBe(422);
    expect(unknown.body.error.details.reason).toBe('UNKNOWN_LAB_TEST');
    expect((await doctor.post(url, { testId: INACTIVE_TEST })).body.error.details.reason).toBe('LAB_TEST_INACTIVE');
    expect((await doctor.post(url, { testId: DOWN_TEST })).status).toBe(503);
    expect((await doctor.post(url, { testId: TEST_ID, urgency: 'SOON' })).body.error.fields).toEqual([{ field: 'urgency', message: expect.any(String) }]);
    expect((await nurse.post(url, { testId: TEST_ID })).status).toBe(403);
    expect((await pool.query('SELECT count(*)::int AS n FROM lab_request')).rows[0].n).toBe(0);
  });

  it('without LABORATORY_SVC_URL the testName from the request is required and used', async () => {
    app = createTestApp(pool, { labCatalogue: createLabCatalogueClient({ laboratorySvcUrl: '' }) });
    const d = as(app, await tokenFor('DOCTOR'));
    const e = (await d.post('/api/v1/encounters', { patientId: randomUUID(), encounterType: 'OPD' })).body.data;
    const url = `/api/v1/encounters/${e.encounterId}/lab-requests`;
    expect((await d.post(url, { testId: randomUUID() })).body.error.fields).toEqual([{ field: 'testName', message: expect.any(String) }]);
    const ok = await d.post(url, { testId: randomUUID(), testName: 'Malaria RDT' });
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ testName: 'Malaria RDT', urgency: 'ROUTINE', clinicalNotes: null });
  });
});

describe('referrals (FR-CLN-07)', () => {
  it('encrypts reason and notes at rest, never audits them, and shows them in the encounter view', async () => {
    const e = await newEncounter();
    const res = await doctor.post(`/api/v1/encounters/${e.encounterId}/referrals`, { referredTo: 'Cardiology, Hôpital Central', reason: 'murmur on auscultation', urgency: 'URGENT' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ referredTo: 'Cardiology, Hôpital Central', reason: 'murmur on auscultation', urgency: 'URGENT', notes: null, createdBy: DOCTOR_ID });
    expect((await pool.query('SELECT reason FROM referral')).rows[0].reason).not.toContain('murmur');
    expect(JSON.stringify(await audits(pool))).not.toContain('murmur');
    expect((await doctor.get(`/api/v1/encounters/${e.encounterId}`)).body.data.referrals[0].reason).toBe('murmur on auscultation');
  });

  it('requires referredTo and reason, checks urgency, DOCTOR only', async () => {
    const e = await newEncounter();
    const url = `/api/v1/encounters/${e.encounterId}/referrals`;
    const res = await doctor.post(url, { urgency: 'STAT' });
    expect(res.body.error.fields.map((f) => f.field)).toEqual(['referredTo', 'reason', 'urgency']);
    expect((await admin.post(url, { referredTo: 'x', reason: 'y' })).status).toBe(403);
  });
});

describe('orders on a finalized encounter (SRS-BRL-03)', () => {
  it('prescriptions, lab requests and referrals are refused with 409 ENCOUNTER_FINALIZED', async () => {
    const e = await newEncounter();
    await finalise(e.encounterId);
    const base = `/api/v1/encounters/${e.encounterId}`;
    for (const res of [
      await doctor.post(`${base}/prescriptions`, { items: [item()] }),
      await doctor.post(`${base}/lab-requests`, { testId: TEST_ID }),
      await doctor.post(`${base}/referrals`, { referredTo: 'x', reason: 'y' }),
    ]) {
      expect(res.status).toBe(409);
      expect(res.body.error.details.reason).toBe('ENCOUNTER_FINALIZED');
    }
  });
});

describe('lab.result.validated.v1 consumer (FR-CLN-08)', () => {
  it('marks the lab request AVAILABLE once, also after the encounter was finalized; repeats change nothing', async () => {
    const e = await newEncounter();
    const lr = (await doctor.post(`/api/v1/encounters/${e.encounterId}/lab-requests`, { testId: TEST_ID })).body.data;
    await finalise(e.encounterId);
    const evt = resultEvent(lr.labRequestId);
    const res = await sendEvent(evt);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ applied: true, duplicate: false });
    expect((await sendEvent(evt)).body.data).toEqual({ applied: false, duplicate: true });
    const again = await sendEvent(resultEvent(lr.labRequestId, { validatedAt: '2027-02-01T00:00:00Z' }));
    expect(again.body.data).toMatchObject({ applied: false, ignored: 'UNKNOWN_OR_ALREADY_AVAILABLE' });
    const view = await doctor.get(`/api/v1/encounters/${e.encounterId}`);
    expect(view.body.data.labRequests[0]).toMatchObject({ status: 'AVAILABLE', resultAvailableAt: '2027-01-05T10:00:00.000Z', validatedBy: evt.data.validatedBy });
  });

  it('acknowledges an unknown lab request, validates the envelope, accepts payload, and needs the internal token', async () => {
    expect((await sendEvent(resultEvent(randomUUID()))).body.data).toMatchObject({ applied: false, ignored: 'UNKNOWN_OR_ALREADY_AVAILABLE' });
    const { data, ...rest } = resultEvent(randomUUID());
    expect((await sendEvent({ ...rest, payload: data })).status).toBe(200);
    const bad = await sendEvent({ eventId: 'e1', eventType: 'lab.result.updated.v1', data: { labRequestId: 'x' } });
    expect(bad.status).toBe(422);
    expect(bad.body.error.fields.map((f) => f.field)).toEqual(['eventType', 'data.labRequestId']);
    expect((await sendEvent(resultEvent(randomUUID()), 'wrong')).status).toBe(401);
    expect((await request(app).post('/api/v1/internal/events').set('Authorization', `Bearer ${await tokenFor('ADMIN')}`).send({})).status).toBe(401);
  });
});

describe('sealed outbox payloads', () => {
  it('the dispatcher opens a sealed payload when building the envelope; plain payloads pass through', async () => {
    const e = await newEncounter();
    await doctor.post(`/api/v1/encounters/${e.encounterId}/lab-requests`, { testId: TEST_ID, clinicalNotes: 'note' });
    const [row] = await outbox(pool, 'lab.request.created.v1');
    expect(toEnvelope(row, KEY)).toMatchObject({ eventId: row.outbox_id, eventType: 'lab.request.created.v1', source: 'clinical-svc', data: { clinicalNotes: 'note' } });
    const [audit] = await outbox(pool, 'audit.recorded.v1');
    expect(toEnvelope(audit, KEY).data).toEqual(audit.payload);
  });
});

describe('lab catalogue client (FR-CLN-06)', () => {
  const res = (status, body) => ({ ok: status < 300, status, json: async () => body });
  it('maps 200 / 404 / errors, forwards the token, and is off without a URL', async () => {
    const fetchImpl = vi.fn(async () => res(200, { data: { testId: TEST_ID, testName: 'FBC', isActive: true } }));
    const c = createLabCatalogueClient({ laboratorySvcUrl: 'http://lab:3004', fetchImpl });
    expect(await c.findTest(TEST_ID, { token: 'tok', correlationId: 'c1' })).toEqual({ testId: TEST_ID, testName: 'FBC', isActive: true });
    expect(String(fetchImpl.mock.calls[0][0])).toBe(`http://lab:3004/api/v1/test-catalogue/${TEST_ID}`);
    expect(fetchImpl.mock.calls[0][1].headers).toMatchObject({ authorization: 'Bearer tok', 'x-correlation-id': 'c1' });
    expect(await createLabCatalogueClient({ laboratorySvcUrl: 'http://lab:3004', fetchImpl: async () => res(404) }).findTest(TEST_ID)).toBeNull();
    for (const f of [async () => res(500), async () => res(403), async () => { throw new Error('ECONNREFUSED'); }, async () => res(200, { data: {} })]) {
      await expect(createLabCatalogueClient({ laboratorySvcUrl: 'http://lab:3004', fetchImpl: f }).findTest(TEST_ID)).rejects.toMatchObject({ httpStatus: 503 });
    }
    expect(await createLabCatalogueClient({ laboratorySvcUrl: '' }).findTest(TEST_ID)).toBeUndefined();
  });
});
