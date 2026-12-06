// WHAT: Checks staff and patient credentials remain isolated.
// COVERS: cross-realm authentication protection
// USES: in-memory Express app
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp, signStaffToken } from '../helpers/build-test-app.js';

describe('realm isolation', () => {
  it('rejects a patient token on staff routes and a staff token on patient routes', async () => {
    const { app, deps } = await buildTestApp();
    const patient = deps.tokens.signPatient('00000000-0000-4000-8000-000000000001');
    const staff = deps.tokens.signStaff({ sub: '00000000-0000-4000-8000-000000000002', role: 'NURSE' });
    expect((await request(app).get('/api/v1/patients?q=Test').set('Authorization', `Bearer ${patient}`)).status).toBe(401);
    expect((await request(app).get('/api/v1/patient-portal/me').set('Authorization', `Bearer ${staff}`)).status).toBe(401);
  });
});

describe('identity-service staff tokens over HTTP', () => {
  it('lets an identity NURSE token register and search, and refuses tokens without a staff session', async () => {
    const { app } = await buildTestApp();
    const nurse = signStaffToken({ sub: '00000000-0000-4000-8000-000000000002', username: 'nurse1', role: 'NURSE', roles: ['NURSE'],
      permissions: ['register', 'search', 'get'], deniedPermissions: [] });
    const search = await request(app).get('/api/v1/patients?q=Test').set('Authorization', `Bearer ${nurse}`);
    expect(search.status).toBe(200);
    expect((await request(app).get('/api/v1/patients?q=Test')).status).toBe(401);
    const restricted = signStaffToken({ sub: '00000000-0000-4000-8000-000000000002', scope: 'password_change' });
    expect((await request(app).get('/api/v1/patients?q=Test').set('Authorization', `Bearer ${restricted}`)).status).toBe(401);
  });
  it('applies identity permissions: a token without the search permission is forbidden', async () => {
    const { app } = await buildTestApp();
    const token = signStaffToken({ sub: '00000000-0000-4000-8000-000000000002', role: 'NURSE', permissions: ['get'] });
    expect((await request(app).get('/api/v1/patients?q=Test').set('Authorization', `Bearer ${token}`)).status).toBe(403);
  });
});

describe('patient portal disabled', () => {
  it('does not mount portal pages or endpoints, while staff endpoints keep working', async () => {
    const { app } = await buildTestApp({ config: { portalEnabled: false, patientJwtSecret: undefined, otpHmacSecret: undefined } });
    expect((await request(app).post('/api/v1/patient-auth/register').send({})).status).toBe(404);
    expect((await request(app).get('/api/v1/patient-portal/me')).status).toBe(404);
    expect((await request(app).get('/portal/login')).status).toBe(404);
    const admin = signStaffToken({ sub: '00000000-0000-4000-8000-000000000003', role: 'ADMIN' });
    expect((await request(app).get('/api/v1/patients?q=Test').set('Authorization', `Bearer ${admin}`)).status).toBe(200);
  });
});
