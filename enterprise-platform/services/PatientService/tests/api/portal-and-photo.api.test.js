// WHAT: Exercises JPEG routes and an end-to-end patient portal account flow.
// COVERS: CMP-PAT-015, portal registration, OTP, login, and anti-IDOR
// USES: Supertest and in-memory models/adapters
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp } from '../helpers/build-test-app.js';
import { staffToken } from '../helpers/tokens.js';
import { makeValidRegistration } from '../helpers/factories.js';

describe('photo and portal APIs', () => {
  it('accepts a JPEG upload and serves it only to an authorized staff role', async () => {
    const { app, deps } = await buildTestApp();
    const nurse = staffToken(deps.tokens, 'NURSE');
    const registered = await request(app).post('/api/v1/patients').set('Authorization', `Bearer ${nurse}`).send(makeValidRegistration());
    const id = registered.body.data.patientId;
    const image = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    const upload = await request(app).put(`/api/v1/patients/${id}/photo`)
      .set('Authorization', `Bearer ${nurse}`).set('Content-Type', 'image/jpeg').send(image);
    expect(upload.status).toBe(200);
    const doctor = await request(app).get(`/api/v1/patients/${id}/photo`)
      .set('Authorization', `Bearer ${staffToken(deps.tokens, 'DOCTOR')}`);
    expect(doctor.status).toBe(200);
    expect(doctor.headers['content-type']).toContain('image/jpeg');
    expect(Buffer.from(doctor.body)).toEqual(image);
  });
  it('registers, verifies, and signs in a portal patient without exposing patientId', async () => {
    const { app, deps } = await buildTestApp();
    const registration = { ...makeValidRegistration(), preferredLanguage: 'en', password: 'StrongPass42' };
    const created = await request(app).post('/api/v1/patient-auth/register').send(registration);
    expect(created.status).toBe(201);
    expect(created.body.data).not.toHaveProperty('patientId');
    const code = deps.notifications.messages[0].code;
    const verified = await request(app).post('/api/v1/patient-auth/otp/verify').send({
      clinicIdOrPhone: '671234567', purpose: 'PHONE_VERIFICATION', code
    });
    expect(verified.body.data.verified).toBe(true);
    const login = await request(app).post('/api/v1/patient-auth/login').send({
      clinicIdOrPhone: created.body.data.clinicId, password: 'StrongPass42'
    });
    expect(login.status).toBe(200);
    const profile = await request(app).get('/api/v1/patient-portal/me')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`).query({ patientId: '00000000-0000-4000-8000-000000000001' });
    expect(profile.status).toBe(200);
    expect(profile.body.data.clinicId).toBe(created.body.data.clinicId);
    expect(profile.body.data).not.toHaveProperty('patientId');
  });
  it('returns 503 for OTP delivery flows in all environments without a configured sender', async () => {
    const notifications = { isConfigured: false, async send() {} };
    const { app } = await buildTestApp({ config: { nodeEnv: 'development' }, notifications });
    const registration = { ...makeValidRegistration(), preferredLanguage: 'en', password: 'StrongPass42' };
    const responses = await Promise.all([
      request(app).post('/api/v1/patient-auth/register').send(registration),
      request(app).post('/api/v1/patient-auth/otp/request').send({
        clinicIdOrPhone: '671234567', purpose: 'PASSWORD_RESET'
      }),
      request(app).post('/api/v1/patient-auth/otp/verify').send({
        clinicIdOrPhone: '671234567', purpose: 'PASSWORD_RESET', code: '123456'
      }),
      request(app).post('/api/v1/patient-auth/password/reset').send({
        resetToken: 'unused', newPassword: 'StrongPass42'
      })
    ]);
    expect(responses.map((response) => response.status)).toEqual([503, 503, 503, 401]);
  });
});
