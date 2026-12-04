import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp } from '../helpers/build-test-app.js';
import { staffToken } from '../helpers/tokens.js';
import { makeValidRegistration } from '../helpers/factories.js';

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x02]);
const origin = 'http://localhost:8002';

describe('staff HTML registry workflow', () => {
  it('renders search/detail/edit/card/history and handles form outcomes and photos', async () => {
    const { app, deps } = await buildTestApp();
    const cookie = `cc_staff_token=${staffToken(deps.tokens, 'ADMIN')}`;
    const search = await request(app).get('/staff/patients/?q=Test').set('Cookie', cookie);
    expect(search.status).toBe(200);
    expect((await request(app).get('/staff/patients/new').set('Cookie', cookie)).status).toBe(200);
    const invalid = await request(app).post('/staff/patients').set('Cookie', cookie).set('Origin', origin).type('form').send({ firstName: 'Test' });
    expect(invalid.status).toBe(400);
    const fields = makeValidRegistration({ phoneNumber: '651234567' });
    const created = await request(app).post('/staff/patients').set('Cookie', cookie).set('Origin', origin).type('form').send(fields);
    expect(created.status).toBe(303);
    const path = new URL(created.headers.location, 'http://clinic.test').pathname;
    const id = path.split('/').at(-1);
    expect((await request(app).get(`${path}?msg=registered`).set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).get(`${path}/edit`).set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).post(`${path}/edit`).set('Cookie', cookie).set('Origin', origin).type('form').send({ dateOfBirth: '2000-01-01' })).status).toBe(400);
    expect((await request(app).post(`${path}/edit`).set('Cookie', cookie).set('Origin', origin).type('form').send({ address: 'Synthetic updated address' })).status).toBe(303);
    expect((await request(app).get(`${path}/deactivate`).set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).get(`${path}/card`).set('Cookie', cookie)).status).toBe(200);
    const nurseCookie = `cc_staff_token=${staffToken(deps.tokens, 'NURSE')}`;
    expect((await request(app).get(`${path}/history`).set('Cookie', nurseCookie)).status).toBe(200);
    expect((await request(app).get(`${path}/photo`).set('Cookie', cookie)).status).toBe(404);
    const upload = await request(app).post(`${path}/photo`).set('Cookie', cookie).set('Origin', origin).set('Content-Type', 'image/jpeg').send(jpeg);
    expect(upload.status).toBe(200);
    expect((await request(app).get(`${path}/photo`).set('Cookie', cookie)).status).toBe(200);
    const duplicate = await request(app).post('/staff/patients').set('Cookie', cookie).set('Origin', origin).type('form').send(fields);
    expect(duplicate.status).toBe(409);
    expect((await request(app).post(`${path}/deactivate`).set('Cookie', cookie).set('Origin', origin).type('form')
      .send({ status: 'INACTIVE', deactivationReason: 'Synthetic view test' })).status).toBe(303);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('patient portal HTML account workflow', () => {
  it('renders public pages, reports safe failures, authenticates cookies and logs out', async () => {
    const { app, deps } = await buildTestApp();
    const agent = request.agent(app);
    for (const page of ['/portal/register', '/portal/verify-phone', '/portal/login', '/portal/forgot-password', '/portal/reset-password']) {
      expect((await agent.get(page)).status).toBe(200);
    }
    expect((await agent.post('/portal/register').set('Origin', origin).type('form').send({})).status).toBe(400);
    const registration = { ...makeValidRegistration({ phoneNumber: '641234567' }), password: 'StrongPass42' };
    expect((await agent.post('/portal/register').set('Origin', origin).type('form').send(registration)).status).toBe(303);
    expect((await agent.post('/portal/verify-phone').set('Origin', origin).type('form').send({ clinicIdOrPhone: '641234567', code: '000000' })).status).toBe(400);
    const code = deps.notifications.messages[0].code;
    expect((await agent.post('/portal/verify-phone').set('Origin', origin).type('form').send({ clinicIdOrPhone: '641234567', code })).status).toBe(303);
    expect((await agent.post('/portal/login').set('Origin', origin).type('form').send({ clinicIdOrPhone: '641234567', password: 'wrong-password' })).status).toBe(400);
    expect((await agent.post('/portal/login').set('Origin', origin).type('form').send({ clinicIdOrPhone: '641234567', password: 'StrongPass42' })).status).toBe(303);
    expect((await agent.get('/portal/me')).status).toBe(200);
    expect((await agent.get('/portal/me/edit')).status).toBe(200);
    expect((await agent.post('/portal/me/edit').set('Origin', origin).type('form').send({ address: 'Synthetic portal address' })).status).toBe(303);
    expect((await agent.post('/portal/me/edit').set('Origin', origin).type('form').send({ patientId: '00000000-0000-4000-8000-000000000001' })).status).toBe(400);
    expect((await agent.post('/portal/forgot-password').set('Origin', origin).type('form').send({ clinicIdOrPhone: '641234567' })).status).toBe(303);
    expect((await agent.post('/portal/reset-password').set('Origin', origin).type('form').send({ clinicIdOrPhone: '641234567', code: '000000', newPassword: 'NewStrongPass42' })).status).toBe(400);
    expect((await agent.post('/portal/me/photo').set('Origin', origin).set('Content-Type', 'text/plain').send('invalid')).status).toBe(415);
    expect((await agent.get('/portal/me/photo')).status).toBe(404);
    expect((await agent.post('/portal/logout').set('Origin', origin)).status).toBe(303);
    expect((await agent.get('/portal/me')).status).toBe(302);
  });
});
