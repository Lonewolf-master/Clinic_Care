import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { as, createTestApp, tokenFor } from './helpers/app.js';
import { resetDb, testPool } from './helpers/db.js';

/** Signed grant claims from identity-svc (NFR-SEC-02, SRS-SEC-12): allow-list plus denial veto, on top of the role. */
const DOCTOR_GRANTS = ['CREATE_ENCOUNTER', 'VIEW_ENCOUNTER', 'WRITE_SOAP', 'RECORD_VITALS', 'MANAGE_DIAGNOSES', 'SEARCH_ICD10',
  'CREATE_PRESCRIPTION', 'CREATE_LAB_REQUEST', 'CREATE_REFERRAL', 'FINALISE_ENCOUNTER'];
let pool;
let app;

beforeAll(() => { pool = testPool(); });
afterAll(async () => { await pool?.end(); });
beforeEach(async () => {
  await resetDb();
  app = createTestApp(pool);
});

const doctorWith = async (claims) => as(app, await tokenFor('DOCTOR', { claims }));
const newEncounter = async (who) => (await who.post('/api/v1/encounters', { patientId: randomUUID(), encounterType: 'OPD' }));

describe('signed permission claims (clinical-svc enforces identity-svc grants)', () => {
  it('a full DOCTOR grant works; an action missing from the allow-list is refused even for the right role', async () => {
    const full = await doctorWith({ permissions: DOCTOR_GRANTS, deniedPermissions: [] });
    const created = await newEncounter(full);
    expect(created.status).toBe(201);
    const narrow = await doctorWith({ permissions: ['VIEW_ENCOUNTER'], deniedPermissions: [] });
    expect((await newEncounter(narrow)).status).toBe(403);
    expect((await narrow.get(`/api/v1/encounters/${created.body.data.encounterId}`)).status).toBe(200);
    expect((await narrow.put(`/api/v1/encounters/${created.body.data.encounterId}/soap`, { soapPlan: 'x' })).status).toBe(403);
  });

  it('an Admin-selected denial vetoes the action', async () => {
    const denied = await doctorWith({ permissions: DOCTOR_GRANTS, deniedPermissions: ['CREATE_PRESCRIPTION'] });
    const e = (await newEncounter(denied)).body.data;
    const res = await denied.post(`/api/v1/encounters/${e.encounterId}/prescriptions`, {
      items: [{ drugId: randomUUID(), drugName: 'Amoxicillin', dosage: '500mg', frequency: '3x daily', duration: '7 days', route: 'oral' }],
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ERR_FORBIDDEN');
  });

  it('the allow-list never widens the role: a NURSE granted CREATE_ENCOUNTER is still refused', async () => {
    const nurse = as(app, await tokenFor('NURSE', { claims: { permissions: ['CREATE_ENCOUNTER', 'VIEW_ENCOUNTER'] } }));
    expect((await newEncounter(nurse)).status).toBe(403);
  });

  it('ADMIN with the default grant can unlock a finalized encounter but cannot read or list encounters', async () => {
    const doctor = await doctorWith({ permissions: DOCTOR_GRANTS });
    const id = (await newEncounter(doctor)).body.data.encounterId;
    await doctor.put(`/api/v1/encounters/${id}/soap`, { soapAssessment: 'Pneumonia (J18.9)' });
    await doctor.post(`/api/v1/encounters/${id}/diagnoses`, { icd10Code: 'J18.9' });
    expect((await doctor.post(`/api/v1/encounters/${id}/finalise`, {})).status).toBe(200);

    const admin = as(app, await tokenFor('ADMIN', { claims: { permissions: ['IDENTITY_LIST_USERS', 'UNLOCK_ENCOUNTER'], deniedPermissions: [] } }));
    expect((await admin.get(`/api/v1/encounters/${id}`)).status).toBe(403);
    expect((await admin.get('/api/v1/encounters')).status).toBe(403);
    const unlock = await admin.post(`/api/v1/encounters/${id}/unlock`, { unlockReason: 'Wrong patient selected; doctor to correct' });
    expect(unlock.status).toBe(200);
    expect(unlock.body.data.status).toBe('OPEN');
  });

  it('malformed claims refuse the token (401)', async () => {
    for (const claims of [{ permissions: 'VIEW_ENCOUNTER' }, { permissions: [1] }, { permissions: null }, { deniedPermissions: {} }, { deniedPermissions: null }]) {
      const res = await (await doctorWith(claims)).get('/api/v1/encounters');
      expect(res.status).toBe(401);
    }
  });

  it('a token without the permissions claim (pre-grant identity) is checked by role only', async () => {
    expect((await newEncounter(as(app, await tokenFor('DOCTOR')))).status).toBe(201);
  });
});
