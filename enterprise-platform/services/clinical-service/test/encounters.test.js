import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createPatientClient } from '../src/clients/patient-client.js';
import { AppError } from '../src/http/errors.js';
import { icd10CodesIn, searchIcd10 } from '../src/services/icd10-service.js';
import { as, audits, createTestApp, fakePatients, tokenFor } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

const DOCTOR_ID = randomUUID();
let pool;
let app;
let patients;
let doctor;
let otherDoctor;
let nurse;
let admin;
let lab;

beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  patients = fakePatients();
  app = createTestApp(pool, { patients });
  doctor = as(app, await tokenFor('DOCTOR', { userId: DOCTOR_ID }));
  otherDoctor = as(app, await tokenFor('DOCTOR'));
  nurse = as(app, await tokenFor('NURSE'));
  admin = as(app, await tokenFor('ADMIN'));
  lab = as(app, await tokenFor('LABORATORY'));
});

const newEncounter = async (over = {}, who = doctor) => (await who.post('/api/v1/encounters', { patientId: randomUUID(), encounterType: 'OPD', ...over })).body.data;
const raw = async (id) => (await pool.query('SELECT * FROM encounter WHERE encounter_id = $1', [id])).rows[0];
const actions = async () => (await audits(pool)).map((a) => a.action);

describe('create encounter (INT-CLN-01, FR-CLN-01, SRS-BRL-02)', () => {
  it('creates an OPEN encounter for the calling doctor after checking the patient, forwarding token and correlation id', async () => {
    const patientId = randomUUID();
    const res = await doctor.post('/api/v1/encounters', { patientId, encounterType: 'ANC' }).set('X-Request-Id', 'corr-1');
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ patientId, doctorId: DOCTOR_ID, encounterType: 'ANC', status: 'OPEN', appointmentId: null, startedAt: expect.any(String) });
    expect(patients.calls[0]).toMatchObject({ patientId, token: expect.any(String) });
    expect(await actions()).toContain('ENCOUNTER_CREATED');
  });

  it('refuses inactive or unknown patients (422) and fails fast when the Patient Service is down (503)', async () => {
    const inactive = randomUUID();
    const unknown = randomUUID();
    const down = randomUUID();
    patients = fakePatients({ [inactive]: 'INACTIVE', [unknown]: 'NOT_FOUND', [down]: new AppError(503, 'ERR_SERVICE_UNAVAILABLE', 'PATIENT_SERVICE_UNAVAILABLE') });
    app = createTestApp(pool, { patients });
    const d = as(app, await tokenFor('DOCTOR'));
    for (const id of [inactive, unknown]) {
      const res = await d.post('/api/v1/encounters', { patientId: id, encounterType: 'OPD' });
      expect(res.status).toBe(422);
      expect(res.body.error).toMatchObject({ code: 'ERR_BUSINESS_RULE', details: { reason: 'PATIENT_NOT_ACTIVE', rule: 'SRS-BRL-02' } });
    }
    expect((await d.post('/api/v1/encounters', { patientId: down, encounterType: 'OPD' })).status).toBe(503);
    expect((await pool.query('SELECT count(*)::int AS n FROM encounter')).rows[0].n).toBe(0);
  });

  it('validates input, ignores no fields silently, and allows one encounter per appointment', async () => {
    const bad = await doctor.post('/api/v1/encounters', { patientId: 'x', encounterType: 'WALK_IN', doctorId: randomUUID() });
    expect(bad.status).toBe(422);
    expect(bad.body.error.fields.map((f) => f.field).sort()).toEqual(['doctorId', 'encounterType', 'patientId']);
    const appointmentId = randomUUID();
    expect((await doctor.post('/api/v1/encounters', { patientId: randomUUID(), encounterType: 'OPD', appointmentId })).status).toBe(201);
    const again = await doctor.post('/api/v1/encounters', { patientId: randomUUID(), encounterType: 'OPD', appointmentId });
    expect(again.status).toBe(409);
  });

  it('only DOCTOR creates; LABORATORY cannot even read', async () => {
    expect((await nurse.post('/api/v1/encounters', { patientId: randomUUID(), encounterType: 'OPD' })).status).toBe(403);
    expect((await admin.post('/api/v1/encounters', { patientId: randomUUID(), encounterType: 'OPD' })).status).toBe(403);
    expect((await lab.get('/api/v1/encounters')).status).toBe(403);
  });
});

describe('SOAP notes (INT-CLN-02, FR-CLN-02)', () => {
  it('saves sections partially, encrypts them at rest and never audits the text', async () => {
    const e = await newEncounter();
    const res = await doctor.put(`/api/v1/encounters/${e.encounterId}/soap`, { soapSubjective: 'Cough for 5 days', soapAssessment: 'J18.9 Pneumonia' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ encounterId: e.encounterId, status: 'OPEN', updatedAt: expect.any(String) });
    await doctor.put(`/api/v1/encounters/${e.encounterId}/soap`, { soapPlan: 'Amoxicillin', soapSubjective: null });
    const row = await raw(e.encounterId);
    expect(row.soap_assessment).toMatch(/^v1\./);
    expect(row.soap_assessment).not.toContain('Pneumonia');
    expect(row.soap_subjective).toBeNull();
    const view = (await doctor.get(`/api/v1/encounters/${e.encounterId}`)).body.data;
    expect(view.soap).toMatchObject({ soapSubjective: null, soapAssessment: 'J18.9 Pneumonia', soapPlan: 'Amoxicillin', updatedBy: DOCTOR_ID });
    const all = JSON.stringify(await audits(pool));
    expect(all).not.toMatch(/Pneumonia|Cough|Amoxicillin/);
    expect(await actions()).toEqual(expect.arrayContaining(['ENCOUNTER_SOAP_UPDATED', 'ENCOUNTER_VIEWED']));
  });

  it('enforces 4 000 characters, known fields, at least one section, DOCTOR only', async () => {
    const e = await newEncounter();
    const res = await doctor.put(`/api/v1/encounters/${e.encounterId}/soap`, { soapPlan: 'x'.repeat(4001), other: 'y' });
    expect(res.body.error.fields).toEqual([
      { field: 'other', message: 'is not an accepted field' }, { field: 'soapPlan', message: 'must be at most 4 000 characters' },
    ]);
    expect((await doctor.put(`/api/v1/encounters/${e.encounterId}/soap`, { soapPlan: 'x'.repeat(4000) })).status).toBe(200);
    expect((await doctor.put(`/api/v1/encounters/${e.encounterId}/soap`, {})).body.error.fields[0].field).toBe('body');
    expect((await nurse.put(`/api/v1/encounters/${e.encounterId}/soap`, { soapPlan: 'x' })).status).toBe(403);
    expect((await doctor.put(`/api/v1/encounters/${randomUUID()}/soap`, { soapPlan: 'x' })).status).toBe(404);
  });
});

describe('vital signs (FR-CLN-04)', () => {
  it('doctors and nurses record several entries; BMI is computed', async () => {
    const e = await newEncounter();
    const first = await nurse.post(`/api/v1/encounters/${e.encounterId}/vitals`, { temperature: 38.24, bpSystolic: 120, bpDiastolic: 80, weightKg: 70, heightCm: 175 });
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ temperature: 38.2, bpSystolic: 120, bmi: 22.86, recordedBy: expect.any(String) });
    expect((await doctor.post(`/api/v1/encounters/${e.encounterId}/vitals`, { pulseRate: 88 })).status).toBe(201);
    expect((await doctor.get(`/api/v1/encounters/${e.encounterId}`)).body.data.vitalSigns.map((v) => v.pulseRate)).toEqual([null, 88]);
  });

  it('rejects implausible values, half a blood pressure, systolic ≤ diastolic and empty entries', async () => {
    const e = await newEncounter();
    const res = await nurse.post(`/api/v1/encounters/${e.encounterId}/vitals`, { temperature: 60, pulseRate: 72.5, bpSystolic: 120 });
    expect(res.body.error.fields.map((f) => f.field)).toEqual(['temperature', 'pulseRate', 'bpDiastolic']);
    expect((await nurse.post(`/api/v1/encounters/${e.encounterId}/vitals`, { bpSystolic: 80, bpDiastolic: 90 })).body.error.fields[0].field).toBe('bpSystolic');
    expect((await nurse.post(`/api/v1/encounters/${e.encounterId}/vitals`, {})).body.error.fields[0].field).toBe('body');
    expect((await admin.post(`/api/v1/encounters/${e.encounterId}/vitals`, { pulseRate: 70 })).status).toBe(403);
  });
});

describe('diagnoses (FR-CLN-03, BR-CLN-02)', () => {
  it('first diagnosis is primary; a new primary demotes the old; removing the primary promotes the oldest', async () => {
    const e = await newEncounter();
    const url = `/api/v1/encounters/${e.encounterId}/diagnoses`;
    const a = (await doctor.post(url, { icd10Code: 'b54' })).body.data;
    expect(a).toMatchObject({ icd10Code: 'B54', icd10Description: 'Unspecified malaria', isPrimary: true });
    const b = (await doctor.post(url, { icd10Code: 'D64.9' })).body.data;
    expect(b.isPrimary).toBe(false);
    const c = (await doctor.post(url, { icd10Code: 'X99.1', icd10Description: 'Local code not in the bundled list', isPrimary: true })).body.data;
    expect(c.isPrimary).toBe(true);
    let list = (await doctor.get(`/api/v1/encounters/${e.encounterId}`)).body.data.diagnoses;
    expect(list.filter((d) => d.isPrimary).map((d) => d.icd10Code)).toEqual(['X99.1']);
    const del = await doctor.delete(`${url}/${c.diagnosisId}`);
    expect(del.body.data).toEqual({ diagnosisId: c.diagnosisId, removed: true, promotedDiagnosisId: a.diagnosisId });
    list = (await doctor.get(`/api/v1/encounters/${e.encounterId}`)).body.data.diagnoses;
    expect(list.map((d) => [d.icd10Code, d.isPrimary])).toEqual([['B54', true], ['D64.9', false]]);
  });

  it('rejects bad codes, unknown codes without a description, duplicates and non-doctors', async () => {
    const e = await newEncounter();
    const url = `/api/v1/encounters/${e.encounterId}/diagnoses`;
    expect((await doctor.post(url, { icd10Code: 'pneumonia' })).body.error.fields[0]).toEqual({ field: 'icd10Code', message: 'must be an ICD-10 code such as J18.9' });
    expect((await doctor.post(url, { icd10Code: 'X99.1' })).body.error.fields[0].field).toBe('icd10Description');
    await doctor.post(url, { icd10Code: 'J18.9' });
    expect((await doctor.post(url, { icd10Code: 'j18.9' })).status).toBe(409);
    expect((await nurse.post(url, { icd10Code: 'J00' })).status).toBe(403);
    expect((await doctor.delete(`${url}/${randomUUID()}`)).status).toBe(404);
  });
});

describe('finalise and unlock (FR-CLN-09, SRS-BRL-03, BR-CLN-01)', () => {
  it('needs an ICD-10 code in the assessment, then locks everything; admin unlock with a reason reopens', async () => {
    const e = await newEncounter();
    const id = e.encounterId;
    await doctor.put(`/api/v1/encounters/${id}/soap`, { soapAssessment: 'Probably a chest infection' });
    const early = await doctor.post(`/api/v1/encounters/${id}/finalise`, {});
    expect(early.status).toBe(422);
    expect(early.body.error.details).toEqual({ reason: 'ASSESSMENT_MISSING_DIAGNOSIS', rule: 'BR-CLN-01' });
    await doctor.put(`/api/v1/encounters/${id}/soap`, { soapAssessment: 'Community-acquired pneumonia (J18.9)' });
    await doctor.post(`/api/v1/encounters/${id}/diagnoses`, { icd10Code: 'J18.9' });
    const fin = await otherDoctor.post(`/api/v1/encounters/${id}/finalise`, {});
    expect(fin.status).toBe(200);
    expect(fin.body.data).toMatchObject({ status: 'FINALIZED', finalizedAt: expect.any(String), finalizedBy: expect.any(String) });

    for (const res of [
      await doctor.put(`/api/v1/encounters/${id}/soap`, { soapPlan: 'late edit' }),
      await doctor.post(`/api/v1/encounters/${id}/diagnoses`, { icd10Code: 'R05' }),
      await nurse.post(`/api/v1/encounters/${id}/vitals`, { pulseRate: 80 }),
      await doctor.post(`/api/v1/encounters/${id}/finalise`, {}),
    ]) {
      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({ code: 'ERR_CONFLICT', details: { reason: 'ENCOUNTER_FINALIZED' } });
    }

    expect((await doctor.post(`/api/v1/encounters/${id}/unlock`, { unlockReason: 'x' })).status).toBe(403);
    expect((await admin.post(`/api/v1/encounters/${id}/unlock`, {})).body.error.fields[0]).toEqual({ field: 'unlockReason', message: 'is required' });
    const un = await admin.post(`/api/v1/encounters/${id}/unlock`, { unlockReason: 'Wrong plan recorded, doctor to correct' });
    expect(un.status).toBe(200);
    expect(un.body.data).toMatchObject({ status: 'OPEN', unlockedAt: expect.any(String) });
    const unlockAudit = (await audits(pool)).find((a) => a.action === 'ENCOUNTER_UNLOCKED');
    expect(unlockAudit.details).toMatchObject({ unlockReason: 'Wrong plan recorded, doctor to correct' });
    expect((await doctor.put(`/api/v1/encounters/${id}/soap`, { soapPlan: 'corrected' })).status).toBe(200);
    expect((await admin.post(`/api/v1/encounters/${id}/unlock`, { unlockReason: 'again' })).status).toBe(409);
  });

  it('the database itself refuses edits to a finalized encounter and deletes', async () => {
    const e = await newEncounter();
    await doctor.put(`/api/v1/encounters/${e.encounterId}/soap`, { soapAssessment: 'I10' });
    await doctor.post(`/api/v1/encounters/${e.encounterId}/finalise`, {});
    await expect(pool.query(`UPDATE encounter SET soap_plan = 'x' WHERE encounter_id = $1`, [e.encounterId])).rejects.toThrow(/ENCOUNTER_FINALIZED/);
    await expect(pool.query(`INSERT INTO vital_signs (encounter_id, pulse_rate, recorded_by) VALUES ($1, 70, $2)`, [e.encounterId, DOCTOR_ID])).rejects.toThrow(/ENCOUNTER_FINALIZED/);
    await expect(pool.query(`DELETE FROM encounter WHERE encounter_id = $1`, [e.encounterId])).rejects.toThrow(/cannot be deleted/);
    await expect(pool.query(`UPDATE encounter SET status = 'OPEN', finalized_at = NULL, finalized_by = NULL WHERE encounter_id = $1`, [e.encounterId])).rejects.toThrow(/unlock may only reopen/);
  });

  it('concurrent finalisations: exactly one succeeds', async () => {
    const e = await newEncounter();
    await doctor.put(`/api/v1/encounters/${e.encounterId}/soap`, { soapAssessment: 'E11.9' });
    const results = await Promise.all(Array.from({ length: 4 }, () => doctor.post(`/api/v1/encounters/${e.encounterId}/finalise`, {})));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await actions()).filter((a) => a === 'ENCOUNTER_FINALIZED')).toHaveLength(1);
  });
});

describe('listing and reading', () => {
  it('lists newest first with filters, without SOAP text; nurses and admins can read', async () => {
    const patientId = randomUUID();
    const a = await newEncounter({ patientId });
    const b = await newEncounter({ patientId, encounterType: 'FOLLOW_UP' });
    await newEncounter();
    await doctor.put(`/api/v1/encounters/${a.encounterId}/soap`, { soapPlan: 'secret plan' });
    const res = await nurse.get(`/api/v1/encounters?patientId=${patientId}`);
    expect(res.body.data).toMatchObject({ total: 2, page: 1, pageSize: 20 });
    expect(res.body.data.items.map((i) => i.encounterId)).toEqual([b.encounterId, a.encounterId]);
    expect(JSON.stringify(res.body)).not.toContain('secret plan');
    expect((await admin.get(`/api/v1/encounters?encounterType=FOLLOW_UP`)).body.data.total).toBe(1);
    expect((await admin.get(`/api/v1/encounters/${a.encounterId}`)).body.data.soap.soapPlan).toBe('secret plan');
    expect((await nurse.get('/api/v1/encounters?status=CLOSED&from=yesterday')).body.error.fields.map((f) => f.field)).toEqual(['status', 'from']);
  });
});

describe('ICD-10 search (FR-CLN-03, offline catalogue)', () => {
  it('matches code prefixes (dot optional) first, then title words', () => {
    expect(searchIcd10('J18')[0]).toEqual({ code: 'J18.9', description: 'Pneumonia, unspecified' });
    expect(searchIcd10('j189')[0].code).toBe('J18.9');
    expect(searchIcd10('malaria').map((r) => r.code)).toEqual(['B50.9', 'B54']);
    expect(searchIcd10('type 2 diab').map((r) => r.code)).toEqual(['E11.6', 'E11.9']);
    expect(searchIcd10('a', 3)).toHaveLength(3);
  });
  it('endpoint: DOCTOR and NURSE, q required, limit 1–50', async () => {
    expect((await doctor.get('/api/v1/icd10/search?q=hypert&limit=2')).body.data.items.map((r) => r.code)).toEqual(['I10', 'I11.9']);
    expect((await nurse.get('/api/v1/icd10/search?q=')).body.error.fields[0].field).toBe('q');
    expect((await doctor.get('/api/v1/icd10/search?q=a&limit=99')).body.error.fields[0].field).toBe('limit');
    expect((await admin.get('/api/v1/icd10/search?q=a')).status).toBe(403);
  });
  it('finds codes written in free text', () => {
    expect(icd10CodesIn('Dx: J18.9 and I10; not j18.9, not 2024')).toEqual(['J18.9', 'I10']);
  });
});

describe('Patient Service client (integrations.md §1)', () => {
  const ID = randomUUID();
  const respond = (status, body) => async () => ({ ok: status < 300, status, json: async () => body });
  it('maps ACTIVE / inactive / 404, forwards the bearer token, and turns failures into 503', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => { calls.push([String(url), init.headers]); return respond(200, { data: { status: 'ACTIVE' } })(); };
    const client = createPatientClient({ patientSvcUrl: 'http://patients:5001', fetchImpl });
    expect(await client.patientStatus(ID, { token: 'tok', correlationId: 'c1' })).toBe('ACTIVE');
    expect(calls[0]).toEqual([`http://patients:5001/api/v1/patients/${ID}`, expect.objectContaining({ authorization: 'Bearer tok', 'x-correlation-id': 'c1' })]);
    expect(await createPatientClient({ patientSvcUrl: 'http://p', fetchImpl: respond(200, { data: { status: 'DEACTIVATED' } }) }).patientStatus(ID)).toBe('INACTIVE');
    expect(await createPatientClient({ patientSvcUrl: 'http://p', fetchImpl: respond(404, {}) }).patientStatus(ID)).toBe('NOT_FOUND');
    for (const fetchImpl2 of [respond(500, {}), respond(401, {}), async () => { throw new Error('ECONNREFUSED'); }]) {
      await expect(createPatientClient({ patientSvcUrl: 'http://p', fetchImpl: fetchImpl2 }).patientStatus(ID)).rejects.toMatchObject({ httpStatus: 503 });
    }
    expect(await createPatientClient({ patientSvcUrl: '' }).patientStatus(ID)).toBe('UNCHECKED');
  });
});
