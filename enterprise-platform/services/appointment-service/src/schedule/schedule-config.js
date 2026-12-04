import { recordAudit } from '../audit/records.js';
import { withTransaction } from '../db/pool.js';
import { validationError } from '../http/errors.js';
import { Errors, isDate, isTime, toHHMM, toMinutes } from '../http/validate.js';

export const WEEKDAYS = Object.freeze(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);

function toApi(row) {
  return {
    configId: row.config_id,
    workingDays: row.working_days,
    startTime: toHHMM(row.start_time),
    endTime: toHHMM(row.end_time),
    slotDurationMin: row.slot_duration_min,
    breakPeriods: row.break_periods,
    appointmentTypes: row.appointment_types,
    blockedDates: row.blocked_dates,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at.toISOString(),
  };
}

/** Reads the clinic-wide singleton (FR-APT-07). `db` may be a pool or a transaction client. */
export async function getScheduleConfig(db) {
  const { rows } = await db.query('SELECT * FROM schedule_configs LIMIT 1');
  if (!rows[0]) throw new Error('schedule_configs has no row; migration 002 should have seeded one');
  return toApi(rows[0]);
}

/**
 * Validates a full PUT /api/schedule-config body (INT-APT-10) and returns a
 * normalised copy, or throws 400 VALIDATION_ERROR listing every bad field.
 */
export function validateScheduleConfig(body) {
  const e = new Errors();
  const b = body && typeof body === 'object' ? body : {};

  const { workingDays, startTime, endTime, slotDurationMin, breakPeriods, appointmentTypes, blockedDates } = b;

  if (!Array.isArray(workingDays) || workingDays.length === 0) {
    e.add('workingDays', 'must be a non-empty array of MON..SUN');
  } else if (!workingDays.every((d) => WEEKDAYS.includes(d))) {
    e.add('workingDays', `values must be one of ${WEEKDAYS.join(', ')}`);
  }

  if (!isTime(startTime)) e.add('startTime', 'must be HH:MM (24h)');
  if (!isTime(endTime)) e.add('endTime', 'must be HH:MM (24h)');
  const hoursValid = isTime(startTime) && isTime(endTime);
  if (hoursValid && toMinutes(startTime) >= toMinutes(endTime)) {
    e.add('endTime', 'must be after startTime');
  }

  if (!Number.isInteger(slotDurationMin) || slotDurationMin <= 0 || slotDurationMin > 480) {
    e.add('slotDurationMin', 'must be a whole number of minutes between 1 and 480');
  }

  if (!Array.isArray(breakPeriods)) {
    e.add('breakPeriods', 'must be an array of { from, to }');
  } else {
    breakPeriods.forEach((p, i) => {
      const field = `breakPeriods[${i}]`;
      if (!p || !isTime(p.from) || !isTime(p.to)) return e.add(field, 'from and to must be HH:MM (24h)');
      if (toMinutes(p.from) >= toMinutes(p.to)) return e.add(field, 'from must be before to');
      if (hoursValid && (toMinutes(p.from) < toMinutes(startTime) || toMinutes(p.to) > toMinutes(endTime))) {
        e.add(field, 'must fall within working hours');
      }
      return undefined;
    });
  }

  if (!Array.isArray(appointmentTypes) || appointmentTypes.length === 0) {
    e.add('appointmentTypes', 'must be a non-empty array');
  } else if (!appointmentTypes.every((t) => typeof t === 'string' && t.trim() && t.trim().length <= 100)) {
    e.add('appointmentTypes', 'each type must be a non-empty string of at most 100 characters');
  }

  if (!Array.isArray(blockedDates)) {
    e.add('blockedDates', 'must be an array of YYYY-MM-DD dates');
  } else {
    blockedDates.forEach((d, i) => {
      if (!isDate(d)) e.add(`blockedDates[${i}]`, 'must be a valid YYYY-MM-DD date');
    });
  }

  if (e.any) throw validationError(e.list);

  return {
    workingDays: WEEKDAYS.filter((d) => workingDays.includes(d)),
    startTime,
    endTime,
    slotDurationMin,
    breakPeriods: breakPeriods.map(({ from, to }) => ({ from, to })),
    appointmentTypes: [...new Set(appointmentTypes.map((t) => t.trim()))],
    blockedDates: [...new Set(blockedDates)].sort(),
  };
}

/**
 * Replaces the singleton. Existing appointments are deliberately not touched,
 * even when slotDurationMin changes (FR-APT-07). Audited as SCHEDULE_CONFIG_UPDATED.
 */
export async function updateScheduleConfig(pool, config, user) {
  return withTransaction(pool, async (client) => {
    const { rows: [before] } = await client.query('SELECT * FROM schedule_configs LIMIT 1 FOR UPDATE');
    const updated = await writeScheduleConfig(client, config, user.userId);
    await recordAudit(client, {
      entityType: 'SCHEDULE_CONFIG', entityId: updated.configId, action: 'SCHEDULE_CONFIG_UPDATED', actor: user,
      details: { before: before ? toApi(before) : null, after: config },
    });
    return updated;
  });
}

async function writeScheduleConfig(db, config, updatedBy) {
  const { rows } = await db.query(
    `UPDATE schedule_configs SET
       working_days = $1, start_time = $2, end_time = $3, slot_duration_min = $4,
       break_periods = $5, appointment_types = $6, blocked_dates = $7,
       updated_by = $8, updated_at = NOW()
     RETURNING *`,
    [
      JSON.stringify(config.workingDays), config.startTime, config.endTime, config.slotDurationMin,
      JSON.stringify(config.breakPeriods), JSON.stringify(config.appointmentTypes),
      JSON.stringify(config.blockedDates), updatedBy,
    ],
  );
  return toApi(rows[0]);
}
