/**
 * Step 7 — TC-NOT-APT-01..04 verified at the event-publication boundary.
 * Live SMS delivery for these cases is [BLOCKED: OD-05] (no SMS provider yet);
 * see docs/m2/test-report.md.
 */
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NOTIFICATION_ALLOWED_FIELDS } from '../src/events/payloads.js';
import { bearer } from './helpers/auth.js';
import { createTestApp } from './helpers/app.js';
import { upcoming } from './helpers/dates.js';
import { setupTestDb, truncateAll } from './helpers/db.js';

let pool;
let ctx;
let auth;
const DATE = upcoming('TUE');
const CLINICAL = /reason|diagnos|note|medic|prescri|lab|vital|complaint/i;

beforeAll(async () => {
  pool = await setupTestDb();
  ctx = createTestApp(pool);
});
afterAll(async () => {
  await pool?.end();
});
beforeEach(async () => {
  await truncateAll(pool);
  ctx.eventBus.events.length = 0;
  auth = await bearer({ role: 'Nurse' });
});

const settle = () => new Promise((r) => setTimeout(r, 20));

async function book(phone, reason = 'Severe abdominal pain, query appendicitis') {
  const patient = ctx.patientClient.add({ patientName: 'Ngwa Miracleanne Fomunyam', patientPhone: phone });
  const doctor = ctx.identityClient.add({ doctorName: 'Dr. Tabi' });
  const res = await request(ctx.app).post('/api/appointments').set('Authorization', auth).send({
    patientId: patient.patientId, doctorId: doctor.doctorId, appointmentDate: DATE,
    timeSlot: '10:30', appointmentType: 'OPD', reason,
  });
  expect(res.status).toBe(201);
  await settle();
  return res.body.data.appointmentId;
}

describe('FR-NOT-01 / SRS-SEC-13 notification events', () => {
  it('TC-NOT-APT-01: booking publishes name, date, time, doctor and clinic for the SMS', async () => {
    const appointmentId = await book('+237670000000');
    expect(ctx.eventBus.ofTopic('appointment.booked')).toEqual([{
      appointmentId,
      patientId: expect.any(String),
      patientName: 'Ngwa Miracleanne Fomunyam',
      patientPhone: '+237670000000',
      doctorName: 'Dr. Tabi',
      appointmentDate: DATE,
      timeSlot: '10:30',
      clinicName: 'Santé Plus Polyclinic',
      clinicPhone: '+237233000000',
    }]);
  });

  it('TC-NOT-APT-02: cancellation publishes appointment.cancelled with the reason code', async () => {
    const appointmentId = await book('+237670000000');
    await request(ctx.app).put(`/api/appointments/${appointmentId}/cancel`).set('Authorization', auth)
      .send({ cancellationReason: 'DOCTOR_UNAVAILABLE' });
    await settle();
    expect(ctx.eventBus.ofTopic('appointment.cancelled')).toEqual([expect.objectContaining({
      appointmentId, patientPhone: '+237670000000', cancellationReason: 'DOCTOR_UNAVAILABLE',
      appointmentDate: DATE, timeSlot: '10:30', clinicName: 'Santé Plus Polyclinic',
    })]);
  });

  it('TC-NOT-APT-03: no clinical information reaches the Notification Service', async () => {
    const appointmentId = await book('+237670000000');
    await request(ctx.app).put(`/api/appointments/${appointmentId}/cancel`).set('Authorization', auth)
      .send({ cancellationReason: 'PATIENT_REQUEST' });
    await settle();

    const sent = ctx.eventBus.events.filter((e) => ['appointment.booked', 'appointment.cancelled'].includes(e.topic));
    expect(sent).toHaveLength(2);
    for (const { payload } of sent) {
      for (const key of Object.keys(payload)) {
        expect(NOTIFICATION_ALLOWED_FIELDS).toContain(key);
        expect(key === 'cancellationReason' ? 'cancellation' : key).not.toMatch(CLINICAL);
      }
      expect(JSON.stringify(payload)).not.toMatch(/abdominal|appendicitis/i);
    }
  });

  it('TC-NOT-APT-04: nothing is dispatched for a patient with no phone number', async () => {
    const appointmentId = await book(null);
    await request(ctx.app).put(`/api/appointments/${appointmentId}/cancel`).set('Authorization', auth)
      .send({ cancellationReason: 'PATIENT_REQUEST' });
    await settle();
    expect(ctx.eventBus.ofTopic('appointment.booked')).toEqual([]);
    expect(ctx.eventBus.ofTopic('appointment.cancelled')).toEqual([]);
  });
});
