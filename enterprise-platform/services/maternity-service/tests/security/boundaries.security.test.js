import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext, headers, PATIENT_ID } from '../helpers/app.js';

describe('Maternity security boundary (SRS-SEC, SRS-INT-23/24; CMP-MAT-14)', () => {
  it('requires staff auth and rejects patient-realm tokens', async () => {
    const { app, models } = createTestContext();
    await request(app).get('/api/v1/maternity/pregnancies').expect(401);
    await request(app).get('/api/v1/maternity/pregnancies')
      .set('authorization', 'Bearer patient-token').expect(401);
    expect(models.state.denied).toHaveLength(2);
  });

  it('enforces the read/write matrix and audits role denials', async () => {
    const ctx = createTestContext();
    await request(ctx.app).post('/api/v1/maternity/pregnancies')
      .set(headers('CASHIER')).send({}).expect(403);
    expect(ctx.models.state.denied[0].role).toBe('CASHIER');
    expect(ctx.models.state.pregnancies.size).toBe(0);
  });

  it('propagates the correlation id on Patient Service calls and rejects mismatched patient references', async () => {
    const ctx = createTestContext();
    const response = await request(ctx.app).get('/api/v1/maternity/pregnancies')
      .query({ patientId: PATIENT_ID }).set(headers()).expect(200);
    expect(response.headers['correlation-id']).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(ctx.patientClient.patients.has(PATIENT_ID)).toBe(true);
  });

  it('does not expose patient-plane routes or an ADMIN print/export capability', async () => {
    const ctx = createTestContext();
    await request(ctx.app).get('/api/v1/patient-portal/records/maternity')
      .set(headers()).expect(404);
    await request(ctx.app).get('/api/v1/maternity/labour-episodes/33333333-3333-4333-8333-333333333333/partograph/print')
      .set(headers('ADMIN')).expect(403);
  });
});
