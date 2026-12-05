import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp } from '../helpers/build-test-app.js';
import { staffToken } from '../helpers/tokens.js';
import { makeValidRegistration } from '../helpers/factories.js';

describe('authorization and data-boundary security', () => {
  it('enforces staff roles and prevents patient identity from being selected by request data', async () => {
    const { app, deps } = await buildTestApp();
    expect((await request(app).get('/api/v1/patients')).status).toBe(401);
    const nurse = `Bearer ${staffToken(deps.tokens, 'NURSE')}`;
    const reception = `Bearer ${deps.tokens.signStaff({
      sub: '00000000-0000-4000-8000-000000000002',
      role: 'NURSE',
      permissions: ['register', 'search', 'BOOK_APPOINTMENT', 'CHECK_IN', 'VIEW_QUEUE'],
    })}`;
    const created = await request(app).post('/api/v1/patients').set('Authorization', reception).send(makeValidRegistration());
    expect(created.status).toBe(201);
    expect((await request(app).get('/api/v1/patients').set('Authorization', reception).query({ q: 'Test' })).status).toBe(200);
    const patientId = created.body.data.patientId;
    expect((await request(app).put(`/api/v1/patients/${patientId}`).set('Authorization', reception)
      .send({ preferredLanguage: 'fr' })).status).toBe(403);
    expect((await request(app).patch(`/api/v1/patients/${patientId}/deactivate`).set('Authorization', nurse)
      .send({ status: 'INACTIVE', deactivationReason: 'Synthetic security test' })).status).toBe(403);

    const patientToken = `Bearer ${deps.tokens.signPatient(patientId)}`;
    const profile = await request(app).get('/api/v1/patient-portal/me')
      .set('Authorization', patientToken).query({ patientId: '00000000-0000-4000-8000-000000000099' });
    expect(profile.status).toBe(200);
    expect(profile.body.data).not.toHaveProperty('patientId');
    const spoof = await request(app).patch('/api/v1/patient-portal/me').set('Authorization', patientToken)
      .send({ patientId: '00000000-0000-4000-8000-000000000099', address: 'Synthetic address' });
    expect(spoof.status).toBe(400);
    expect(JSON.stringify(spoof.body)).not.toContain('Test Patient');
    expect((await request(app).patch('/api/v1/patient-portal/me').set('Authorization', patientToken)
      .set('Content-Type', 'text/plain').send('address=spoof')).status).toBe(415);
  });
});
