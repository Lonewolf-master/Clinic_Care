// WHAT: Validates migrations, PostgreSQL constraints, model parameterization, and concurrency.
// COVERS: database integration gates in Section 13.8
// USES: PostgreSQL only when a dedicated *_test database URL is explicitly provided
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from '../../src/config/database.js';
import { createModels } from '../../src/models/index.js';
import { createPatientService } from '../../src/services/patient.service.js';
import { requireTestDatabase } from '../helpers/test-database.js';

const databaseUrl = process.env.PATIENT_SERVICE_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
const migrationsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
const config = {
  dbDriver: 'pg', databaseUrl, dobMaxAgeYears: 150, clinicTimezone: 'Africa/Douala',
  searchMaxPageSize: 100, outboxMaxAttempts: 5, outboxPollMs: 1000
};
let db;
let models;
let patientService;
const actor = { sub: '00000000-0000-4000-8000-000000000022', role: 'ADMIN' };
const letters = (n) => {
  let value = '';
  for (let x = n; x >= 0; x = Math.floor(x / 26) - 1) value = String.fromCharCode(65 + (x % 26)) + value;
  return value;
};

describe('PostgreSQL integration (dedicated test database only)', () => {
  beforeAll(async () => {
    if (!databaseUrl) return;
    requireTestDatabase(databaseUrl);
    db = await createDatabase(config);
    await db.query(`DROP SCHEMA IF EXISTS patient_auth_svc CASCADE;
      DROP SCHEMA IF EXISTS patient_svc CASCADE;
      DROP SCHEMA IF EXISTS patient_auth_db CASCADE;
      DROP SCHEMA IF EXISTS patient_db CASCADE;
      DROP TABLE IF EXISTS public.schema_migrations`);
    await db.query('CREATE TABLE public.schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const name of (await readdir(migrationsDirectory)).filter((file) => /^\d+_.+\.sql$/.test(file)).sort()) {
      if (name === '005_rename_service_schemas.sql') {
        await db.query('INSERT INTO patient_db.clinic_id_counters(year,last_value) VALUES(2025,7)');
      }
      const sql = await readFile(path.join(migrationsDirectory, name), 'utf8');
      await db.withTransaction(async (tx) => {
        await tx.query(sql);
        await tx.query('INSERT INTO public.schema_migrations(name) VALUES($1)', [name]);
      });
    }
    models = createModels(db);
    patientService = createPatientService({ models, config, clock: { now: () => new Date('2026-12-03T12:00:00Z') }, logger: { error() {} } });
  }, 60000);
  afterAll(async () => { if (db) await db.close(); });

  it('refuses to touch a database that is not explicitly suffixed with _test', () => {
    expect(() => requireTestDatabase('postgres://localhost/patient_service')).toThrow(/_test/);
    if (!databaseUrl) expect(() => requireTestDatabase(undefined)).toThrow(/dedicated test database/);
    else expect(() => requireTestDatabase(databaseUrl)).not.toThrow();
  });
  it('applies all six numbered migrations and exposes tables in isolated service schemas', async () => {
    if (!databaseUrl) return;
    const migrations = await db.query('SELECT name FROM public.schema_migrations ORDER BY name');
    expect(migrations.rows.map((row) => row.name)).toHaveLength(6);
    const tables = await db.query(`SELECT table_schema,table_name FROM information_schema.tables
      WHERE table_schema IN ('patient_svc','patient_auth_svc')`);
    expect(tables.rows.map((row) => `${row.table_schema}.${row.table_name}`)).toContain('patient_auth_svc.patient_otp_codes');
    const patientTables = tables.rows.map((row) => `${row.table_schema}.${row.table_name}`);
    expect(patientTables).toContain('patient_svc.patients');
    expect(patientTables).toContain('patient_svc.outbox_events');
    const statusConstraint = await db.query(`SELECT pg_get_constraintdef(oid) AS definition
      FROM pg_constraint WHERE conrelid='patient_svc.outbox_events'::regclass AND contype='c'`);
    expect(statusConstraint.rows.map((row) => row.definition).join(' ')).toContain('UNROUTED');
    const preserved = await db.query('SELECT last_value FROM patient_svc.clinic_id_counters WHERE year=2025');
    expect(preserved.rows[0].last_value).toBe(7);
  });
  it('persists events without an approved consumer as UNROUTED', async () => {
    if (!databaseUrl) return;
    const eventId = '00000000-0000-4000-8000-000000000033';
    await models.outboxEvent.insert({ eventId, eventName: 'patient.registered', payload: { eventId } });
    const result = await models.outboxEvent.processPending(
      async () => ({ unrouted: true, reason: 'NO_CONSUMER' }),
      10,
      5,
    );
    expect(result.unroutedEvents).toContain(eventId);
    const saved = await db.query('SELECT status,last_error FROM patient_svc.outbox_events WHERE event_id=$1', [eventId]);
    expect(saved.rows[0]).toEqual({ status: 'UNROUTED', last_error: 'NO_CONSUMER' });
  });
  it('keeps audit history append-only', async () => {
    if (!databaseUrl) return;
    const registration = await patientService.register({
      firstName: 'Test', lastName: 'Audit', dateOfBirth: '1990-01-01', sex: 'OTHER',
      phoneNumber: '671234501', nextOfKinName: 'Test Kin', nextOfKinPhone: '221234567',
      villageNeighbourhood: 'Test Quarter'
    }, actor);
    await expect(db.query('UPDATE patient_svc.access_audit_log SET action=$1', ['changed'])).rejects.toThrow();
    await expect(db.query('DELETE FROM patient_svc.access_audit_log')).rejects.toThrow();
    await expect(db.query('TRUNCATE patient_svc.access_audit_log')).rejects.toThrow();
    expect(registration.patient.patientId).toBeTruthy();
  });
  it('uses parameterized search and does not execute SQL-like user input', async () => {
    if (!databaseUrl) return;
    const result = await patientService.search({ q: "' OR '1'='1" }, actor);
    expect(result.rows).toEqual([]);
    const tables = await db.query(`SELECT to_regclass('patient_svc.patients') AS table_name`);
    expect(tables.rows[0].table_name).toBe('patient_svc.patients');
  });
  it('allocates distinct annual clinic IDs for concurrent registrations', async () => {
    if (!databaseUrl) return;
    const saved = await Promise.all(Array.from({ length: 10 }, (_, index) => patientService.register({
      firstName: 'Test', lastName: `Person${letters(index)}`, dateOfBirth: '1990-01-01', sex: 'OTHER',
      phoneNumber: `6712345${String(10 + index).padStart(2, '0')}`,
      nextOfKinName: 'Test Kin', nextOfKinPhone: '221234567', villageNeighbourhood: 'Test Quarter'
    }, actor)));
    expect(new Set(saved.map((entry) => entry.patient.clinicId)).size).toBe(saved.length);
  });
});
