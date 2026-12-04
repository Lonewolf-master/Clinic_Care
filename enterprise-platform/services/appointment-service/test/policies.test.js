import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { scheduleReminder } from '../src/appointments/policies.js';
import { loadPolicies } from '../src/config.js';
import { clinicInstant } from '../src/time.js';
import { bearer } from './helpers/auth.js';
import { INTERNAL_TOKEN, createTestApp } from './helpers/app.js';
import { addDays, clinicToday, upcoming } from './helpers/dates.js';
import { setupTestDb, truncateAll } from './helpers/db.js';

let pool;
let nurseAuth;
const TODAY = clinicToday();
const MONDAY = upcoming('MON');
const DAY_MS = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  pool = await setupTestDb();
});
afterAll(async () => {
  await pool?.end();
});
beforeEach(async () => {
  await truncateAll(pool);
  nurseAuth = await bearer({ role: 'NURSE' });
});

/** A fresh app with the given policy env, one patient (with phone) and one doctor, plus request helpers. */
async function setup(env = {}) {
  const ctx = createTestApp(pool, { env });
  const patient = ctx.patientClient.add({ patientName: 'Jean Mbah', patientPhone: '+237670000000' });
  const doctor = ctx.identityClient.add({ doctorName: 'Dr. Tabi' });
  const doctorAuth = await bearer({ role: 'DOCTOR', sub: doctor.doctorId });
  const send = (method, path, body = {}, auth = nurseAuth) =>
    request(ctx.app)[method](path).set('Authorization', auth).send(body);
  const s = {
    ctx, patient, doctor, doctorAuth,
    book: (patch = {}) => send('post', '/api/appointments', {
      patientId: patient.patientId, doctorId: doctor.doctorId, appointmentDate: MONDAY, timeSlot: '09:00',
      appointmentType: 'OPD', ...patch,
    }),
    reschedule: (id, body) => send('put', `/api/appointments/${id}/reschedule`, body),
    cancel: (id) => send('put', `/api/appointments/${id}/cancel`, { cancellationReason: 'PATIENT_REQUEST' }),
    noShow: (id) => send('put', `/api/appointments/${id}/no-show`),
    checkIn: (id) => send('put', `/api/appointments/${id}/checkin`),
    call: (qid, auth = doctorAuth) => send('put', `/api/queue/${qid}/call`, {}, auth),
    start: (qid, auth = doctorAuth) => send('put', `/api/queue/${qid}/start`, {}, auth),
    /** Inserts a SCHEDULED appointment directly (bypasses booking rules such as past dates). */
    async seed({ date = TODAY, time = '09:00', patientId = patient.patientId, doctorId = doctor.doctorId } = {}) {
      const { rows: [row] } = await pool.query(
        `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, appointment_type, booked_by)
         VALUES ($1, $2, $3, $4, 'OPD', $5) RETURNING appointment_id`,
        [patientId, doctorId, date, time, randomUUID()],
      );
      return row.appointment_id;
    },
    /** Seeds today's appointment for a new patient and checks it in; returns the queue entry. */
    async queued({ time = '09:00', doctorId = doctor.doctorId } = {}) {
      const p = ctx.patientClient.add({ patientName: 'Ama Fon', patientPhone: '+237670000001' });
      const id = await s.seed({ time, patientId: p.patientId, doctorId });
      const res = await s.checkIn(id);
      expect(res.status).toBe(200);
      return { appointmentId: id, ...res.body.data };
    },
  };
  return s;
}

const reminders = async () => (await pool.query(
  `SELECT status, next_attempt_at, payload FROM outbox_events WHERE event_type = 'appointment.reminder_due' ORDER BY created_at`,
)).rows;

describe('policy configuration (configuration.md §2)', () => {
  it('uses the documented safe defaults', () => {
    expect(loadPolicies({})).toEqual({
      duplicateSameDayMode: 'WARN', queueNumberScope: 'PER_DOCTOR', queueTwoStepCall: false,
      noShowGraceMinutes: 0, enableReminder24h: true, enableQueueCalledSms: false,
    });
  });

  it.each([
    [{ DUPLICATE_SAME_DAY_MODE: 'MAYBE' }, /DUPLICATE_SAME_DAY_MODE must be one of WARN, BLOCK/],
    [{ QUEUE_NUMBER_SCOPE: 'PER_DEPARTMENT' }, /departments are not defined/],
    [{ QUEUE_TWO_STEP_CALL: 'yes' }, /must be true or false/],
    [{ NOSHOW_GRACE_MINUTES: '-5' }, /whole number/],
    [{ WALKIN_CREATE_APPOINTMENT: 'false' }, /OD-M2-05/],
    [{ OFFLINE_QUEUE_WRITES_ENABLED: 'true' }, /OD-M2-08/],
  ])('refuses %o at startup', (env, message) => {
    expect(() => loadPolicies(env)).toThrow(message);
  });
});

describe('same-day duplicate (CMP-APT-002, DUPLICATE_SAME_DAY_MODE)', () => {
  it('WARN: 409 with the existing ids, then books when confirmed and audits the override', async () => {
    const { book } = await setup();
    const first = await book();
    const warned = await book({ timeSlot: '11:00' });
    expect(warned.status).toBe(409);
    expect(warned.body.error).toMatchObject({
      code: 'DUPLICATE_PATIENT_APPOINTMENT',
      details: { existingAppointmentIds: [first.body.data.appointmentId], overridable: true },
    });
    expect(Number((await pool.query('SELECT count(*) FROM appointments')).rows[0].count)).toBe(1);

    const confirmed = await book({ timeSlot: '11:00', confirmDuplicate: true });
    expect(confirmed.status).toBe(201);
    const { rows: [log] } = await pool.query(
      `SELECT details FROM audit_logs WHERE entity_id = $1 AND action = 'BOOKED'`, [confirmed.body.data.appointmentId],
    );
    expect(log.details).toMatchObject({ duplicateConfirmed: true, existingAppointmentIds: [first.body.data.appointmentId] });
  });

  it('BLOCK: 409 even when confirmed', async () => {
    const { book } = await setup({ DUPLICATE_SAME_DAY_MODE: 'BLOCK' });
    await book();
    const res = await book({ timeSlot: '11:00', confirmDuplicate: true });
    expect(res.status).toBe(409);
    expect(res.body.error.details.overridable).toBe(false);
  });

  it('ignores cancelled appointments and other days', async () => {
    const { book } = await setup();
    const first = await book();
    await pool.query(`UPDATE appointments SET status = 'CANCELLED', cancellation_reason = 'PATIENT_REQUEST' WHERE appointment_id = $1`, [first.body.data.appointmentId]);
    expect((await book({ timeSlot: '11:00' })).status).toBe(201);
    expect((await book({ appointmentDate: addDays(MONDAY, 1) })).status).toBe(201);
  });

  it('rejects a non-boolean confirmDuplicate', async () => {
    const { book } = await setup();
    const res = await book({ confirmDuplicate: 'yes' });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'confirmDuplicate' })]);
  });

  it('reports a slot clash before the duplicate warning', async () => {
    const { book } = await setup();
    await book();
    expect((await book()).body.error.code).toBe('SLOT_UNAVAILABLE');
  });

  it('lets only one of two simultaneous unconfirmed bookings for the same patient through', async () => {
    const { book } = await setup();
    const results = await Promise.all([book({ timeSlot: '09:00' }), book({ timeSlot: '10:00' })]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('applies to the new date on reschedule, but not to the appointment being moved', async () => {
    const { book, reschedule } = await setup();
    await book();
    const other = await book({ appointmentDate: addDays(MONDAY, 1) });
    const id = other.body.data.appointmentId;
    expect((await reschedule(id, { appointmentDate: MONDAY, timeSlot: '11:00' })).status).toBe(409);
    expect((await reschedule(id, { appointmentDate: MONDAY, timeSlot: '11:00', confirmDuplicate: true })).status).toBe(200);
    // Moving within its own day never counts itself.
    expect((await reschedule(id, { appointmentDate: MONDAY, timeSlot: '12:00', confirmDuplicate: true })).status).toBe(200);
  });
});

describe('24h reminder (FR-APT-10, ENABLE_REMINDER_24H)', () => {
  it('holds appointment.reminder_due in the outbox until 24h before the slot', async () => {
    const { book, ctx } = await setup();
    const res = await book({ timeSlot: '09:00' });
    const [r] = await reminders();
    expect(r.status).toBe('PENDING');
    expect(r.next_attempt_at.getTime()).toBe(clinicInstant(MONDAY, '09:00', 'Africa/Douala').getTime() - DAY_MS);
    expect(r.payload).toEqual({
      appointmentId: res.body.data.appointmentId, patientId: expect.any(String), patientName: 'Jean Mbah',
      patientPhone: '+237670000000', doctorName: 'Dr. Tabi', appointmentDate: MONDAY, timeSlot: '09:00',
      clinicName: expect.any(String), clinicPhone: '+237233000000',
    });

    await ctx.outbox.drain(); // not due yet
    expect(ctx.eventBus.ofTopic('appointment.reminder_due')).toHaveLength(0);
    await pool.query(`UPDATE outbox_events SET next_attempt_at = NOW() WHERE event_type = 'appointment.reminder_due'`);
    await ctx.outbox.drain();
    expect(ctx.eventBus.ofTopic('appointment.reminder_due')).toHaveLength(1);
  });

  it('is replaced on reschedule and withdrawn on cancel', async () => {
    const { book, reschedule, cancel } = await setup();
    const id = (await book()).body.data.appointmentId;
    await reschedule(id, { appointmentDate: addDays(MONDAY, 1), timeSlot: '10:00' });
    let rows = await reminders();
    expect(rows.map((r) => [r.status, r.payload.appointmentDate])).toEqual([
      ['SUPERSEDED', MONDAY], ['PENDING', addDays(MONDAY, 1)],
    ]);
    await cancel(id);
    rows = await reminders();
    expect(rows.every((r) => r.status === 'SUPERSEDED')).toBe(true);
  });

  it('is not queued when disabled, when the slot is under 24h away, or with no phone', async () => {
    const off = await setup({ ENABLE_REMINDER_24H: 'false' });
    expect((await off.book()).status).toBe(201);
    expect(await reminders()).toHaveLength(0);

    const soon = await setup();
    const slot = clinicInstant(MONDAY, '09:00', 'Africa/Douala').getTime();
    const args = {
      appointment: { appointmentId: randomUUID(), patientId: soon.patient.patientId, appointmentDate: MONDAY, timeSlot: '09:00' },
      patient: soon.patient, doctor: soon.doctor, config: soon.ctx.config,
    };
    expect(await scheduleReminder(pool, { ...args, now: new Date(slot - DAY_MS + 60_000) })).toBe(false); // 23h59 before
    expect(await reminders()).toHaveLength(0);
    expect(await scheduleReminder(pool, { ...args, now: new Date(slot - DAY_MS - 60_000) })).toBe(true);

    await truncateAll(pool);
    const noPhone = await setup();
    const p = noPhone.ctx.patientClient.add({ patientName: 'No Phone', patientPhone: null });
    expect((await noPhone.book({ patientId: p.patientId })).status).toBe(201);
    expect(await reminders()).toHaveLength(0);
  });
});

describe('no-show grace period (BR-APT-07, NOSHOW_GRACE_MINUTES)', () => {
  const clinicTimeAgo = (minutes) => {
    const d = new Date(Date.now() - minutes * 60_000);
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Douala', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(d).reduce((o, x) => ({ ...o, [x.type]: x.value }), {});
    return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
  };

  it('refuses until the slot plus the grace period has passed', async () => {
    const s = await setup({ NOSHOW_GRACE_MINUTES: '30' });
    const tenAgo = clinicTimeAgo(10);
    const recent = await s.seed(tenAgo);
    const res = await s.noShow(recent);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'APPOINTMENT_IN_FUTURE', message: expect.stringMatching(/30-minute grace/) });

    const hourAgo = clinicTimeAgo(60);
    const old = await s.seed({ ...hourAgo, patientId: randomUUID() });
    expect((await s.noShow(old)).status).toBe(200);
  });

  it('withdraws the pending reminder', async () => {
    const s = await setup();
    const id = (await s.book()).body.data.appointmentId;
    await pool.query(`UPDATE appointments SET appointment_date = $2 WHERE appointment_id = $1`, [id, addDays(TODAY, -1)]);
    expect((await s.noShow(id)).status).toBe(200);
    expect((await reminders()).map((r) => r.status)).toEqual(['SUPERSEDED']);
  });
});

describe('queue number scope (CMP-APT-006, QUEUE_NUMBER_SCOPE)', () => {
  it('PER_DOCTOR numbers each doctor from 1; CLINIC_WIDE shares one daily sequence', async () => {
    let s = await setup();
    let other = s.ctx.identityClient.add({ doctorName: 'Dr. Other' });
    expect((await s.queued()).queueNumber).toBe(1);
    expect((await s.queued({ doctorId: other.doctorId, time: '09:30' })).queueNumber).toBe(1);

    await truncateAll(pool);
    s = await setup({ QUEUE_NUMBER_SCOPE: 'CLINIC_WIDE' });
    other = s.ctx.identityClient.add({ doctorName: 'Dr. Other' });
    const numbers = await Promise.all([
      s.queued({ time: '09:00' }), s.queued({ time: '09:15' }),
      s.queued({ doctorId: other.doctorId, time: '09:00' }), s.queued({ doctorId: other.doctorId, time: '09:15' }),
    ]);
    expect(numbers.map((n) => n.queueNumber).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('two-step call (OD-M2-06, QUEUE_TWO_STEP_CALL)', () => {
  it('is off by default: call starts the consultation and /start is 404', async () => {
    const s = await setup();
    const q = await s.queued();
    expect((await s.call(q.queueEntryId)).body.data.status).toBe('IN_PROGRESS');
    expect((await s.start(q.queueEntryId)).status).toBe(404);
  });

  it('WAITING → CALLED → IN_PROGRESS, with appointment.started only at start', async () => {
    const s = await setup({ QUEUE_TWO_STEP_CALL: 'true' });
    const q = await s.queued();
    const called = await s.call(q.queueEntryId);
    expect(called.body.data).toMatchObject({ status: 'CALLED', calledAt: expect.any(String) });
    const { rows: [appt] } = await pool.query('SELECT status FROM appointments WHERE appointment_id = $1', [q.appointmentId]);
    expect(appt.status).toBe('CHECKED_IN');

    const again = await s.call(q.queueEntryId);
    expect(again.body.error).toMatchObject({
      code: 'INVALID_STATUS_TRANSITION', details: { currentStatus: 'CALLED', allowedNextStatuses: ['IN_PROGRESS'] },
    });

    await s.ctx.outbox.drain();
    expect(s.ctx.eventBus.ofTopic('appointment.started')).toHaveLength(0);

    const started = await s.start(q.queueEntryId);
    expect(started.body.data).toMatchObject({ status: 'IN_PROGRESS', consultationStartedAt: expect.any(String) });
    await s.ctx.outbox.drain();
    expect(s.ctx.eventBus.ofTopic('appointment.started')).toHaveLength(1);
  });

  it('start keeps one consultation per doctor (BR-APT-04) and only the owning doctor may start', async () => {
    const s = await setup({ QUEUE_TWO_STEP_CALL: 'true' });
    const a = await s.queued({ time: '09:00' });
    const b = await s.queued({ time: '09:15' });
    await s.call(a.queueEntryId);
    await s.call(b.queueEntryId);
    expect((await s.start(a.queueEntryId)).status).toBe(200);
    expect((await s.start(b.queueEntryId)).body.error.code).toBe('ANOTHER_IN_PROGRESS');
    const stranger = await bearer({ role: 'DOCTOR', sub: randomUUID() });
    expect((await s.start(b.queueEntryId, stranger)).status).toBe(403);
  });

  it('refuses to cancel the appointment of a called patient', async () => {
    const s = await setup({ QUEUE_TWO_STEP_CALL: 'true' });
    const q = await s.queued();
    await s.call(q.queueEntryId);
    const res = await s.cancel(q.appointmentId);
    expect(res.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('completes with duration measured from the start step', async () => {
    const s = await setup({ QUEUE_TWO_STEP_CALL: 'true' });
    const q = await s.queued();
    await s.call(q.queueEntryId);
    await s.start(q.queueEntryId);
    await pool.query(
      `UPDATE queue_entries SET called_at = NOW() - interval '20 minutes', consultation_started_at = NOW() - interval '10 minutes'
        WHERE queue_entry_id = $1`, [q.queueEntryId],
    );
    await request(s.ctx.app).post('/internal/events/encounter-finalised').set('X-Internal-Token', INTERNAL_TOKEN)
      .send({ appointmentId: q.appointmentId, encounterId: 'enc-1', finalisedAt: new Date().toISOString() });
    await s.ctx.outbox.drain();
    const [event] = s.ctx.eventBus.ofTopic('appointment.completed');
    expect(event.duration).toBeCloseTo(600, -1);
  });
});

describe('queue.called SMS event (FR-APT-11, ENABLE_QUEUE_CALLED_SMS)', () => {
  it('is off by default', async () => {
    const s = await setup();
    await s.call((await s.queued()).queueEntryId);
    await s.ctx.outbox.drain();
    expect(s.ctx.eventBus.ofTopic('queue.called')).toHaveLength(0);
  });

  it('sends the ticket number and contact fields only', async () => {
    const s = await setup({ ENABLE_QUEUE_CALLED_SMS: 'true' });
    const q = await s.queued();
    await s.call(q.queueEntryId);
    await s.ctx.outbox.drain();
    expect(s.ctx.eventBus.ofTopic('queue.called')).toEqual([{
      queueEntryId: q.queueEntryId, appointmentId: q.appointmentId, patientId: expect.any(String), queueNumber: 1,
      patientName: 'Ama Fon', patientPhone: '+237670000001', doctorName: 'Dr. Tabi',
      clinicName: expect.any(String), clinicPhone: '+237233000000',
    }]);
  });
});
