import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createPool } from '../src/db/pool.js';
import { migrate } from '../src/db/migrate.js';
import { bearer } from './helpers/auth.js';
import { createTestApp } from './helpers/app.js';
import { addDays, clinicToday, upcoming } from './helpers/dates.js';
import { TEST_DATABASE_URL, setupTestDb, truncateAll } from './helpers/db.js';

let pool;
let ctx;
let patient;
let doctor;
let nurseId;
let nurseAuth;
const MONDAY = upcoming('MON');
const TUESDAY = upcoming('TUE');
const TODAY = clinicToday();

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
  patient = ctx.patientClient.add({ patientName: 'Ngwa Miracleanne Fomunyam', patientPhone: '+237670000000' });
  doctor = ctx.identityClient.add({ doctorName: 'Dr. Tabi' });
  nurseId = randomUUID();
  nurseAuth = await bearer({ role: 'NURSE', sub: nurseId });
});

const settle = () => ctx.outbox.drain();

const book = (patch = {}) => request(ctx.app).post('/api/appointments').set('Authorization', nurseAuth).send({
  patientId: patient.patientId, doctorId: doctor.doctorId, appointmentDate: MONDAY, timeSlot: '09:00',
  appointmentType: 'OPD', reason: 'Persistent cough', confirmDuplicate: true, ...patch,
});
// confirmDuplicate: these tests move one patient's appointments around a single day (CMP-APT-002 is tested in policies.test.js).
const reschedule = (id, body, auth = nurseAuth) =>
  request(ctx.app).put(`/api/appointments/${id}/reschedule`).set('Authorization', auth).send({ confirmDuplicate: true, ...body });
const history = (id, auth = nurseAuth) =>
  request(ctx.app).get(`/api/appointments/${id}/history`).set('Authorization', auth);
const cancelEntry = (qid, auth = nurseAuth) =>
  request(ctx.app).put(`/api/queue/${qid}/cancel`).set('Authorization', auth).send({});

async function bookedId(patch) {
  const res = await book(patch);
  expect(res.status).toBe(201);
  return res.body.data.appointmentId;
}

describe('PUT /api/appointments/{id}/reschedule (CMP-APT-003)', () => {
  it('moves the appointment, keeps the old slot in history and audit, and emits appointment.rescheduled', async () => {
    const id = await bookedId();
    const res = await reschedule(id, { appointmentDate: TUESDAY, timeSlot: '10:30', reason: 'Patient travelling' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      appointmentId: id, status: 'SCHEDULED', appointmentDate: TUESDAY, timeSlot: '10:30',
      previousAppointmentDate: MONDAY, previousTimeSlot: '09:00', rescheduledAt: expect.any(String),
    });

    const { rows: [h] } = await pool.query(
      `SELECT * FROM appointment_history WHERE appointment_id = $1 AND change_type = 'RESCHEDULED'`, [id],
    );
    expect(h).toMatchObject({
      old_appointment_date: MONDAY, old_time_slot: '09:00:00', new_appointment_date: TUESDAY, new_time_slot: '10:30:00',
      reason: 'Patient travelling', changed_by: nurseId,
    });
    const { rows: [a] } = await pool.query(
      `SELECT * FROM audit_logs WHERE entity_id = $1 AND action = 'RESCHEDULED'`, [id],
    );
    expect(a).toMatchObject({ actor_id: nurseId, actor_role: 'NURSE' });

    await settle();
    const [event] = ctx.eventBus.ofTopic('appointment.rescheduled');
    expect(event).toMatchObject({
      appointmentId: id, appointmentDate: TUESDAY, timeSlot: '10:30', oldAppointmentDate: MONDAY, oldTimeSlot: '09:00',
    });
    // SRS-SEC-13 / BR-APT-08: no visit reason and no reschedule note in the SMS payload.
    expect(JSON.stringify(event)).not.toMatch(/cough|travelling/i);
  });

  it('frees the old slot and blocks the new one (SPEC BR-APT-01)', async () => {
    const id = await bookedId();
    expect((await reschedule(id, { appointmentDate: MONDAY, timeSlot: '10:00' })).status).toBe(200);
    expect((await book({ timeSlot: '09:00' })).status).toBe(201);
    const clash = await book({ timeSlot: '10:00' });
    expect(clash.status).toBe(400);
    expect(clash.body.error.code).toBe('SLOT_UNAVAILABLE');
  });

  it('rejects a slot the doctor already has with 400 SLOT_UNAVAILABLE and changes nothing', async () => {
    const id = await bookedId({ timeSlot: '09:00' });
    await bookedId({ timeSlot: '09:30' });
    const res = await reschedule(id, { appointmentDate: MONDAY, timeSlot: '09:30' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SLOT_UNAVAILABLE');
    const { rows: [row] } = await pool.query('SELECT time_slot FROM appointments WHERE appointment_id = $1', [id]);
    expect(row.time_slot).toBe('09:00:00');
    const { rows } = await pool.query(`SELECT 1 FROM appointment_history WHERE change_type = 'RESCHEDULED'`);
    expect(rows).toHaveLength(0);
  });

  it('only one of two concurrent reschedules into the same slot succeeds', async () => {
    const a = await bookedId({ timeSlot: '09:00' });
    const b = await bookedId({ timeSlot: '09:15' });
    const results = await Promise.all([
      reschedule(a, { appointmentDate: TUESDAY, timeSlot: '11:00' }),
      reschedule(b, { appointmentDate: TUESDAY, timeSlot: '11:00' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
  });

  it('applies the booking date and slot rules (CMP-APT-002)', async () => {
    const id = await bookedId();
    const past = await reschedule(id, { appointmentDate: addDays(TODAY, -1), timeSlot: '09:00' });
    expect(past.body.error.code).toBe('BLOCKED_DATE');
    const lunch = await reschedule(id, { appointmentDate: TUESDAY, timeSlot: '13:15' });
    expect(lunch.body.error.code).toBe('INVALID_SLOT');
    const sunday = await reschedule(id, { appointmentDate: upcoming('SUN'), timeSlot: '09:00' });
    expect(sunday.body.error.code).toBe('INVALID_SLOT');
  });

  it('validates the body and refuses the same slot', async () => {
    const id = await bookedId();
    const bad = await reschedule(id, { appointmentDate: 'tomorrow', timeSlot: '9am', reason: 'x'.repeat(501) });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details.map((d) => d.field).sort()).toEqual(['appointmentDate', 'reason', 'timeSlot']);
    const same = await reschedule(id, { appointmentDate: MONDAY, timeSlot: '09:00' });
    expect(same.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('only SCHEDULED appointments can be rescheduled', async () => {
    const id = await bookedId();
    await request(ctx.app).put(`/api/appointments/${id}/cancel`).set('Authorization', nurseAuth)
      .send({ cancellationReason: 'PATIENT_REQUEST' });
    const res = await reschedule(id, { appointmentDate: TUESDAY, timeSlot: '09:00' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('returns 404 for unknown ids and 403 for roles without MODIFY_APPOINTMENT', async () => {
    expect((await reschedule(randomUUID(), { appointmentDate: TUESDAY, timeSlot: '09:00' })).status).toBe(404);
    const id = await bookedId();
    for (const role of ['DOCTOR', 'CASHIER', 'LABORATORY']) {
      const res = await reschedule(id, { appointmentDate: TUESDAY, timeSlot: '09:00' }, await bearer({ role }));
      expect(res.status).toBe(403);
    }
  });
});

describe('GET /api/appointments/{id}/history (CMP-APT-003, OD-M2-17)', () => {
  it('lists BOOKED, RESCHEDULED and CANCELLED in order', async () => {
    const id = await bookedId();
    await reschedule(id, { appointmentDate: TUESDAY, timeSlot: '10:00' });
    await request(ctx.app).put(`/api/appointments/${id}/cancel`).set('Authorization', nurseAuth)
      .send({ cancellationReason: 'DOCTOR_UNAVAILABLE' });

    const res = await history(id);
    expect(res.status).toBe(200);
    expect(res.body.data.map((h) => h.changeType)).toEqual(['BOOKED', 'RESCHEDULED', 'CANCELLED']);
    expect(res.body.data[1]).toMatchObject({
      oldAppointmentDate: MONDAY, oldTimeSlot: '09:00', newAppointmentDate: TUESDAY, newTimeSlot: '10:00', changedBy: nurseId,
    });
    expect(res.body.data[2].reason).toBe('DOCTOR_UNAVAILABLE');
  });

  it('lets the assigned doctor read it but not another doctor; Cashier gets 403', async () => {
    const id = await bookedId();
    expect((await history(id, await bearer({ role: 'DOCTOR', sub: doctor.doctorId }))).status).toBe(200);
    const other = await history(id, await bearer({ role: 'DOCTOR', sub: randomUUID() }));
    expect(other.status).toBe(403);
    expect((await history(id, await bearer({ role: 'CASHIER' }))).status).toBe(403);
  });

  it('returns 404 for an unknown appointment', async () => {
    expect((await history(randomUUID())).status).toBe(404);
    expect((await history('not-a-uuid')).status).toBe(404);
  });
});

describe('PUT /api/queue/{id}/cancel (CMP-APT-010) and queue numbers (CMP-APT-006)', () => {
  async function checkedIn(time) {
    const p = ctx.patientClient.add({ patientName: 'Awa Bih' });
    const { rows: [row] } = await pool.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, appointment_type, status, booked_by)
       VALUES ($1, $2, $3, $4, 'OPD', 'SCHEDULED', $5) RETURNING appointment_id`,
      [p.patientId, doctor.doctorId, TODAY, time, nurseId],
    );
    const res = await request(ctx.app).put(`/api/appointments/${row.appointment_id}/checkin`)
      .set('Authorization', nurseAuth).send({});
    expect(res.status).toBe(200);
    return res.body.data;
  }
  const entries = async () => (await pool.query(
    `SELECT queue_number, position, status FROM queue_entries WHERE doctor_id = $1 ORDER BY queue_number`,
    [doctor.doctorId],
  )).rows;

  it('TC-APT-018: cancelling #2 of [1,2,3] resequences positions but keeps ticket numbers', async () => {
    const [, second] = [await checkedIn('08:00'), await checkedIn('08:15'), await checkedIn('08:30')];
    const res = await cancelEntry(second.queueEntryId);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      queueEntryId: second.queueEntryId, status: 'CANCELLED', appointmentId: second.appointmentId,
      queueNumber: 2, cancelledAt: expect.any(String),
    });
    expect(await entries()).toEqual([
      { queue_number: 1, position: 1, status: 'WAITING' },
      { queue_number: 2, position: 2, status: 'CANCELLED' },
      { queue_number: 3, position: 2, status: 'WAITING' },
    ]);
    // The live queue no longer shows it.
    const q = await request(ctx.app).get('/api/queue').query({ doctorId: doctor.doctorId }).set('Authorization', nurseAuth);
    expect(q.body.data.map((e) => e.queueNumber)).toEqual([1, 3]);
  });

  it('never reuses a ticket number after a cancellation', async () => {
    await checkedIn('08:00');
    const second = await checkedIn('08:15');
    await cancelEntry(second.queueEntryId);
    const third = await checkedIn('08:30');
    expect(third).toMatchObject({ queueNumber: 3, queuePosition: 2 });
  });

  it('gives distinct ticket numbers to concurrent check-ins', async () => {
    const results = await Promise.all(['08:00', '08:15', '08:30', '08:45'].map(checkedIn));
    expect(results.map((r) => r.queueNumber).sort()).toEqual([1, 2, 3, 4]);
  });

  it('leaves the linked appointment unchanged and writes a QUEUE_CANCELLED audit row', async () => {
    const e = await checkedIn('08:00');
    await cancelEntry(e.queueEntryId);
    const { rows: [appt] } = await pool.query('SELECT status FROM appointments WHERE appointment_id = $1', [e.appointmentId]);
    expect(appt.status).toBe('CHECKED_IN');
    const { rows: [a] } = await pool.query(
      `SELECT * FROM audit_logs WHERE entity_id = $1 AND action = 'QUEUE_CANCELLED'`, [e.queueEntryId],
    );
    expect(a).toMatchObject({ actor_id: nurseId, actor_role: 'NURSE' });
  });

  it('only WAITING entries can be cancelled', async () => {
    const e = await checkedIn('08:00');
    await cancelEntry(e.queueEntryId);
    const again = await cancelEntry(e.queueEntryId);
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('is Nurse-only (no Admin override per approved OD-M2-18) and 404s unknown entries', async () => {
    const e = await checkedIn('08:00');
    for (const role of ['DOCTOR', 'ADMIN', 'CASHIER']) {
      expect((await cancelEntry(e.queueEntryId, await bearer({ role }))).status).toBe(403);
    }
    expect((await cancelEntry(randomUUID())).status).toBe(404);
  });
});

describe('audit context (SRS-INT-24)', () => {
  it('stores the caller role and the gateway correlation id', async () => {
    const res = await book().set('X-Correlation-ID', 'corr-123');
    expect(res.headers['x-correlation-id']).toBe('corr-123');
    const { rows: [a] } = await pool.query(
      `SELECT * FROM audit_logs WHERE entity_id = $1 AND action = 'BOOKED'`, [res.body.data.appointmentId],
    );
    expect(a).toMatchObject({ actor_id: expect.any(String), actor_role: 'NURSE', correlation_id: 'corr-123' });
  });
});

describe('migration 003 on existing data', () => {
  const SCHEMA = 'appointment_svc_mig003_test';
  let legacy;

  beforeAll(async () => {
    const admin = createPool({ databaseUrl: TEST_DATABASE_URL, dbSchema: 'public' });
    await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await admin.end();
    legacy = createPool({ databaseUrl: TEST_DATABASE_URL, dbSchema: SCHEMA });
    await migrate(legacy, { dbSchema: SCHEMA, until: '002_seed_default_schedule_config.sql' });
  });
  afterAll(async () => {
    await legacy?.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await legacy?.end();
  });

  it('backfills patient_id and arrival-ordered queue_number, then enforces them', async () => {
    const docId = randomUUID();
    const make = async (time, pos, checkedInAt) => {
      const pid = randomUUID();
      const { rows: [a] } = await legacy.query(
        `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, appointment_type, status, booked_by)
         VALUES ($1, $2, '2027-03-01', $3, 'OPD', 'CHECKED_IN', $4) RETURNING appointment_id`,
        [pid, docId, time, randomUUID()],
      );
      await legacy.query(
        `INSERT INTO queue_entries (appointment_id, doctor_id, queue_date, position, checked_in_at)
         VALUES ($1, $2, '2027-03-01', $3, $4)`,
        [a.appointment_id, docId, pos, checkedInAt],
      );
      return pid;
    };
    // Arrival order differs from current position (as after an old resequence).
    const p1 = await make('09:00', 2, '2027-03-01T08:00:00Z');
    const p2 = await make('09:15', 1, '2027-03-01T08:30:00Z');

    expect(await migrate(legacy, { dbSchema: SCHEMA, until: '003_history_queue_number_audit_context.sql' }))
      .toEqual(['003_history_queue_number_audit_context.sql']);

    const { rows } = await legacy.query('SELECT patient_id, queue_number, created_by FROM queue_entries ORDER BY queue_number');
    expect(rows).toEqual([
      { patient_id: p1, queue_number: 1, created_by: null },
      { patient_id: p2, queue_number: 2, created_by: null },
    ]);
    await expect(legacy.query(
      `UPDATE queue_entries SET queue_number = 1 WHERE patient_id = $1`, [p2],
    )).rejects.toMatchObject({ code: '23505' });
  });
});
