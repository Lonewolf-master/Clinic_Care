import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp } from '../helpers/build-test-app.js';
import { staffToken } from '../helpers/tokens.js';
import { makeValidRegistration } from '../helpers/factories.js';

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01]);

describe('staff API patient lifecycle', () => {
  it('searches, reads, changes, audits, deactivates and serves photos safely', async () => {
    const { app, deps } = await buildTestApp();
    const auth = `Bearer ${staffToken(deps.tokens, 'ADMIN')}`;
    const created = await request(app).post('/api/v1/patients').set('Authorization', auth).send(makeValidRegistration());
    expect(created.status).toBe(201);
    const id = created.body.data.patientId;
    const clinicId = created.body.data.clinicId;
    expect((await request(app).get(`/api/v1/patients?q=${clinicId}`).set('Authorization', auth)).body.data).toHaveLength(1);
    expect((await request(app).get(`/api/v1/patients/${id}`).set('Authorization', auth)).body.data.patientId).toBe(id);
    expect((await request(app).get(`/api/v1/patients/${id}/barcode`).set('Authorization', auth)).body.data.barcode.value).toBe(clinicId);
    const historyAuth = `Bearer ${staffToken(deps.tokens, 'NURSE')}`;
    expect((await request(app).get(`/api/v1/patients/${id}/history`).set('Authorization', historyAuth)).body.data).toEqual([]);
    expect((await request(app).put(`/api/v1/patients/${id}`).set('Authorization', auth).send({ address: 'Test Quarter' })).status).toBe(200);
    expect((await request(app).put(`/api/v1/patients/${id}/photo`).set('Authorization', auth)
      .set('Content-Type', 'image/jpeg').send(jpeg)).status).toBe(200);
    const photo = await request(app).get(`/api/v1/patients/${id}/photo`).set('Authorization', auth);
    expect(photo.status).toBe(200);
    expect(Buffer.from(photo.body)).toEqual(jpeg);
    expect((await request(app).put(`/api/v1/patients/${id}/photo`).set('Authorization', auth)
      .set('Content-Type', 'image/jpeg').send(Buffer.from('not an image'))).status).toBe(400);
    expect((await request(app).delete(`/api/v1/patients/${id}`).set('Authorization', auth)).status).toBe(409);
    expect((await request(app).patch(`/api/v1/patients/${id}/deactivate`).set('Authorization', auth)
      .send({ status: 'INACTIVE', deactivationReason: 'Synthetic lifecycle test' })).status).toBe(200);
    const offline = await request(app).post('/api/v1/patients/offline-registrations').set('Authorization', auth).send({
      operations: [{
        idempotencyKey: 'coverage-offline-key',
        provisionalPatientId: '00000000-0000-4000-8000-000000000022',
        createdAt: '2026-01-03T00:00:00.000Z',
        payload: makeValidRegistration({ firstName: 'Offline', phoneNumber: '621234567' })
      }]
    });
    expect(offline.status).toBe(200);
    expect(offline.body.data.results['00000000-0000-4000-8000-000000000022'].status).toBe('ACCEPTED');
  });
});

describe('patient portal API recovery and profile workflows', () => {
  it('covers OTP request, password recovery, account lockout, refresh and self-service', async () => {
    const { app, deps } = await buildTestApp();
    const registration = { ...makeValidRegistration(), preferredLanguage: 'en', password: 'StrongPass42' };
    const created = await request(app).post('/api/v1/patient-auth/register').send(registration);
    expect(created.status).toBe(201);
    const clinicId = created.body.data.clinicId;
    expect((await request(app).post('/api/v1/patient-auth/otp/request')
      .send({ clinicIdOrPhone: '000000000', purpose: 'PASSWORD_RESET' })).body.data.accepted).toBe(true);
    await request(app).post('/api/v1/patient-auth/otp/verify').send({
      clinicIdOrPhone: '671234567', purpose: 'PHONE_VERIFICATION', code: '000000'
    });
    const phoneCode = deps.notifications.messages.find((message) => message.purpose === 'PHONE_VERIFICATION').code;
    expect((await request(app).post('/api/v1/patient-auth/otp/verify').send({
      clinicIdOrPhone: '671234567', purpose: 'PHONE_VERIFICATION', code: phoneCode
    })).body.data.verified).toBe(true);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app).post('/api/v1/patient-auth/login').send({ clinicIdOrPhone: clinicId, password: 'WrongPass42' });
    }
    const locked = await request(app).post('/api/v1/patient-auth/login').send({ clinicIdOrPhone: clinicId, password: 'StrongPass42' });
    expect(locked.status).toBe(423);
    await request(app).post('/api/v1/patient-auth/otp/request').send({
      clinicIdOrPhone: clinicId, purpose: 'PASSWORD_RESET'
    });
    const resetCode = deps.notifications.messages.find((message) => message.purpose === 'PASSWORD_RESET').code;
    const reset = await request(app).post('/api/v1/patient-auth/otp/verify').send({
      clinicIdOrPhone: clinicId, purpose: 'PASSWORD_RESET', code: resetCode
    });
    expect(reset.status).toBe(200);
    expect((await request(app).post('/api/v1/patient-auth/password/reset').send({
      resetToken: reset.body.data.resetToken, newPassword: 'NewStrongPass42'
    })).body.data.changed).toBe(true);
    const login = await request(app).post('/api/v1/patient-auth/login').send({
      clinicIdOrPhone: clinicId, password: 'NewStrongPass42'
    });
    const bearer = `Bearer ${login.body.data.accessToken}`;
    expect(login.status).toBe(200);
    expect((await request(app).get('/api/v1/patient-portal/me').set('Authorization', bearer)).status).toBe(200);
    expect((await request(app).patch('/api/v1/patient-portal/me').set('Authorization', bearer)
      .send({ address: 'Synthetic Portal Address' })).body.data.requiresPhoneVerification).toBe(false);
    expect((await request(app).patch('/api/v1/patient-portal/me').set('Authorization', bearer)
      .send({ phoneNumber: '621234567' })).status).toBe(401);
    const phoneUpdate = await request(app).patch('/api/v1/patient-portal/me').set('Authorization', bearer)
      .send({ phoneNumber: '621234567', currentPassword: 'NewStrongPass42' });
    expect(phoneUpdate.body.data.requiresPhoneVerification).toBe(true);
    expect((await request(app).post('/api/v1/patient-portal/me/photo').set('Authorization', bearer)
      .set('Content-Type', 'image/jpeg').send(jpeg)).status).toBe(200);
    expect((await request(app).get('/api/v1/patient-portal/me/photo').set('Authorization', bearer)).status).toBe(200);
    const rotated = await request(app).post('/api/v1/patient-auth/refresh').send({ refreshToken: login.body.data.refreshToken });
    expect(rotated.status).toBe(200);
    expect((await request(app).post('/api/v1/patient-auth/logout').set('Authorization', bearer)
      .send({ refreshToken: rotated.body.data.refreshToken })).body.data.loggedOut).toBe(true);
  });
});
