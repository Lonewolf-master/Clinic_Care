import { clinicNow } from '../../src/time.js';

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export const clinicToday = () => clinicNow('Africa/Douala').date;

/** 'YYYY-MM-DD' shifted by n days. */
export function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The given weekday at least `minDaysAhead` days after clinic-today. */
export function upcoming(weekday, minDaysAhead = 7) {
  let d = addDays(clinicToday(), minDaysAhead);
  while (DAYS[new Date(`${d}T00:00:00Z`).getUTCDay()] !== weekday) d = addDays(d, 1);
  return d;
}
