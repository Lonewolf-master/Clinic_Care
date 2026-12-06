// WHAT: Exercises staff patient registration, role boundaries, and JSON errors.
// COVERS: staff API registration, realm separation, and response envelopes
// USES: Supertest and in-memory app
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp } from '../helpers/build-test-app.js';
import { staffToken } from '../helpers/tokens.js';
import { makeValidRegistration } from '../helpers/factories.js';

describe('staff patient API', () => {
  it('registers a patient with both identifiers and a success envelope', async () => {
    const { app, deps } = await buildTestApp();
    const response = await request(app).post('/api/v1/patients').set('Authorization', `Bearer ${staffToken(deps.tokens)}`).send(makeValidRegistration());
    expect(response.status).toBe(201);
    expect(response.body.status).toBe('success');
    expect(response.body.data).toHaveProperty('patientId');
    expect(response.body.data).toHaveProperty('clinicId');
    expect(response.body.meta.requestId).toBe(response.headers['x-correlation-id']);
    expect(response.headers.location).toContain(response.body.data.patientId);
  });
  it('returns 409 and creates nothing when a selected existing patient is no longer a match', async () => {
    const { app, deps } = await buildTestApp();
    const authorization = `Bearer ${staffToken(deps.tokens)}`;
    const registration = makeValidRegistration();
    const created = await request(app).post('/api/v1/patients')
      .set('Authorization', authorization).send(registration);
    const outboxCount = deps.models.state.outbox.length;

    const absentSelection = await request(app).post('/api/v1/patients')
      .set('Authorization', authorization)
      .send({
        ...registration,
        duplicateResolution: {
          decision: 'USE_EXISTING',
          existingPatientId: '00000000-0000-4000-8000-000000000099'
        }
      });

    expect(absentSelection.status).toBe(409);
    expect(absentSelection.body.error.code).toBe('ERR_STALE_DUPLICATE_SELECTION');
    expect(deps.models.state.patients).toHaveLength(1);
    expect(deps.models.state.outbox).toHaveLength(outboxCount);

    deps.models.patient.findDuplicates = async () => [];

    const stale = await request(app).post('/api/v1/patients')
      .set('Authorization', authorization)
      .send({
        ...registration,
        duplicateResolution: {
          decision: 'USE_EXISTING',
          existingPatientId: created.body.data.patientId
        }
      });

    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('ERR_STALE_DUPLICATE_SELECTION');
    expect(deps.models.state.patients).toHaveLength(1);
    expect(deps.models.state.outbox).toHaveLength(outboxCount);
  });
  it('rejects unauthenticated and cross-realm requests', async () => {
    const { app, deps } = await buildTestApp();
    const patient = deps.tokens.signPatient('00000000-0000-4000-8000-000000000001');
    expect((await request(app).get('/api/v1/patients?q=Test')).status).toBe(401);
    expect((await request(app).get('/api/v1/patients?q=Test').set('Authorization', `Bearer ${patient}`)).status).toBe(401);
  });
  it('rejects mass assignment and provides safe error envelopes', async () => {
    const { app, deps } = await buildTestApp();
    const response = await request(app).post('/api/v1/patients')
      .set('Authorization', `Bearer ${staffToken(deps.tokens)}`).send({ ...makeValidRegistration(), status: 'DECEASED' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('ERR_VALIDATION');
    expect(JSON.stringify(response.body)).not.toContain('Test Patient');
  });
  it('returns health without authentication and protects no-store headers', async () => {
    const { app } = await buildTestApp();
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data).not.toHaveProperty('patients');
  });
});
