import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bearer } from './helpers/auth.js';
import { createTestApp } from './helpers/app.js';
import { addDays, clinicToday, upcoming } from './helpers/dates.js';
import { setupTestDb, truncateAll } from './helpers/db.js';

let pool;
let ctx;
let patient;
let doctor;
const MONDAY = upcoming('MON');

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
  patient = ctx.patientClient.add({ patientName: 'Ngwa Miracleanne Fomunyam' });
  doctor = ctx.identityClient.add({ doctorName: 'Dr. Tabi' });
});

const booking = (patch = {}) => ({
  patientId: patient.patientId,
  doctorId: doctor.doctorId,
  appointmentDate: MONDAY,
  timeSlot: '09:00',
  appointmentType: 'OPD',
  reason: 'Persistent cough',
  ...patch,
});

const book = async (body, role = 'NURSE') =>
  request(ctx.app).post('/api/appointments').set('Authorization', await bearer({ role })).send(body);

const calendar = async (query, opts = { role: 'NURSE' }) =>
  request(ctx.app).get('/api/appointments').query(query).set('Authorization', await bearer(opts));

const countAppointments = async () => Number((await pool.query('SELECT count(*) FROM appointments')).rows[0].count);

describe('POST /api/appointments (INT-APT-01)', () => {
  it('TC-APT-001: books a valid appointment and it appears on the calendar', async () => {
    const res = await book(booking());
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({
      appointmentId: expect.any(String), status: 'SCHEDULED', createdAt: expect.any(String),
    });

    const cal = await calendar({ doctorId: doctor.doctorId, date: MONDAY });
    expect(cal.status).toBe(200);
    expect(cal.body.data).toEqual([{
      appointmentId: res.body.data.appointmentId,
      patientId: patient.patientId,
      patientName: 'Ngwa Miracleanne Fomunyam',
      doctorId: doctor.doctorId,
      appointmentDate: MONDAY,
      timeSlot: '09:00',
      appointmentType: 'OPD',
      status: 'SCHEDULED',
      isWalkIn: false,
      reason: 'Persistent cough',
    }]);
  });

  it('Admin can book too', async () => {
    expect((await book(booking(), 'ADMIN')).status).toBe(201);
  });

  it.each(['DOCTOR', 'CASHIER', 'LABORATORY', 'PHARMACY'])('%s gets 403 FORBIDDEN', async (role) => {
    const res = await book(booking(), role);
    expect(res.status).toBe(403);
    expect(await countAppointments()).toBe(0);
  });

  it('publishes appointment.booked with logistics only (BR-APT-08)', async () => {
    const res = await book(booking());
    await ctx.outbox.drain();
    const [payload] = ctx.eventBus.ofTopic('appointment.booked');
    expect(payload).toEqual({
      appointmentId: res.body.data.appointmentId,
      patientId: patient.patientId,
      patientName: 'Ngwa Miracleanne Fomunyam',
      patientPhone: '+237670000000',
      doctorName: 'Dr. Tabi',
      appointmentDate: MONDAY,
      timeSlot: '09:00',
      clinicName: 'Santé Plus Polyclinic',
      clinicPhone: '+237233000000',
    });
    expect(JSON.stringify(payload)).not.toMatch(/cough/i);
  });

  describe('TC-APT-002: double-booking', () => {
    it('rejects the same doctor/date/slot with 400 SLOT_UNAVAILABLE and creates no record', async () => {
      expect((await book(booking())).status).toBe(201);
      const other = ctx.patientClient.add();
      const res = await book(booking({ patientId: other.patientId }));
      expect(res.status).toBe(400);
      expect(res.body.error).toEqual({
        code: 'SLOT_UNAVAILABLE', message: 'Doctor has an existing appointment at this time slot',
      });
      expect(await countAppointments()).toBe(1);
    });

    it('lets exactly one of 10 concurrent requests win', async () => {
      const auth = await bearer({ role: 'NURSE' });
      const results = await Promise.all(Array.from({ length: 10 }, () =>
        request(ctx.app).post('/api/appointments').set('Authorization', auth).send(booking())));
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 400 && r.body.error.code === 'SLOT_UNAVAILABLE')).toHaveLength(9);
      expect(await countAppointments()).toBe(1);
    });

    it('allows the slot again once the first booking is cancelled', async () => {
      const first = await book(booking());
      await pool.query(
        `UPDATE appointments SET status = 'CANCELLED', cancellation_reason = 'OTHER' WHERE appointment_id = $1`,
        [first.body.data.appointmentId],
      );
      expect((await book(booking())).status).toBe(201);
    });
  });

  it('TC-APT-003 / TC-APT-015: Admin blocks a date, then a Nurse booking on it fails with BLOCKED_DATE', async () => {
    const cfg = await request(ctx.app).get('/api/schedule-config').set('Authorization', await bearer({ role: 'ADMIN' }));
    const current = Object.fromEntries(
      Object.entries(cfg.body.data).filter(([key]) => !['configId', 'updatedBy', 'updatedAt'].includes(key)),
    );
    const put = await request(ctx.app).put('/api/schedule-config')
      .set('Authorization', await bearer({ role: 'ADMIN' }))
      .send({ ...current, blockedDates: [MONDAY] });
    expect(put.status).toBe(200);

    const res = await book(booking());
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BLOCKED_DATE');
  });

  it('BR-APT-02: rejects a past date with BLOCKED_DATE', async () => {
    const res = await book(booking({ appointmentDate: addDays(clinicToday(), -1) }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BLOCKED_DATE');
  });

  it('TC-APT-004: unknown patient → 404 PATIENT_NOT_FOUND', async () => {
    const res = await book(booking({ patientId: randomUUID() }));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('PATIENT_NOT_FOUND');
  });

  it('unknown or non-doctor doctorId → 404 DOCTOR_NOT_FOUND', async () => {
    const res = await book(booking({ doctorId: randomUUID() }));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('DOCTOR_NOT_FOUND');
  });

  it.each([
    ['before opening', { timeSlot: '07:45' }],
    ['slot would run past closing', { timeSlot: '16:50' }],
    ['at closing time', { timeSlot: '17:00' }],
    ['inside the lunch break', { timeSlot: '13:15' }],
    ['overlapping the start of the break', { timeSlot: '12:50' }],
    ['off a 15-minute boundary', { timeSlot: '09:07' }],
    ['on a Sunday (non-working day)', { appointmentDate: upcoming('SUN') }],
  ])('rejects a slot %s with 400 INVALID_SLOT', async (_label, patch) => {
    const res = await book(booking(patch));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SLOT');
  });

  it('accepts the last slot that ends exactly at closing time', async () => {
    expect((await book(booking({ timeSlot: '16:45' }))).status).toBe(201);
  });

  it('rejects an appointment type that is not in the catalogue', async () => {
    const res = await book(booking({ appointmentType: 'Dental' }));
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('appointmentType');
  });

  it('rejects malformed bodies with VALIDATION_ERROR', async () => {
    const res = await book({ patientId: 'x', appointmentDate: '2027-13-01', timeSlot: '9am', reason: 'x'.repeat(501) });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(
      ['appointmentDate', 'appointmentType', 'doctorId', 'patientId', 'reason', 'timeSlot'],
    );
  });
});

describe('GET /api/appointments (INT-APT-02)', () => {
  async function seed() {
    const otherDoctor = ctx.identityClient.add({ doctorName: 'Dr. Other' });
    // Same patient, same day: confirm past the CMP-APT-002 duplicate warning.
    await book(booking({ timeSlot: '10:00' }));
    await book(booking({ timeSlot: '09:00', confirmDuplicate: true }));
    await book(booking({ appointmentDate: addDays(MONDAY, 1), timeSlot: '09:00' }));
    await book(booking({ doctorId: otherDoctor.doctorId, confirmDuplicate: true }));
    return otherDoctor;
  }

  it('returns one doctor\'s day, ordered by time', async () => {
    await seed();
    const res = await calendar({ doctorId: doctor.doctorId, date: MONDAY });
    expect(res.body.data.map((a) => a.timeSlot)).toEqual(['09:00', '10:00']);
  });

  it('accepts a from/to range of up to 31 days inclusive', async () => {
    await seed();
    const res = await calendar({ doctorId: doctor.doctorId, from: MONDAY, to: addDays(MONDAY, 30) });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
  });

  it('rejects a range longer than 31 days with 400', async () => {
    const res = await calendar({ doctorId: doctor.doctorId, from: MONDAY, to: addDays(MONDAY, 31) });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('to');
  });

  it('rejects to before from, missing dates and unknown statuses', async () => {
    for (const q of [
      { doctorId: doctor.doctorId, from: MONDAY, to: addDays(MONDAY, -1) },
      { doctorId: doctor.doctorId },
      { doctorId: doctor.doctorId, date: MONDAY, status: 'SCHEDULED,LOST' },
    ]) {
      expect((await calendar(q)).status).toBe(400);
    }
  });

  it('requires doctorId for Nurse/Admin/Cashier', async () => {
    const res = await calendar({ date: MONDAY });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('doctorId');
  });

  it('filters by status', async () => {
    await seed();
    await pool.query(`UPDATE appointments SET status = 'CHECKED_IN' WHERE time_slot = '10:00'`);
    const res = await calendar({ doctorId: doctor.doctorId, date: MONDAY, status: 'CHECKED_IN' });
    expect(res.body.data.map((a) => a.timeSlot)).toEqual(['10:00']);
  });

  it('Doctor sees only their own schedule, auto-filled from the JWT', async () => {
    await seed();
    const res = await calendar({ date: MONDAY }, { role: 'DOCTOR', sub: doctor.doctorId });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data.every((a) => a.doctorId === doctor.doctorId)).toBe(true);
  });

  it('Doctor asking for another doctor\'s schedule gets 403', async () => {
    const other = await seed();
    const res = await calendar({ doctorId: other.doctorId, date: MONDAY }, { role: 'DOCTOR', sub: doctor.doctorId });
    expect(res.status).toBe(403);
  });

  it('Cashier receives only appointment date, time, type, and status', async () => {
    await seed();
    const res = await calendar({ doctorId: doctor.doctorId, date: MONDAY }, { role: 'CASHIER' });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    for (const appointment of res.body.data) {
      expect(Object.keys(appointment).sort()).toEqual(['appointmentDate', 'appointmentType', 'status', 'timeSlot']);
    }
    expect(JSON.stringify(res.body)).not.toMatch(/patientId|patientName|reason|doctorId|appointmentId/);
  });

  it.each(['ADMIN', 'LABORATORY', 'PHARMACY'])('%s gets 403', async (role) => {
    expect((await calendar({ doctorId: doctor.doctorId, date: MONDAY }, { role })).status).toBe(403);
  });

  it('Nurse can look up a patient\'s appointments by patientId (check-in screen)', async () => {
    await seed();
    const res = await calendar({ patientId: patient.patientId, date: MONDAY });
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
  });
});
