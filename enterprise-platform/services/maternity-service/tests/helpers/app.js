import { randomUUID } from 'node:crypto';
import { createApp } from '../../src/app.js';
import { createMaternityService } from '../../src/services/maternity.service.js';
import { createMemoryModel, createFakePatientClient } from './memory-model.js';

export const STAFF_ID = '11111111-1111-4111-8111-111111111111';
export const PATIENT_ID = '22222222-2222-4222-8222-222222222222';
export const CORRELATION_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

export function createTestContext(overrides = {}) {
  const models = overrides.models ?? createMemoryModel();
  const patientClient = overrides.patientClient ?? createFakePatientClient();
  patientClient.patients?.set(PATIENT_ID, {
    patientId: PATIENT_ID, sex: 'FEMALE', status: 'ACTIVE', phoneNumber: '+237670000000',
  });
  const config = {
    clinicTimezone: 'Africa/Douala',
    ancProtocols: [],
    remindersEnabled: false,
    upcomingReminderHours: 24,
    missedReminderHours: 48,
    partographEnabled: false,
    partographTemplate: null,
    deliveryCaptureEnabled: false,
    apiDocsEnabled: true,
    ...overrides.config,
  };
  const logger = { info() {}, warn() {}, error() {} };
  const verifyToken = async (token) => {
    if (token === 'patient-token') throw new Error('wrong audience');
    const role = token.startsWith('role:') ? token.slice(5) : 'NURSE';
    if (!['NURSE', 'DOCTOR', 'ADMIN', 'CASHIER', 'LABORATORY', 'PHARMACY'].includes(role)) throw new Error('invalid role');
    return { userId: STAFF_ID, role };
  };
  const outboxWakeups = [];
  const service = createMaternityService({
    models, patientClient, config, wakeOutbox: () => outboxWakeups.push(true),
  });
  const app = createApp({ config, models, service, verifyToken, logger });
  return { app, models, patientClient, config, service, outboxWakeups, randomUUID };
}

export function headers(role = 'NURSE') {
  return {
    authorization: `Bearer role:${role}`,
    'correlation-id': CORRELATION_ID,
  };
}

export function daysAgo(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}
