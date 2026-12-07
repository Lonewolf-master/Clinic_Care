import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import YAML from 'yaml';
import { loadConfig } from '../src/config/env.js';
import { ReportingRepository } from '../src/repositories/reporting.repository.js';
import { ReportingService } from '../src/services/reporting.service.js';
import { renderExport } from '../src/services/export.service.js';
import { consumeEvent } from '../src/events/subscribers/reporting.subscriber.js';
import { validateDateRange } from '../src/utils/dates.js';
import { requireExportRole, validateExportBody, validateReportQuery } from '../src/middleware/validate.js';
import { requireRoles } from '../src/middleware/auth.js';

const config = {
  clinicTimeZone: 'Africa/Douala',
  clinicName: 'Santé Plus Polyclinic',
};

test('date filters accept an inclusive 366-day period and reject larger, reversed, or impossible dates', () => {
  assert.deepEqual(validateDateRange('2024-01-01', '2024-12-31'), {
    startDate: '2024-01-01',
    endDate: '2024-12-31',
  });
  assert.throws(() => validateDateRange('2024-01-01', '2025-01-01'), { status: 422 });
  assert.throws(() => validateDateRange('2024-02-02', '2024-02-01'), { status: 422 });
  assert.throws(() => validateDateRange('2024-02-30', '2024-03-01'), { status: 400 });
});

test('report query and export validators reject unexpected fields and unsupported choices', () => {
  assert.throws(() => validateReportQuery('revenue', {
    startDate: '2024-01-01',
    endDate: '2024-01-02',
    department: 'Pharmacy',
  }), { status: 400 });
  assert.throws(() => validateReportQuery('dashboard', { days: '14' }), { status: 400 });
  assert.throws(() => validateExportBody({
    reportType: 'financial_revenue',
    startDate: '2024-01-01',
    endDate: '2024-01-02',
    format: 'JSON',
    language: 'EN',
  }), { status: 400 });
  assert.deepEqual(validateExportBody({
    reportType: 'clinical_morbidity',
    startDate: '2024-01-01',
    endDate: '2024-01-02',
    format: 'CSV',
    language: 'FR',
    ageCohort: '50+',
  }).filters.ageCohort, '50+');
  assert.equal(validateExportBody({
    reportType: 'queue_wait_times',
    startDate: '2024-01-01',
    endDate: '2024-01-02',
    format: 'PDF',
    language: 'FR',
  }).reportType, 'queue_wait_times');
});

test('production configuration refuses public Swagger docs', () => {
  const valid = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://localhost/reporting?sslmode=require',
    JWT_JWKS_URL: 'https://identity.example.test/.well-known/jwks.json',
    JWT_ISSUER: 'https://identity.example.test/',
    JWT_AUDIENCE: 'reporting',
    JWT_ROLE_CLAIM: 'roles',
    CLINIC_TIME_ZONE: 'Africa/Douala',
  };
  assert.equal(loadConfig(valid).apiDocsEnabled, false);
  assert.throws(() => loadConfig({ ...valid, API_DOCS_ENABLED: 'true' }), /must be false in production/);
  assert.throws(() => loadConfig({ ...valid, DATABASE_URL: 'postgresql://localhost/reporting?sslmode=disable' }), /must require PostgreSQL TLS/);
});

test('configuration accepts the platform identity settings used by docker-compose', () => {
  const compose = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgres://clinic:clinic@postgres:5432/clinic_care',
    DATABASE_TLS_DISABLED_HOST: 'postgres',
    JWKS_URL: 'http://identity-service:3002/api/v1/auth/jwks',
    JWKS_ALLOW_HTTP: 'true',
    JWT_ISSUER: 'identity-svc',
    API_DOCS_ENABLED: 'false',
  };
  const config = loadConfig(compose);
  assert.equal(config.jwksUrl, 'http://identity-service:3002/api/v1/auth/jwks');
  assert.equal(config.jwtAudience, undefined);
  assert.equal(config.jwtRoleClaim, 'role');
  assert.equal(config.clinicTimeZone, 'Africa/Douala');
  assert.equal(config.databaseTls, false);
  assert.equal(loadConfig({ ...compose, CLINIC_TIMEZONE: 'Africa/Lagos' }).clinicTimeZone, 'Africa/Lagos');
  assert.equal(loadConfig({ ...compose, JWT_JWKS_URL: 'https://identity.example.test/jwks' }).jwksUrl, 'https://identity.example.test/jwks');
});

test('authentication accepts identity-service tokens and builds reporting roles from them', async () => {
  const { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } = await import('jose');
  const { createAuthMiddleware, requireRoles } = await import('../src/middleware/auth.js');
  const identity = await generateKeyPair('RS256');
  const jwks = createLocalJWKSet({ keys: [{ ...(await exportJWK(identity.publicKey)), kid: 'id', alg: 'RS256' }] });
  const sign = (claims, { key = identity.privateKey, audience } = {}) => {
    const jwt = new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'id' }).setSubject(randomUUID())
      .setIssuer('identity-svc').setIssuedAt().setExpirationTime('5m');
    return (audience ? jwt.setAudience(audience) : jwt).sign(key);
  };
  const run = async (middleware, token) => {
    const req = { get: (name) => (name.toLowerCase() === 'authorization' ? `Bearer ${token}` : undefined) };
    let outcome;
    await middleware(req, {}, (error) => { outcome = error ?? req.user; });
    return outcome;
  };
  const config = { jwks, jwtIssuer: 'identity-svc', jwtAudience: undefined, jwtRoleClaim: 'role' };
  const authenticate = createAuthMiddleware(config);

  // Identity ADMIN access token (RS256, no aud) → reporting principal with the mapped role, passes the dashboard check.
  const admin = await run(authenticate, await sign({ role: 'ADMIN', roles: ['ADMIN'], permissions: ['REPORT_DASHBOARD'], deniedPermissions: [] }));
  assert.deepEqual(admin.roles, ['Admin']);
  let allowed;
  requireRoles('REPORT_DASHBOARD', 'Admin', 'Doctor')({ user: admin }, {}, (error) => { allowed = error ?? 'allowed'; });
  assert.equal(allowed, 'allowed');

  // Refused: a restricted (scoped) token, another key, and — when an audience is configured — a token without it.
  assert.equal((await run(authenticate, await sign({ role: 'ADMIN', scope: 'password_change' }))).status, 401);
  const other = await generateKeyPair('RS256');
  assert.equal((await run(authenticate, await sign({ role: 'ADMIN' }, { key: other.privateKey }))).status, 401);
  const withAudience = createAuthMiddleware({ ...config, jwtAudience: 'reporting' });
  assert.equal((await run(withAudience, await sign({ role: 'ADMIN' }))).status, 401);
  assert.deepEqual((await run(withAudience, await sign({ role: 'DOCTOR' }, { audience: 'reporting' }))).roles, ['Doctor']);
});

test('export enforces the report action grant and denial, not only REPORT_EXPORT and the role', () => {
  const doctor = (extra = {}) => ({ roles: ['Doctor'], permissions: ['REPORT_EXPORT', 'REPORT_CLINICAL_ATTENDANCE', 'REPORT_CLINICAL_MORBIDITY'], deniedPermissions: [], ...extra });
  assert.doesNotThrow(() => requireExportRole(doctor(), 'clinical_morbidity'));
  assert.throws(() => requireExportRole(doctor({ deniedPermissions: ['REPORT_CLINICAL_MORBIDITY'] }), 'clinical_morbidity'), { status: 403 });
  assert.doesNotThrow(() => requireExportRole(doctor({ deniedPermissions: ['REPORT_CLINICAL_MORBIDITY'] }), 'clinical_attendance'));
  assert.throws(() => requireExportRole(doctor({ permissions: ['REPORT_EXPORT', 'REPORT_CLINICAL_ATTENDANCE'] }), 'clinical_morbidity'), { status: 403 });
  // tokens without a permissions claim keep the role rule; unknown report types are refused
  assert.doesNotThrow(() => requireExportRole({ roles: ['Admin'], deniedPermissions: [] }, 'financial_revenue'));
  assert.throws(() => requireExportRole({ roles: ['Admin'], deniedPermissions: [] }, 'something_else'), { status: 403 });
});

test('identity-service role codes map onto the reporting role names', async () => {
  const { toReportingRole } = await import('../src/middleware/auth.js');
  assert.deepEqual(['ADMIN', 'DOCTOR', 'LABORATORY', 'PHARMACY', 'NURSE', 'CASHIER'].map(toReportingRole),
    ['Admin', 'Doctor', 'Laboratory', 'Pharmacist', 'Nurse', 'Cashier']);
  assert.equal(toReportingRole('Admin'), 'Admin');
  assert.equal(toReportingRole('PATIENT'), 'PATIENT');
});

test('plain-http JWKS and a non-TLS database need explicit opt-ins', () => {
  const base = {
    DATABASE_URL: 'postgresql://db.example.test/reporting?sslmode=require',
    JWT_JWKS_URL: 'http://identity-service:3002/api/v1/auth/jwks',
    JWT_ISSUER: 'identity-svc',
  };
  assert.throws(() => loadConfig(base), /must use HTTPS/);
  assert.throws(() => loadConfig({ ...base, JWKS_ALLOW_HTTP: 'yes' }), /must use HTTPS/);
  assert.ok(loadConfig({ ...base, JWKS_ALLOW_HTTP: 'true' }));
  assert.ok(loadConfig({ ...base, JWT_JWKS_URL: 'http://localhost:3002/jwks' }));
  const noTls = { ...base, JWKS_ALLOW_HTTP: 'true', DATABASE_URL: 'postgres://clinic:clinic@postgres:5432/clinic_care' };
  assert.throws(() => loadConfig(noTls), /must require PostgreSQL TLS/);
  assert.equal(loadConfig({ ...noTls, DATABASE_TLS_DISABLED_HOST: 'postgres' }).databaseTls, false);
  assert.equal(loadConfig({ ...base, JWKS_ALLOW_HTTP: 'true' }).databaseTls, true);
  // The local exception never follows DATABASE_URL to another server, nor overrides a URL that asks for TLS.
  const neon = 'postgresql://user:pw@ep-x.eu-central-1.aws.neon.tech/db?sslmode=verify-full';
  assert.equal(loadConfig({ ...noTls, DATABASE_URL: neon, DATABASE_TLS_DISABLED_HOST: 'postgres' }).databaseTls, true);
  assert.throws(() => loadConfig({ ...noTls, DATABASE_URL: 'postgres://u:p@db.example.test/x', DATABASE_TLS_DISABLED_HOST: 'postgres' }),
    /must require PostgreSQL TLS/);
  assert.equal(loadConfig({ ...noTls, DATABASE_URL: 'postgres://u:p@postgres/x?sslmode=require', DATABASE_TLS_DISABLED_HOST: 'postgres' }).databaseTls, true);
});

test('clinical roles cannot access financial report data through the application service', async () => {
  let financialQueries = 0;
  const repository = {
    getRevenue: async () => { financialQueries += 1; return {}; },
    projectionStatus: async () => ({ status: 'NO_EVENTS' }),
    recordGeneration: async () => {},
  };
  const service = new ReportingService(repository, config);
  await assert.rejects(service.revenue({ id: 'doctor-1', roles: ['Doctor'] }, {
    startDate: '2024-01-01',
    endDate: '2024-01-02',
  }), { status: 403, code: 'ERR_FORBIDDEN' });
  assert.equal(financialQueries, 0);
  assert.throws(() => requireExportRole({ roles: ['Doctor'] }, 'financial_revenue'), { status: 403 });
});

test('dashboard repository call receives only the role-authorized metric flags', async () => {
  let received;
  const repository = {
    getDashboard: async (options) => {
      received = options;
      return { metrics: {}, trends: [], coverage: {} };
    },
    projectionStatus: async () => ({ status: 'NO_EVENTS' }),
    recordGeneration: async () => {},
  };
  const service = new ReportingService(repository, config);
  await service.dashboard({ id: 'lab-user', roles: ['Lab'], correlationId: 'corr-1' }, { days: 7 });
  assert.equal(received.includeLab, true);
  assert.equal(received.includeFinancial, false);
  assert.equal(received.includeClinical, false);
  assert.equal(received.includeExecutive, false);
});

test('Laboratory role alias is authorized and empty projections are not reported as zero activity', async () => {
  let auditEntry;
  const repository = {
    getLabTat: async () => ({ testsByType: [] }),
    projectionStatus: async () => ({ status: 'NO_EVENTS' }),
    recordGeneration: async (entry) => { auditEntry = entry; },
  };
  const service = new ReportingService(repository, config);
  const result = await service.labTat({
    id: 'lab-user',
    roles: ['Laboratory'],
    correlationId: 'corr-2',
  }, { startDate: '2024-01-01', endDate: '2024-01-02' });
  assert.equal(result.data.testsByType.length, 0);
  assert.equal(result.meta.projection.status, 'NO_EVENTS');
  assert.equal(auditEntry.reportType, 'lab_tat');
  assert.equal(auditEntry.correlationId, 'corr-2');
});

test('queue wait-time report is Admin-only', async () => {
  let queries = 0;
  const service = new ReportingService({
    getWaitTimes: async () => { queries += 1; return { byDay: [], departmentBreakdown: 'UNAVAILABLE' }; },
    projectionStatus: async () => ({ status: 'HAS_EVENTS' }),
    recordGeneration: async () => {},
  }, config);
  const filters = { startDate: '2024-01-01', endDate: '2024-01-02' };
  await assert.rejects(service.waitTimes({ id: 'doctor', roles: ['Doctor'] }, filters), { status: 403 });
  assert.equal(queries, 0);
  const result = await service.waitTimes({ id: 'admin', roles: ['Admin'], correlationId: 'corr-3' }, filters);
  assert.equal(result.data.departmentBreakdown, 'UNAVAILABLE');
  assert.equal(queries, 1);
});

test('action veto runs before role checks and leaves other reporting actions available', () => {
  const restrictedAdmin = { roles: ['Admin'], deniedPermissions: ['REPORT_FINANCIAL_REVENUE'] };
  let denied;
  requireRoles('REPORT_FINANCIAL_REVENUE', 'Admin')( { user: restrictedAdmin }, {}, (error) => { denied = error; });
  assert.equal(denied?.status, 403);

  let unaffected;
  requireRoles('REPORT_DASHBOARD', 'Admin')( { user: restrictedAdmin }, {}, (error) => { unaffected = error; });
  assert.equal(unaffected, undefined);

  let roleDenied;
  requireRoles('REPORT_FINANCIAL_REVENUE', 'Admin')( { user: { roles: ['Doctor'], deniedPermissions: [] } }, {}, (error) => { roleDenied = error; });
  assert.equal(roleDenied?.status, 403);
});

test('a present allow-list blocks role-permitted reports it omits', () => {
  let allowedError;
  requireRoles('REPORT_DASHBOARD', 'Admin')({
    user: {
      roles: ['Admin'],
      permissions: ['register', 'search', 'BOOK_APPOINTMENT', 'CHECK_IN', 'VIEW_QUEUE'],
      deniedPermissions: [],
    },
  }, {}, (error) => { allowedError = error; });
  assert.equal(allowedError?.status, 403);
});

test('event projection is idempotent and conflicting event-id reuse is rejected', async () => {
  const events = new Map();
  let factsInserted = 0;
  const client = {
    async query(sql, values = []) {
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rowCount: 0, rows: [] };
      if (sql.includes('INSERT INTO reporting_event_inbox')) {
        if (events.has(values[0])) return { rowCount: 0, rows: [] };
        events.set(values[0], values[5]);
        return { rowCount: 1, rows: [{ event_id: values[0] }] };
      }
      if (sql.startsWith('SELECT payload_hash')) {
        return { rowCount: 1, rows: [{ payload_hash: events.get(values[0]) }] };
      }
      if (sql.includes('INSERT INTO daily_patient_registration_facts')) {
        factsInserted += 1;
        return { rowCount: 1, rows: [] };
      }
      throw new Error('Unexpected repository query in fake database');
    },
    release() {},
  };
  const repository = new ReportingRepository({ connect: async () => client });
  const event = {
    eventId: randomUUID(),
    eventType: 'patient.registered.v1',
    occurredAt: '2024-01-01T10:00:00Z',
    correlationId: randomUUID(),
    data: { sex: 'FEMALE', ageCohort: '25-49' },
  };
  assert.deepEqual(await consumeEvent(repository, event, 'Africa/Douala'), { duplicate: false });
  assert.deepEqual(await consumeEvent(repository, event, 'Africa/Douala'), { duplicate: true });
  await assert.rejects(consumeEvent(repository, {
    ...event,
    data: { sex: 'MALE', ageCohort: '25-49' },
  }, 'Africa/Douala'), { status: 409, code: 'ERR_CONFLICT' });
  assert.equal(factsInserted, 1);
});

test('event projection rejects unapproved extra fields rather than persisting possible identifiers', async () => {
  let called = false;
  const repository = { projectEvent: async () => { called = true; } };
  await assert.rejects(consumeEvent(repository, {
    eventId: randomUUID(),
    eventType: 'patient.registered.v1',
    occurredAt: '2024-01-01T10:00:00Z',
    correlationId: randomUUID(),
    data: { sex: 'FEMALE', ageCohort: '25-49', patientId: 'patient-secret' },
  }, 'Africa/Douala'), { status: 400 });
  assert.equal(called, false);
  await assert.rejects(consumeEvent(repository, {
    eventId: randomUUID(),
    eventType: 'patient.registered.v1',
    occurredAt: '2024-02-31T10:00:00Z',
    correlationId: randomUUID(),
    data: { sex: 'FEMALE', ageCohort: '25-49' },
  }, 'Africa/Douala'), { status: 400 });
});

test('export formats include metadata and protect CSV spreadsheet formulas', async (t) => {
  const common = {
    reportType: 'pharmacy',
    data: {
      topDispensedMedications: [{
        medicationCode: 'MED-1',
        medicationName: '=HYPERLINK("https://example.test")',
        dispensedQuantity: '4',
      }],
    },
    filters: { startDate: '2024-01-01', endDate: '2024-01-02' },
    language: 'EN',
    generatedAt: new Date('2024-01-03T12:00:00Z'),
    generatedBy: 'user-1',
    clinicName: 'Clinic',
  };

  const csv = await renderExport({ ...common, format: 'CSV' });
  const csvText = csv.buffer.toString('utf8');
  assert.match(csvText, /Generated by user ID/);
  assert.match(csvText, /'=HYPERLINK/);
  const frenchCsv = await renderExport({ ...common, format: 'CSV', language: 'FR' });
  assert.match(frenchCsv.buffer.toString('utf8'), /Rapport/);

  const xlsx = await renderExport({ ...common, format: 'XLSX' });
  assert.equal(xlsx.buffer.subarray(0, 2).toString('ascii'), 'PK');
  const waitXlsx = await renderExport({
    ...common,
    reportType: 'queue_wait_times',
    data: { byDay: [{ date: '2024-01-01', averageWaitMinutes: '12.5' }] },
    format: 'XLSX',
  });
  assert.equal(waitXlsx.buffer.subarray(0, 2).toString('ascii'), 'PK');

  const pdf = await renderExport({ ...common, format: 'PDF' });
  assert.equal(pdf.buffer.subarray(0, 4).toString('ascii'), '%PDF');
  const frenchPdf = await renderExport({ ...common, format: 'PDF', language: 'FR' });
  assert.equal(frenchPdf.buffer.subarray(0, 4).toString('ascii'), '%PDF');
  const frenchXlsx = await renderExport({ ...common, format: 'XLSX', language: 'FR' });
  assert.equal(frenchXlsx.buffer.subarray(0, 2).toString('ascii'), 'PK');
  t.diagnostic('CSV, XLSX, and English/French PDF renderers returned valid file signatures.');
});

test('OpenAPI contract parses and documents unique operations for report routes', async () => {
  const yaml = await readFile(new URL('../openapi/openapi.yaml', import.meta.url), 'utf8');
  const openapi = YAML.parse(yaml);
  assert.equal(openapi.openapi, '3.0.3');
  const operationIds = Object.values(openapi.paths)
    .flatMap((path) => Object.values(path))
    .filter((operation) => operation && typeof operation === 'object' && operation.operationId)
    .map((operation) => operation.operationId);
  assert.equal(new Set(operationIds).size, operationIds.length);
  assert.ok(openapi.paths['/api/v1/reports/financial/revenue']);
  assert.ok(openapi.paths['/api/v1/reports/operations/wait-times']);
  assert.ok(openapi.paths['/api/v1/reports/export']);
});
