// WHAT: Seeds deterministic non-real patient rows for local performance checks.
// COVERS: CMP-PAT-016 performance test dataset
// USES: database adapter and clinic ID generator
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readConfig } from '../src/config/env.js';
import { createDatabase } from '../src/config/database.js';
import { buildClinicId } from '../src/domain/clinic-id.js';
import { normalizeNameText } from '../src/domain/normalize.js';

function letters(number) {
  let value = '';
  let current = number;
  do { value = String.fromCharCode(65 + current % 26) + value; current = Math.floor(current / 26) - 1; } while (current >= 0);
  return value;
}
export async function seedPatients(db, count = 50000, year = 2026) {
  const batchSize = 400;
  for (let start = 1; start <= count; start += batchSize) {
    const rows = [];
    for (let sequence = start; sequence <= Math.min(count, start + batchSize - 1); sequence += 1) {
      const firstName = 'Test';
      const lastName = `Patient ${letters(sequence)}`;
      rows.push([randomUUID(), buildClinicId(year, sequence), firstName, lastName,
        normalizeNameText(firstName, lastName), '1990-01-01', 'OTHER',
        sequence % 2 ? '671234567' : '221234567', 'Test neighbourhood', 'Test Kin',
        '671234567', 'CLINIC_DESK', 'ACTIVE', '00000000-0000-4000-8000-000000000001']);
    }
    const values = rows.flat();
    const tuples = rows.map((row, rowIndex) => {
      const offset = rowIndex * row.length;
      return `($${offset + 1}::uuid,$${offset + 2},$${offset + 3},$${offset + 4},$${offset + 5},$${offset + 6}::date,$${offset + 7},$${offset + 8},$${offset + 9},$${offset + 10},$${offset + 11},$${offset + 12},$${offset + 13},$${offset + 14}::uuid)`;
    }).join(',');
    await db.query(`INSERT INTO patient_svc.patients
      (patient_id,clinic_id,first_name,last_name,name_normalized,date_of_birth,sex,phone_number,village_neighbourhood,
       next_of_kin_name,next_of_kin_phone,registration_channel,status,registered_by)
      VALUES ${tuples} ON CONFLICT(clinic_id) DO NOTHING`, values);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const db = await createDatabase(readConfig());
  await seedPatients(db, 50000);
  await db.query('ANALYZE patient_svc.patients');
  await db.close();
  console.info('Seeded performance dataset.');
}
