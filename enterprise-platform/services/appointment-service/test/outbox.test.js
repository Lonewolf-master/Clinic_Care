import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryEventBus } from '../src/events/event-bus.js';
import { OutboxDispatcher, enqueueEvent } from '../src/events/outbox.js';
import { bearer } from './helpers/auth.js';
import { INTERNAL_TOKEN, createTestApp } from './helpers/app.js';
import { clinicToday, upcoming } from './helpers/dates.js';
import { setupTestDb, truncateAll } from './helpers/db.js';

let pool;
let ctx;
let patient;
let doctor;
let nurseAuth;
const MONDAY = upcoming('MON');
const TODAY = clinicToday();
const quiet = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });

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
  patient = ctx.patientClient.add({ patientName: 'Jean Mbah', patientPhone: '+237670000000' });
  doctor = ctx.identityClient.add({ doctorName: 'Dr. Tabi' });
  nurseAuth = await bearer({ role: 'NURSE' });
});

const book = (patch = {}) => request(ctx.app).post('/api/appointments').set('Authorization', nurseAuth).send({
  patientId: patient.patientId, doctorId: doctor.doctorId, appointmentDate: MONDAY, timeSlot: '09:00',
  appointmentType: 'OPD', ...patch,
});
/** Queues an event directly, so only the dispatcher under test (not the app's own) sees it. */
const enqueue = () => enqueueEvent(pool, { topic: 'appointment.booked', payload: { appointmentId: randomUUID() } });
const outboxRows = async () => (await pool.query('SELECT * FROM outbox_events ORDER BY created_at')).rows;

/** A bus whose answers are scripted per call; records what it was sent. */
function scriptedBus(...answers) {
  const sent = [];
  return {
    sent,
    async send(event) {
      sent.push(event);
      const next = answers.length > 1 ? answers.shift() : answers[0];
      if (next instanceof Error) throw next;
      return next;
    },
  };
}

describe('transactional outbox (SRS-INT-25..29, AGENTS.md §8.9)', () => {
  it('writes the event in the booking transaction and publishes the documented envelope', async () => {
    const res = await book().set('X-Correlation-ID', 'corr-outbox-1');
    const row = (await outboxRows()).find((r) => r.event_type === 'appointment.booked');
    expect(row).toMatchObject({ correlation_id: 'corr-outbox-1' });

    await ctx.outbox.drain();
    expect(ctx.eventBus.events.filter((e) => e.eventType === 'appointment.booked')).toEqual([{
      eventId: row.outbox_id,
      eventType: 'appointment.booked',
      eventVersion: '1.0',
      topic: 'appointment.booked',
      source: 'appointment-svc',
      occurredAt: row.created_at.toISOString(),
      correlationId: 'corr-outbox-1',
      payload: expect.objectContaining({ appointmentId: res.body.data.appointmentId }),
    }]);
    const after = (await outboxRows()).find((r) => r.outbox_id === row.outbox_id);
    expect(after).toMatchObject({ status: 'PUBLISHED', published_at: expect.any(Date) });
  });

  it('leaves no event behind when the change is rolled back', async () => {
    await book();
    const clash = await book();
    expect(clash.body.error.code).toBe('SLOT_UNAVAILABLE');
    const { rows } = await pool.query(`SELECT 1 FROM outbox_events WHERE event_type = 'appointment.booked'`);
    expect(rows).toHaveLength(1);
  });

  it('queues nothing for a patient with no phone (CONS BR-APT-04)', async () => {
    patient = ctx.patientClient.add({ patientName: 'No Phone', patientPhone: null });
    expect((await book()).status).toBe(201);
    expect(await outboxRows()).toHaveLength(0);
  });

  it('retries a failed delivery later, then publishes it', async () => {
    await enqueue();
    const bus = scriptedBus({ delivered: false, reason: 'DELIVERY_FAILED', error: 'HTTP 503' }, { delivered: true });
    const dispatcher = new OutboxDispatcher({ pool, eventBus: bus, logger: quiet(), baseDelayMs: 60_000 });

    await dispatcher.drain();
    let [row] = await outboxRows();
    expect(row).toMatchObject({ status: 'PENDING', retry_count: 1, last_error: 'HTTP 503' });
    expect(row.next_attempt_at.getTime()).toBeGreaterThan(Date.now() + 25_000); // ≥ 50% of 60 s

    await dispatcher.drain(); // not due yet: nothing is sent
    expect(bus.sent).toHaveLength(1);

    await pool.query('UPDATE outbox_events SET next_attempt_at = NOW()');
    await dispatcher.drain();
    [row] = await outboxRows();
    expect(row).toMatchObject({ status: 'PUBLISHED', retry_count: 1, last_error: null });
    expect(bus.sent.map((e) => e.eventId)).toEqual([row.outbox_id, row.outbox_id]); // same eventId on retry
  });

  it('dead-letters after maxAttempts and raises an alert log', async () => {
    await enqueue();
    const logger = quiet();
    const dispatcher = new OutboxDispatcher({
      pool, eventBus: scriptedBus(new Error('ECONNREFUSED')), logger, maxAttempts: 2, baseDelayMs: 1,
    });
    await dispatcher.drain();
    await pool.query('UPDATE outbox_events SET next_attempt_at = NOW()');
    await dispatcher.drain();

    const [row] = await outboxRows();
    expect(row).toMatchObject({ status: 'DEAD_LETTER', retry_count: 2, last_error: 'ECONNREFUSED' });
    expect(logger.error).toHaveBeenCalledWith(expect.stringMatching(/ALERT dead-lettered appointment\.booked/));
  });

  it('parks events with no consumer configured as UNROUTED instead of retrying', async () => {
    await enqueue();
    const dispatcher = new OutboxDispatcher({
      pool, eventBus: scriptedBus({ delivered: false, reason: 'NO_CONSUMER_URL' }), logger: quiet(),
    });
    await dispatcher.drain();
    const [row] = await outboxRows();
    expect(row).toMatchObject({ status: 'UNROUTED', retry_count: 0, last_error: 'NO_CONSUMER_URL' });
  });

  it('two dispatchers running at once deliver every row exactly once', async () => {
    await Promise.all(Array.from({ length: 30 }, (_, i) =>
      pool.query('BEGIN').then(() => enqueueEvent(pool, { topic: 'appointment.checked_in', payload: { i } }))
        .finally(() => pool.query('COMMIT'))));
    const bus = new InMemoryEventBus();
    const a = new OutboxDispatcher({ pool, eventBus: bus, logger: quiet(), batchSize: 5 });
    const b = new OutboxDispatcher({ pool, eventBus: bus, logger: quiet(), batchSize: 5 });
    await Promise.all([a.drain(), b.drain()]);

    const ids = bus.events.map((e) => e.eventId);
    expect(ids).toHaveLength(30);
    expect(new Set(ids).size).toBe(30);
    const { rows: [{ count }] } = await pool.query(`SELECT count(*) FROM outbox_events WHERE status = 'PUBLISHED'`);
    expect(Number(count)).toBe(30);
  });

  it('backs off exponentially with jitter and a cap', () => {
    const d = new OutboxDispatcher({ pool, eventBus: {}, baseDelayMs: 1000, maxDelayMs: 10_000, random: () => 1 });
    expect([1, 2, 3, 4, 5, 6].map((n) => d.backoffMs(n))).toEqual([1000, 2000, 4000, 8000, 10_000, 10_000]);
    const low = new OutboxDispatcher({ pool, eventBus: {}, baseDelayMs: 1000, random: () => 0 });
    expect(low.backoffMs(1)).toBe(500);
  });
});

describe('encounter.finalised inbox (SRS-INT-28)', () => {
  async function inProgress() {
    const { rows: [row] } = await pool.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, appointment_type, status, booked_by)
       VALUES ($1, $2, $3, '08:00', 'OPD', 'SCHEDULED', $4) RETURNING appointment_id`,
      [patient.patientId, doctor.doctorId, TODAY, randomUUID()],
    );
    const id = row.appointment_id;
    const ci = await request(ctx.app).put(`/api/appointments/${id}/checkin`).set('Authorization', nurseAuth).send({});
    await request(ctx.app).put(`/api/queue/${ci.body.data.queueEntryId}/call`)
      .set('Authorization', await bearer({ role: 'DOCTOR', sub: doctor.doctorId })).send({});
    await ctx.outbox.drain();
    ctx.eventBus.events.length = 0;
    return id;
  }
  const envelope = (eventId, appointmentId) => ({
    eventId, eventType: 'encounter.finalised', eventVersion: '1.0', source: 'clinical-svc',
    occurredAt: new Date().toISOString(),
    payload: { appointmentId, encounterId: 'enc-1', finalisedAt: new Date().toISOString() },
  });
  const deliver = (body) => request(ctx.app).post('/internal/events').set('X-Internal-Token', INTERNAL_TOKEN).send(body);

  it('applies one eventId once and emits appointment.completed once', async () => {
    const id = await inProgress();
    const eventId = randomUUID();
    const first = await deliver(envelope(eventId, id));
    const again = await deliver(envelope(eventId, id));
    expect(first.body.data).toMatchObject({ status: 'COMPLETED' });
    expect(again.body.data).toMatchObject({ status: 'COMPLETED', alreadyCompleted: true });

    await ctx.outbox.drain();
    expect(ctx.eventBus.ofTopic('appointment.completed')).toHaveLength(1);
    const { rows } = await pool.query('SELECT event_id, event_type FROM processed_events');
    expect(rows).toEqual([{ event_id: eventId, event_type: 'encounter.finalised' }]);
  });

  it('does not record the eventId when the change is rejected, so it can be retried', async () => {
    const { rows: [row] } = await pool.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, appointment_type, status, booked_by)
       VALUES ($1, $2, $3, '08:00', 'OPD', 'SCHEDULED', $4) RETURNING appointment_id`,
      [patient.patientId, doctor.doctorId, TODAY, randomUUID()],
    );
    const res = await deliver(envelope(randomUUID(), row.appointment_id));
    expect(res.body.error.code).toBe('INVALID_STATUS_TRANSITION');
    expect((await pool.query('SELECT 1 FROM processed_events')).rows).toHaveLength(0);
  });

  it('rejects a malformed eventId', async () => {
    const id = await inProgress();
    const res = await deliver({ ...envelope('x'.repeat(101), id) });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'eventId' })]);
  });
});
