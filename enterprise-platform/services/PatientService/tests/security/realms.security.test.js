// WHAT: Checks staff and patient credentials remain isolated.
// COVERS: cross-realm authentication protection
// USES: in-memory Express app
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp } from '../helpers/build-test-app.js';

describe('realm isolation', () => {
  it('rejects a patient token on staff routes and a staff token on patient routes', async () => {
    const { app, deps } = await buildTestApp();
    const patient = deps.tokens.signPatient('00000000-0000-4000-8000-000000000001');
    const staff = deps.tokens.signStaff({ sub: '00000000-0000-4000-8000-000000000002', role: 'NURSE' });
    expect((await request(app).get('/api/v1/patients?q=Test').set('Authorization', `Bearer ${patient}`)).status).toBe(401);
    expect((await request(app).get('/api/v1/patient-portal/me').set('Authorization', `Bearer ${staff}`)).status).toBe(401);
  });
});
