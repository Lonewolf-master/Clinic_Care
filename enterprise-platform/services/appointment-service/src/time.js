/**
 * Clinic-local date/time helpers. "Today", past-date checks (BR-APT-02) and
 * no-show checks (BR-APT-07) must use the clinic's wall clock (CLINIC_TZ,
 * Africa/Douala), not the server's or UTC.
 */

const formatters = new Map();

function formatter(tz) {
  if (!formatters.has(tz)) {
    formatters.set(tz, new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
    }));
  }
  return formatters.get(tz);
}

/** Clinic-local `{ date: 'YYYY-MM-DD', time: 'HH:MM', weekday: 'MON' }` for an instant. */
export function clinicNow(tz, now = new Date()) {
  const parts = Object.fromEntries(formatter(tz).formatToParts(now).map((p) => [p.type, p.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    weekday: parts.weekday.toUpperCase().slice(0, 3),
  };
}

/** 'YYYY-MM-DD' → 'MON'..'SUN' (calendar arithmetic, timezone independent). */
export function weekdayOf(date) {
  return ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][new Date(`${date}T00:00:00Z`).getUTCDay()];
}

/** Whole days from `from` to `to` (both 'YYYY-MM-DD'). */
export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Has the clinic-local moment `date` + `time` already passed? Equal counts as passed. */
export function hasPassed(date, time, tz, now = new Date()) {
  const n = clinicNow(tz, now);
  return `${date} ${time}` <= `${n.date} ${n.time}`;
}
