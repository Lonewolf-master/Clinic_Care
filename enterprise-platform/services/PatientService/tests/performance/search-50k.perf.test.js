// WHAT: Measures common PostgreSQL searches with a synthetic 50,000-patient set.
// COVERS: CMP-PAT-016
// USES: performance seed helper and patient service
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/config/database.js';
import { createModels } from '../../src/models/index.js';
import { createPatientService } from '../../src/services/patient.service.js';
import { buildClinicId } from '../../src/domain/clinic-id.js';
import { seedPatients } from '../../scripts/seed-performance-data.js';
import { requireTestDatabase } from '../helpers/test-database.js';

const databaseUrl = process.env.PATIENT_SERVICE_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
let db;
let patientService;
const config = { dbDriver: 'pg', databaseUrl, dobMaxAgeYears: 150, clinicTimezone: 'Africa/Douala', searchMaxPageSize: 100 };
describe('50k patient search performance', () => {
  beforeAll(async () => {
    if (!databaseUrl) return;
    requireTestDatabase(databaseUrl);
    db = await createDatabase(config);
    await seedPatients(db, 50000);
    await db.query('ANALYZE patient_svc.patients');
    patientService = createPatientService({ models: createModels(db), config, logger: { error() {} } });
  }, 180000);
  afterAll(async () => { if (db) await db.close(); });
  it('keeps name, phone, DOB, and clinic ID search p95 below two seconds', async () => {
    if (!databaseUrl) {
      expect(() => requireTestDatabase(undefined)).toThrow(/dedicated test database/);
      return;
    }
    const queries = [{ q: 'Patient A' }, { phone: '671234567' }, { dob: '1990-01-01' }, { clinicId: buildClinicId(2026, 1) }];
    const timings = [];
    for (const query of queries) {
      await patientService.search(query, { role: 'ADMIN' });
      const samples = [];
      for (let index = 0; index < 20; index += 1) {
        const start = performance.now();
        await patientService.search(query, { role: 'ADMIN' });
        samples.push(performance.now() - start);
      }
      samples.sort((a, b) => a - b);
      timings.push(samples[Math.ceil(samples.length * 0.95) - 1]);
    }
    console.info(`Search p95 milliseconds: ${timings.map((value) => Math.round(value)).join(', ')}`);
    expect(Math.max(...timings)).toBeLessThan(2000);
  }, 180000);
});
