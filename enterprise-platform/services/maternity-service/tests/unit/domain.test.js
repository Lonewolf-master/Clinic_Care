import { describe, expect, it } from 'vitest';
import {
  addUtcDays, parseTimestamp, validateEnrollment, validateRisk, validateObservations,
  ANC_OBSERVATION_FIELDS,
} from '../../src/domain/maternity.js';

const timeZone = 'Africa/Douala';

describe('maternity domain validation (CMP-MAT-01..03, CMP-MAT-06)', () => {
  it('requires LMP and either clinician EDD or an explicit calculation request', () => {
    expect(() => validateEnrollment({
      patientId: '22222222-2222-4222-8222-222222222222', gravidity: 1, parity: 0,
    }, { timeZone })).toThrow(/invalid/i);
  });

  it('calculates EDD from LMP only when the caller explicitly requests it and stores provenance', () => {
    const record = validateEnrollment({
      patientId: '22222222-2222-4222-8222-222222222222',
      lmpDate: '2026-01-01', calculateEdd: true, gravidity: 1, parity: 0,
    }, { timeZone, now: new Date('2026-03-01T00:00:00Z') });
    expect(record.eddDate).toBe('2026-10-08');
    expect(record.eddProvenance).toBe('LMP_PLUS_280');
    expect(record.pregnancyId).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('uses clinician EDD without overwriting its provenance', () => {
    const record = validateEnrollment({
      patientId: '22222222-2222-4222-8222-222222222222',
      lmpDate: '2026-01-01', eddDate: '2026-10-10', gravidity: 1, parity: 0,
    }, { timeZone, now: new Date('2026-03-01T00:00:00Z') });
    expect(record.eddDate).toBe('2026-10-10');
    expect(record.eddProvenance).toBe('CLINICIAN_ENTERED');
  });

  it('rejects future LMP and dates that are not real calendar dates', () => {
    expect(() => validateEnrollment({
      patientId: '22222222-2222-4222-8222-222222222222',
      lmpDate: '2026-03-02', calculateEdd: true, gravidity: 1, parity: 0,
    }, { timeZone, now: new Date('2026-03-01T00:00:00Z') })).toThrow(/invalid/i);
    expect(() => validateEnrollment({
      patientId: '22222222-2222-4222-8222-222222222222',
      lmpDate: '2026-02-30', calculateEdd: true, gravidity: 1, parity: 0,
    }, { timeZone, now: new Date('2026-03-01T00:00:00Z') })).toThrow(/invalid/i);
  });

  it('requires a risk description when flagged and accepts free-text description without taxonomy', () => {
    expect(() => validateRisk(true, '   ')).toThrow(/required/i);
    expect(() => validateRisk(true, 'Needs clinical review')).not.toThrow();
    expect(() => validateRisk(false, 'unexpected')).toThrow(/requires/i);
  });

  it('rejects unapproved observation names and nested values without imposing clinical ranges', () => {
    expect(validateObservations({ weightKg: -1 }, ANC_OBSERVATION_FIELDS, 'observations')).toEqual({ weightKg: -1 });
    expect(() => validateObservations({ unapprovedTest: 'x' }, ANC_OBSERVATION_FIELDS, 'observations')).toThrow();
    expect(() => parseTimestamp('2026-03-01T08:00:00', 'visitDate')).toThrow();
    expect(parseTimestamp('2026-03-01T08:00:00+01:00')).toBe('2026-03-01T07:00:00.000Z');
  });

  it('adds protocol-relative gestational week offsets using UTC date arithmetic', () => {
    expect(addUtcDays('2026-01-01', 280)).toBe('2026-10-08');
  });
});
