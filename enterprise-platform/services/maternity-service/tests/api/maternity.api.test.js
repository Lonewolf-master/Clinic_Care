import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext, daysAgo, headers, PATIENT_ID } from '../helpers/app.js';

function enrollment() {
  return { patientId: PATIENT_ID, lmpDate: daysAgo(100), calculateEdd: true, gravidity: 1, parity: 0 };
}

describe('Maternity API (CMP-MAT-01..15)', () => {
  it('enrolls a patient, emits a minimal event, and replays idempotently', async () => {
    const ctx = createTestContext();
    const first = await request(ctx.app).post('/api/v1/maternity/pregnancies')
      .set(headers()).set('Idempotency-Key', 'pregnancy-001').send(enrollment()).expect(201);
    expect(first.body.data.patientId).toBe(PATIENT_ID);
    expect(first.body.data.eddProvenance).toBe('LMP_PLUS_280');
    expect(ctx.models.state.pregnancies.size).toBe(1);
    expect(ctx.models.state.events.map((event) => event.eventType)).toContain('maternity.pregnancy.enrolled.v1');
    const event = ctx.models.state.events.find((item) => item.eventType === 'maternity.pregnancy.enrolled.v1');
    expect(JSON.stringify(event)).not.toContain('riskDescription');
    const replay = await request(ctx.app).post('/api/v1/maternity/pregnancies')
      .set(headers()).set('Idempotency-Key', 'pregnancy-001').send(enrollment()).expect(200);
    expect(replay.body.data.pregnancyId).toBe(first.body.data.pregnancyId);
    expect(ctx.models.state.pregnancies.size).toBe(1);
  });

  it('rejects unknown patients without creating an orphan pregnancy', async () => {
    const ctx = createTestContext();
    const response = await request(ctx.app).post('/api/v1/maternity/pregnancies')
      .set(headers()).send({ ...enrollment(), patientId: '33333333-3333-4333-8333-333333333333' }).expect(404);
    expect(response.body.error.code).toBe('ERR_PATIENT_NOT_FOUND');
    expect(ctx.models.state.pregnancies.size).toBe(0);
  });

  it('requires the caller to choose EDD input or explicit calculation', async () => {
    const ctx = createTestContext();
    const response = await request(ctx.app).post('/api/v1/maternity/pregnancies')
      .set(headers()).send({ patientId: PATIENT_ID, lmpDate: daysAgo(20), gravidity: 1, parity: 0 }).expect(400);
    expect(response.body.error.fields.map((field) => field.field)).toContain('eddDate');
    expect(ctx.models.state.pregnancies.size).toBe(0);
  });

  it('enforces clinical writers only and audits ADMIN write denial', async () => {
    const ctx = createTestContext();
    const denied = await request(ctx.app).post('/api/v1/maternity/pregnancies')
      .set(headers('ADMIN')).send(enrollment()).expect(403);
    expect(denied.body.error.code).toBe('ERR_FORBIDDEN');
    expect(ctx.models.state.denied).toHaveLength(1);
    expect(ctx.models.state.pregnancies.size).toBe(0);
  });

  it('rejects patient-plane tokens and never exposes a patient-plane route', async () => {
    const ctx = createTestContext();
    await request(ctx.app).get('/api/v1/maternity/pregnancies')
      .set('authorization', 'Bearer patient-token').expect(401);
    await request(ctx.app).get('/api/v1/patient-portal/records/maternity')
      .set(headers()).expect(404);
  });

  it('records visits, enforces risk description, and returns chronology with pagination', async () => {
    const ctx = createTestContext();
    const { body: pregnancy } = await request(ctx.app).post('/api/v1/maternity/pregnancies')
      .set(headers()).send(enrollment()).expect(201);
    const path = `/api/v1/maternity/pregnancies/${pregnancy.data.pregnancyId}/visits`;
    const invalid = await request(ctx.app).post(path).set(headers()).send({
      visitNumber: 1, visitDate: new Date().toISOString(), gestationalAgeWeeks: 10,
      riskFlag: true, observations: {},
    }).expect(400);
    expect(invalid.body.error.fields[0].field).toBe('riskDescription');
    const later = await request(ctx.app).post(path).set(headers()).send({
      visitNumber: 2, visitDate: '2026-06-02T09:00:00.000Z', gestationalAgeWeeks: 14,
      riskFlag: false, observations: {},
    }).expect(201);
    const earlier = await request(ctx.app).post(path).set(headers()).send({
      visitNumber: 1, visitDate: '2026-06-01T09:00:00.000Z', gestationalAgeWeeks: 13,
      riskFlag: true, riskDescription: 'Clinician review requested', observations: {},
    }).expect(201);
    expect(later.body.data.recordedBy).toBeDefined();
    const page = await request(ctx.app).get(path).query({ page: 1, pageSize: 1 }).set(headers()).expect(200);
    expect(page.body.data).toHaveLength(1);
    expect(page.body.data[0].visitId).toBe(earlier.body.data.visitId);
    expect(page.body.meta.total).toBe(2);
  });

  it('requires confirmation and retains override reason for early visits', async () => {
    const ctx = createTestContext({
      config: { ancProtocols: [{ protocolId: 'local-protocol', version: 'approved-1', milestones: [{ visitNumber: 1, gestationalAgeWeeks: 12 }] }] },
    });
    const pregnancy = await request(ctx.app).post('/api/v1/maternity/pregnancies').set(headers()).send(enrollment()).expect(201);
    const id = pregnancy.body.data.pregnancyId;
    await request(ctx.app).post(`/api/v1/maternity/pregnancies/${id}/schedule/recalculate`)
      .set(headers()).send({ protocolId: 'local-protocol', version: 'approved-1', datingMethod: 'LMP' }).expect(201);
    const body = { visitNumber: 1, visitDate: new Date().toISOString(), gestationalAgeWeeks: 6, riskFlag: false, observations: {} };
    const warning = await request(ctx.app).post(`/api/v1/maternity/pregnancies/${id}/visits`)
      .set(headers()).send(body).expect(409);
    expect(warning.body.error.code).toBe('ERR_EARLY_VISIT_CONFIRMATION_REQUIRED');
    const confirmed = await request(ctx.app).post(`/api/v1/maternity/pregnancies/${id}/visits`)
      .set(headers()).send({ ...body, confirmEarlyVisit: true, overrideReason: 'Clinical assessment documented' }).expect(201);
    expect(confirmed.body.data.scheduleOverrideReason).toBe('Clinical assessment documented');
    expect(ctx.models.state.events.some((event) =>
      event.payload?.action === 'ANC_SCHEDULE_OVERRIDE')).toBe(true);
  });

  it('calculates schedules only from an explicitly configured protocol and queues privacy-safe reminders', async () => {
    const ctx = createTestContext({
      config: {
        ancProtocols: [{ protocolId: 'local-protocol', version: '1', milestones: [
          { visitNumber: 1, gestationalAgeWeeks: 12 }, { visitNumber: 2, gestationalAgeWeeks: 20 },
        ] }],
        remindersEnabled: true,
      },
    });
    const pregnancy = await request(ctx.app).post('/api/v1/maternity/pregnancies').set(headers()).send(enrollment()).expect(201);
    const missing = await request(ctx.app).post(`/api/v1/maternity/pregnancies/${pregnancy.body.data.pregnancyId}/schedule/recalculate`)
      .set(headers()).send({ protocolId: 'WHO', version: 'unspecified', datingMethod: 'LMP' }).expect(503);
    expect(missing.body.error.code).toBe('ERR_ANC_PROTOCOL_NOT_CONFIGURED');
    await request(ctx.app).post(`/api/v1/maternity/pregnancies/${pregnancy.body.data.pregnancyId}/schedule/recalculate`)
      .set(headers()).send({ protocolId: 'local-protocol', version: '1', datingMethod: 'LMP' }).expect(201);
    const reminder = ctx.models.state.events.find((event) => event.eventType === 'maternity.anc_reminder.requested.v1');
    expect(reminder.payload.policy).toEqual({ upcomingReminderHours: 24, missedReminderHours: 48 });
    expect(JSON.stringify(reminder)).not.toMatch(/riskDescription|clinicalNotes|diagnosis|phoneNumber/);
  });

  it('keeps schedule intent separate from appointment creation and gates partograph/delivery until approved', async () => {
    const ctx = createTestContext();
    const pregnancy = await request(ctx.app).post('/api/v1/maternity/pregnancies').set(headers()).send(enrollment()).expect(201);
    await request(ctx.app).post(`/api/v1/maternity/labour-episodes`)
      .set(headers()).send({ pregnancyId: pregnancy.body.data.pregnancyId, startedAt: new Date().toISOString() }).expect(503);
    await request(ctx.app).post(`/api/v1/maternity/pregnancies/${pregnancy.body.data.pregnancyId}/delivery`)
      .set(headers()).send({ deliveredAt: new Date().toISOString() }).expect(503);
    expect(ctx.models.state.episodes.size).toBe(0);
    expect(ctx.models.state.deliveries.size).toBe(0);
  });

  it('renders configured partograph values safely and leaves missing cells blank', async () => {
    const ctx = createTestContext({
      config: {
        partographEnabled: true,
        partographTemplate: { version: 'approved-1', fields: ['cervicalDilation', 'maternalPulse'] },
      },
    });
    const pregnancy = await request(ctx.app).post('/api/v1/maternity/pregnancies').set(headers()).send(enrollment()).expect(201);
    const episode = await request(ctx.app).post('/api/v1/maternity/labour-episodes').set(headers())
      .send({ pregnancyId: pregnancy.body.data.pregnancyId, startedAt: new Date().toISOString() }).expect(201);
    await request(ctx.app).post(`/api/v1/maternity/labour-episodes/${episode.body.data.labourEpisodeId}/observations`)
      .set(headers()).send({ observedAt: new Date().toISOString(), observations: { cervicalDilation: '<script>' } }).expect(201);
    const printed = await request(ctx.app).get(`/api/v1/maternity/labour-episodes/${episode.body.data.labourEpisodeId}/partograph/print`)
      .set(headers()).expect(200);
    expect(printed.body.data.printableHtml).toContain('&lt;script&gt;');
    expect(printed.body.data.printableHtml).toContain('<td></td>');
  });

  it('keeps one open labour episode per pregnancy and points a second opening at it', async () => {
    const ctx = createTestContext({
      config: { partographEnabled: true, partographTemplate: { version: 'approved-1', fields: ['cervicalDilation'] } },
    });
    const pregnancy = await request(ctx.app).post('/api/v1/maternity/pregnancies').set(headers()).send(enrollment()).expect(201);
    const body = { pregnancyId: pregnancy.body.data.pregnancyId, startedAt: new Date().toISOString() };
    const first = await request(ctx.app).post('/api/v1/maternity/labour-episodes').set(headers()).send(body).expect(201);
    const second = await request(ctx.app).post('/api/v1/maternity/labour-episodes').set(headers()).send(body).expect(409);
    expect(second.body.error.code).toBe('ERR_LABOUR_EPISODE_OPEN');
    expect(second.body.error.details.labourEpisodeId).toBe(first.body.data.labourEpisodeId);
    expect(ctx.models.state.episodes.size).toBe(1);
  });

  it('restricts read projections for ADMIN while allowing summary access', async () => {
    const ctx = createTestContext();
    const pregnancy = await request(ctx.app).post('/api/v1/maternity/pregnancies').set(headers()).send(enrollment()).expect(201);
    await request(ctx.app).post(`/api/v1/maternity/pregnancies/${pregnancy.body.data.pregnancyId}/visits`)
      .set(headers()).send({
        visitNumber: 1, visitDate: new Date().toISOString(), gestationalAgeWeeks: 10,
        riskFlag: true, riskDescription: 'Restricted clinical text', clinicalNotes: 'Private note',
        observations: { weightKg: 80 },
      }).expect(201);
    const response = await request(ctx.app).get(`/api/v1/maternity/pregnancies/${pregnancy.body.data.pregnancyId}/visits`)
      .set(headers('ADMIN')).expect(200);
    expect(response.body.data[0]).not.toHaveProperty('riskDescription');
    expect(response.body.data[0]).not.toHaveProperty('clinicalNotes');
    expect(response.body.data[0]).not.toHaveProperty('observations');
  });

  it('returns bilingual, uniform response envelopes and health routes', async () => {
    const ctx = createTestContext();
    const live = await request(ctx.app).get('/health/live').expect(200);
    expect(live.body).toHaveProperty('meta.requestId');
    const error = await request(ctx.app).get('/api/v1/maternity/pregnancies').set('accept-language', 'fr').expect(401);
    expect(error.body.error.message).toMatch(/jeton/i);
    expect(error.body.error.fields).toEqual([]);
    await request(ctx.app).get('/health/ready').expect(200);
  });
});
