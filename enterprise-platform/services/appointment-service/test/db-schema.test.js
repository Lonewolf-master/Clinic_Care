import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { setupTestDb, truncateAll, TEST_SCHEMA } from './helpers/db.js';

let pool;

beforeAll(async () => {
  pool = await setupTestDb();
});
afterAll(async () => {
  await pool?.end();
});
beforeEach(async () => {
  await truncateAll(pool);
});

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

async function insertAppointment(overrides = {}) {
  const row = {
    patient_id: randomUUID(),
    doctor_id: randomUUID(),
    appointment_date: '2027-03-01',
    time_slot: '09:00',
    appointment_type: 'OPD',
    status: 'SCHEDULED',
    is_walk_in: false,
    cancellation_reason: null,
    booked_by: randomUUID(),
    ...overrides,
  };
  const { rows } = await pool.query(
    `INSERT INTO appointments
       (patient_id, doctor_id, appointment_date, time_slot, appointment_type,
        status, is_walk_in, cancellation_reason, booked_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [row.patient_id, row.doctor_id, row.appointment_date, row.time_slot, row.appointment_type,
      row.status, row.is_walk_in, row.cancellation_reason, row.booked_by],
  );
  return rows[0];
}

async function insertQueueEntry(appointment, overrides = {}) {
  const row = { position: 1, status: 'WAITING', queue_date: '2027-03-01', ...overrides };
  const queueNumber = row.queue_number ?? row.position;
  const { rows } = await pool.query(
    `INSERT INTO queue_entries (appointment_id, patient_id, doctor_id, queue_date, queue_number, position, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [appointment.appointment_id, appointment.patient_id, appointment.doctor_id, row.queue_date, queueNumber,
      row.position, row.status],
  );
  return rows[0];
}

describe('migrations', () => {
  it('creates every table inside the private schema and nothing in public', async () => {
    const { rows } = await pool.query(
      `SELECT table_schema, table_name FROM information_schema.tables
        WHERE table_name IN ('appointments','queue_entries','schedule_configs','audit_logs','schema_migrations')`,
    );
    const inSchema = rows.filter((r) => r.table_schema === TEST_SCHEMA).map((r) => r.table_name).sort();
    expect(inSchema).toEqual(['appointments', 'audit_logs', 'queue_entries', 'schedule_configs', 'schema_migrations']);
    expect(rows.filter((r) => r.table_schema === 'public')).toEqual([]);
  });

  it('creates the partial unique indexes', async () => {
    const { rows } = await pool.query(
      'SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = $1', [TEST_SCHEMA],
    );
    const byName = Object.fromEntries(rows.map((r) => [r.indexname, r.indexdef]));
    expect(byName.uq_appointments_doctor_slot_active).toMatch(/UNIQUE.*WHERE/);
    expect(byName.uq_queue_entries_one_in_progress).toMatch(/UNIQUE.*WHERE/);
  });

  it('has no foreign keys pointing at other services', async () => {
    const { rows } = await pool.query(
      `SELECT ccu.table_schema, ccu.table_name
         FROM information_schema.table_constraints tc
         JOIN information_schema.constraint_column_usage ccu USING (constraint_schema, constraint_name)
        WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = $1`,
      [TEST_SCHEMA],
    );
    expect(rows.every((r) => r.table_schema === TEST_SCHEMA && r.table_name === 'appointments')).toBe(true);
  });

  it('seeds exactly one default schedule config and refuses a second', async () => {
    const { rows } = await pool.query('SELECT * FROM schedule_configs');
    expect(rows).toHaveLength(1);
    expect(rows[0].slot_duration_min).toBe(15);
    await expect(
      pool.query(
        `INSERT INTO schedule_configs (working_days, start_time, end_time, slot_duration_min, appointment_types, updated_by)
         VALUES ('[]', '08:00', '17:00', 15, '["OPD"]', $1)`,
        [randomUUID()],
      ),
    ).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });

  it('is idempotent when run again', async () => {
    const ran = await migrate(pool, { dbSchema: TEST_SCHEMA });
    expect(ran).toEqual([]);
  });
});

describe('BR-APT-01 double-booking index', () => {
  it('rejects a second SCHEDULED/CHECKED_IN appointment in the same doctor/date/slot', async () => {
    const first = await insertAppointment();
    await expect(
      insertAppointment({ doctor_id: first.doctor_id, status: 'CHECKED_IN' }),
    ).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });

  it('lets only one of many concurrent bookings win', async () => {
    const doctorId = randomUUID();
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => insertAppointment({ doctor_id: doctorId })),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected').every((r) => r.reason.code === UNIQUE_VIOLATION)).toBe(true);
  });

  it('frees the slot once the appointment is cancelled', async () => {
    const first = await insertAppointment();
    await pool.query(
      `UPDATE appointments SET status = 'CANCELLED', cancellation_reason = 'PATIENT_REQUEST'
        WHERE appointment_id = $1`,
      [first.appointment_id],
    );
    await expect(insertAppointment({ doctor_id: first.doctor_id })).resolves.toBeTruthy();
  });

  it('exempts walk-ins and allows other doctors or slots', async () => {
    const first = await insertAppointment();
    await insertAppointment({ doctor_id: first.doctor_id, is_walk_in: true, status: 'CHECKED_IN' });
    await insertAppointment({ doctor_id: first.doctor_id, time_slot: '09:15' });
    await insertAppointment({ time_slot: '09:00' });
  });
});

describe('appointment constraints', () => {
  it('requires cancellation_reason when, and only when, status is CANCELLED', async () => {
    await expect(insertAppointment({ status: 'CANCELLED' })).rejects.toMatchObject({ code: CHECK_VIOLATION });
    await expect(insertAppointment({ cancellation_reason: 'OTHER' })).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('refreshes updated_at on update', async () => {
    const appt = await insertAppointment();
    await new Promise((r) => setTimeout(r, 20));
    const { rows } = await pool.query(
      `UPDATE appointments SET status = 'CHECKED_IN' WHERE appointment_id = $1 RETURNING updated_at`,
      [appt.appointment_id],
    );
    expect(rows[0].updated_at.getTime()).toBeGreaterThan(appt.updated_at.getTime());
  });
});

describe('BR-APT-04 one IN_PROGRESS queue entry per doctor per day', () => {
  it('rejects a second IN_PROGRESS entry for the same doctor and day', async () => {
    const doctorId = randomUUID();
    const a = await insertAppointment({ doctor_id: doctorId, status: 'IN_PROGRESS' });
    const b = await insertAppointment({ doctor_id: doctorId, status: 'CHECKED_IN', time_slot: '09:15' });
    await insertQueueEntry(a, { status: 'IN_PROGRESS', position: 1 });
    await expect(insertQueueEntry(b, { status: 'IN_PROGRESS', position: 2 }))
      .rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });

  it('allows IN_PROGRESS entries for different doctors or days', async () => {
    const a = await insertAppointment();
    const b = await insertAppointment({ time_slot: '10:00' });
    await insertQueueEntry(a, { status: 'IN_PROGRESS' });
    await insertQueueEntry(b, { status: 'IN_PROGRESS' });
    const c = await insertAppointment({ doctor_id: a.doctor_id, appointment_date: '2027-03-02' });
    await insertQueueEntry(c, { status: 'IN_PROGRESS', queue_date: '2027-03-02' });
  });

  it('allows only one active queue entry per appointment', async () => {
    const a = await insertAppointment({ status: 'CHECKED_IN' });
    await insertQueueEntry(a);
    await expect(insertQueueEntry(a, { position: 2 })).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });
});
