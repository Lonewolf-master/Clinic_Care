import { ROLES } from '../auth/permissions.js';
import { forbidden, validationError } from '../http/errors.js';
import { Errors, isDate, isUuid } from '../http/validate.js';
import { getScheduleConfig } from '../schedule/schedule-config.js';
import { clinicNow } from '../time.js';

/**
 * Serialises every queue change for one doctor's day (position assignment,
 * resequencing, call-next) so concurrent requests cannot hand out the same
 * position. Must be called inside a transaction; released on commit/rollback.
 */
export async function lockDoctorDay(client, doctorId, queueDate) {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`queue:${doctorId}:${queueDate}`]);
}

/**
 * Next tail position for the doctor's day. Positions are monotonic over the
 * day's non-cancelled entries (completed patients keep their number);
 * cancelling a WAITING entry closes its gap (BR-APT-09).
 */
export async function nextPosition(client, doctorId, queueDate) {
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(position), 0) + 1 AS next FROM queue_entries
      WHERE doctor_id = $1 AND queue_date = $2 AND status <> 'CANCELLED'`,
    [doctorId, queueDate],
  );
  return rows[0].next;
}

/**
 * Next daily ticket number (CMP-APT-006, CONS BR-APT-01). Unlike `position`
 * it never changes and is never reused — cancelled tickets still count — and
 * it starts again at 1 each day because the scope includes queue_date.
 * Scope (OD-M2-03, QUEUE_NUMBER_SCOPE):
 *   PER_DOCTOR  (default) each doctor's day is numbered 1..N — guarded by lockDoctorDay
 *   CLINIC_WIDE one sequence across all doctors for the day — needs its own day-wide lock
 * uq_queue_entries_daily_number (doctor, day, number) backs both up.
 */
export async function nextQueueNumber(client, doctorId, queueDate, scope = 'PER_DOCTOR') {
  if (scope === 'CLINIC_WIDE') {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`queue-number:${queueDate}`]);
    const { rows } = await client.query(
      'SELECT COALESCE(MAX(queue_number), 0) + 1 AS next FROM queue_entries WHERE queue_date = $1', [queueDate],
    );
    return rows[0].next;
  }
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(queue_number), 0) + 1 AS next FROM queue_entries
      WHERE doctor_id = $1 AND queue_date = $2`,
    [doctorId, queueDate],
  );
  return rows[0].next;
}

export async function insertQueueEntry(client, {
  appointmentId, patientId, doctorId, queueDate, entryType, createdBy, numberScope = 'PER_DOCTOR',
}) {
  await lockDoctorDay(client, doctorId, queueDate);
  const position = await nextPosition(client, doctorId, queueDate);
  const queueNumber = await nextQueueNumber(client, doctorId, queueDate, numberScope);
  const { rows } = await client.query(
    `INSERT INTO queue_entries
       (appointment_id, patient_id, doctor_id, queue_date, queue_number, position, entry_type, status, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'WAITING', $8) RETURNING *`,
    [appointmentId, patientId, doctorId, queueDate, queueNumber, position, entryType, createdBy],
  );
  return rows[0];
}

/**
 * Cancels one WAITING entry and moves everyone behind it forward one place
 * (SPEC BR-APT-09). Caller must hold lockDoctorDay and the row lock.
 * Returns the cancelled row.
 */
export async function cancelWaitingEntry(client, entry) {
  const { rows: [cancelled] } = await client.query(
    `UPDATE queue_entries SET status = 'CANCELLED'
      WHERE queue_entry_id = $1 AND status = 'WAITING' RETURNING *`,
    [entry.queue_entry_id],
  );
  if (!cancelled) return null;
  await client.query(
    `UPDATE queue_entries SET position = position - 1
      WHERE doctor_id = $1 AND queue_date = $2 AND status <> 'CANCELLED' AND position > $3`,
    [cancelled.doctor_id, cancelled.queue_date, cancelled.position],
  );
  return cancelled;
}

/**
 * Privacy name for shared queue screens (FR-APT-03, TC-APT-007): first word
 * plus the initial of the second word — "Ngwa Miracleanne Fomunyam" → "Ngwa M.".
 * Note: TC-APT-007 uses the second word, not the last, so that is what we follow.
 */
export function truncateName(fullName) {
  if (typeof fullName !== 'string') return null;
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  if (words.length === 1) return words[0];
  return `${words[0]} ${words[1][0].toUpperCase()}.`;
}

/** GET /api/queue query (INT-APT-04, BR-APT-10). */
export function parseQueueQuery(query, user, tz) {
  const e = new Errors();
  let doctorId = typeof query.doctorId === 'string' ? query.doctorId.toLowerCase() : undefined;
  if (user.role === ROLES.DOCTOR) {
    if (doctorId && doctorId !== user.userId) throw forbidden('Doctors can only view their own queue');
    doctorId = user.userId;
  }
  if (!doctorId) e.add('doctorId', 'is required');
  else if (!isUuid(doctorId)) e.add('doctorId', 'must be a UUID');

  const date = query.date ?? clinicNow(tz).date;
  if (!isDate(date)) e.add('date', 'must be a valid YYYY-MM-DD date');

  if (e.any) throw validationError(e.list);
  return { doctorId, date };
}

/**
 * The doctor's queue for a day, ordered by position, cancelled entries left out.
 *
 * estimatedWaitMinutes (§5.2): average (calledAt − checkedInAt) of patients
 * this doctor has called today × the patient's place among those still
 * WAITING. Before anyone has been called, slotDurationMin stands in for the
 * average. IN_PROGRESS and COMPLETED entries have 0.
 */
export async function getQueue({ pool, patientClient }, { doctorId, date }, token) {
  const [{ rows }, { rows: [avg] }, schedule] = await Promise.all([
    pool.query(
      `SELECT q.*, a.appointment_type
         FROM queue_entries q JOIN appointments a USING (appointment_id)
        WHERE q.doctor_id = $1 AND q.queue_date = $2 AND q.status <> 'CANCELLED'
        ORDER BY q.position, q.checked_in_at`,
      [doctorId, date],
    ),
    pool.query(
      `SELECT AVG(EXTRACT(EPOCH FROM called_at - checked_in_at)) / 60 AS minutes
         FROM queue_entries
        WHERE doctor_id = $1 AND queue_date = $2 AND called_at IS NOT NULL`,
      [doctorId, date],
    ),
    getScheduleConfig(pool),
  ]);

  const avgMinutes = avg.minutes != null ? Number(avg.minutes) : schedule.slotDurationMin;
  const patients = rows.length
    ? await patientClient.getPatientsByIds(rows.map((r) => r.patient_id), { token })
    : new Map();

  let waitingRank = 0;
  return rows.map((r) => {
    const waiting = r.status === 'WAITING'; // CALLED / IN_PROGRESS / COMPLETED wait 0
    if (waiting) waitingRank += 1;
    return {
      queueEntryId: r.queue_entry_id,
      appointmentId: r.appointment_id,
      queueNumber: r.queue_number,
      position: r.position,
      patientDisplay: truncateName(patients.get(r.patient_id)?.patientName),
      appointmentType: r.appointment_type,
      entryType: r.entry_type,
      status: r.status,
      checkedInAt: r.checked_in_at.toISOString(),
      estimatedWaitMinutes: waiting ? Math.round(avgMinutes * waitingRank) : 0,
    };
  });
}
