import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bearer } from './helpers/auth.js';
import { createTestApp } from './helpers/app.js';
import { setupTestDb, truncateAll } from './helpers/db.js';

let pool;
let app;

beforeAll(async () => {
  pool = await setupTestDb();
  ({ app } = createTestApp(pool));
});
afterAll(async () => {
  await pool?.end();
});
beforeEach(async () => {
  await truncateAll(pool);
});

const validConfig = () => ({
  workingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
  startTime: '07:30',
  endTime: '16:30',
  slotDurationMin: 20,
  breakPeriods: [{ from: '12:00', to: '13:00' }],
  appointmentTypes: ['OPD', 'ANC'],
  blockedDates: ['2027-04-18', '2027-01-01'],
});

const put = async (body, role = 'Admin', sub = randomUUID()) =>
  request(app).put('/api/schedule-config').set('Authorization', await bearer({ role, sub })).send(body);

describe('GET /api/schedule-config (INT-APT-09)', () => {
  it.each(['Doctor', 'Nurse', 'Lab Tech', 'Pharmacy Tech', 'Cashier', 'Admin'])('is readable by %s', async (role) => {
    const res = await request(app).get('/api/schedule-config').set('Authorization', await bearer({ role }));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      workingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
      startTime: '08:00',
      endTime: '17:00',
      slotDurationMin: 15,
      breakPeriods: [{ from: '13:00', to: '14:00' }],
      appointmentTypes: ['OPD', 'ANC', 'Emergency', 'Follow-Up', 'Procedure'],
      blockedDates: [],
    });
  });
});

describe('PUT /api/schedule-config (INT-APT-10)', () => {
  it('lets an Admin replace the config and records who changed it', async () => {
    const adminId = randomUUID();
    const res = await put(validConfig(), 'Admin', adminId);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      ...validConfig(),
      blockedDates: ['2027-01-01', '2027-04-18'], // de-duplicated and sorted
      updatedBy: adminId,
    });

    const read = await request(app).get('/api/schedule-config').set('Authorization', await bearer({ role: 'Nurse' }));
    expect(read.body.data.slotDurationMin).toBe(20);
    expect(read.body.data.updatedBy).toBe(adminId);
  });

  it.each(['Doctor', 'Nurse', 'Cashier', 'Lab Tech', 'Pharmacy Tech'])('returns 403 FORBIDDEN for %s', async (role) => {
    const res = await put(validConfig(), role);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it.each([
    ['startTime equal to endTime', { startTime: '09:00', endTime: '09:00' }, 'endTime'],
    ['startTime after endTime', { startTime: '18:00', endTime: '08:00' }, 'endTime'],
    ['bad time format', { startTime: '8am' }, 'startTime'],
    ['unknown working day', { workingDays: ['MON', 'FUNDAY'] }, 'workingDays'],
    ['empty working days', { workingDays: [] }, 'workingDays'],
    ['zero slot duration', { slotDurationMin: 0 }, 'slotDurationMin'],
    ['negative slot duration', { slotDurationMin: -15 }, 'slotDurationMin'],
    ['fractional slot duration', { slotDurationMin: 7.5 }, 'slotDurationMin'],
    ['break outside hours', { breakPeriods: [{ from: '06:00', to: '07:00' }] }, 'breakPeriods[0]'],
    ['break ending before it starts', { breakPeriods: [{ from: '13:00', to: '12:00' }] }, 'breakPeriods[0]'],
    ['empty appointment types', { appointmentTypes: [] }, 'appointmentTypes'],
    ['impossible blocked date', { blockedDates: ['2027-02-30'] }, 'blockedDates[0]'],
  ])('rejects %s with 400 VALIDATION_ERROR', async (_label, patch, field) => {
    const res = await put({ ...validConfig(), ...patch });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.field)).toContain(field);
  });

  it('does not change the stored config when validation fails', async () => {
    await put({ ...validConfig(), slotDurationMin: 0 });
    const read = await request(app).get('/api/schedule-config').set('Authorization', await bearer({ role: 'Admin' }));
    expect(read.body.data.slotDurationMin).toBe(15);
  });

  it('leaves existing SCHEDULED appointments untouched when slotDurationMin changes (FR-APT-07)', async () => {
    const { rows: [before] } = await pool.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, time_slot, appointment_type, booked_by)
       VALUES ($1, $2, '2027-03-01', '09:15', 'OPD', $3) RETURNING *`,
      [randomUUID(), randomUUID(), randomUUID()],
    );

    expect((await put({ ...validConfig(), slotDurationMin: 30 })).status).toBe(200);

    const { rows: [after] } = await pool.query('SELECT * FROM appointments WHERE appointment_id = $1', [before.appointment_id]);
    expect(after).toEqual(before);
  });
});
