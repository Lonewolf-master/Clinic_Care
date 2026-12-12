import { describe, expect, it, vi } from 'vitest';
import { HttpEventBus, TOPICS, createEventBus } from '../src/events/event-bus.js';
import { loadConfig } from '../src/config.js';
import { NOTIFICATION_ALLOWED_FIELDS, buildBookedPayload, buildCancelledPayload } from '../src/events/payloads.js';

const clinic = { name: 'Santé Plus Polyclinic', phone: '+237233000000' };
const CLINICAL_FIELDS = ['reason', 'diagnosis', 'notes', 'clinicalNotes', 'medications', 'medication'];

// Deliberately pass clinical data in, to prove the builders drop it.
const appointment = {
  appointmentId: 'a1', patientId: 'p1', doctorId: 'd1',
  appointmentDate: '2027-03-01', timeSlot: '09:00', appointmentType: 'OPD',
  reason: 'Chest pain, suspected angina', diagnosis: 'I20.9', notes: 'secret', medications: ['aspirin'],
  cancellationReason: 'PATIENT_REQUEST',
};
const patient = { patientName: 'Ngwa Miracleanne Fomunyam', patientPhone: '+237670000000', diagnosis: 'x' };
const doctor = { doctorName: 'Dr. Ngwa', notes: 'y' };

describe('BR-APT-08 / SRS-SEC-13 notification payloads', () => {
  it('appointment.booked carries only logistics fields', () => {
    const payload = buildBookedPayload({ appointment, patient, doctor, clinic });
    expect(payload).toEqual({
      appointmentId: 'a1', patientId: 'p1', patientName: 'Ngwa Miracleanne Fomunyam',
      patientPhone: '+237670000000', doctorName: 'Dr. Ngwa', appointmentDate: '2027-03-01',
      timeSlot: '09:00', clinicName: clinic.name, clinicPhone: clinic.phone,
    });
  });

  it('appointment.cancelled adds cancellationReason and nothing clinical', () => {
    const payload = buildCancelledPayload({ appointment, patient, doctor, clinic });
    expect(payload.cancellationReason).toBe('PATIENT_REQUEST');
    for (const key of Object.keys(payload)) expect(NOTIFICATION_ALLOWED_FIELDS).toContain(key);
  });

  it('never includes reason, diagnosis, notes or medications', () => {
    for (const payload of [
      buildBookedPayload({ appointment, patient, doctor, clinic }),
      buildCancelledPayload({ appointment, patient, doctor, clinic }),
    ]) {
      for (const field of CLINICAL_FIELDS) expect(payload).not.toHaveProperty(field);
      expect(JSON.stringify(payload)).not.toMatch(/angina|I20\.9|secret|aspirin/);
    }
  });

  it('booked payload omits cancellationReason', () => {
    expect(buildBookedPayload({ appointment, patient, doctor, clinic })).not.toHaveProperty('cancellationReason');
  });

  it('keeps patientPhone null when the patient has no phone', () => {
    const payload = buildBookedPayload({ appointment, patient: { patientName: 'A', patientPhone: null }, doctor, clinic });
    expect(payload.patientPhone).toBeNull();
  });
});

describe('event bus drivers (OD-08)', () => {
  const quietLogger = { info: vi.fn(), warn: vi.fn() };

  it('HttpEventBus POSTs to the consumer for the topic', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    const bus = new HttpEventBus({
      services: { notification: 'http://notify' },
      internalServiceToken: 'internal-token',
      fetchImpl,
      logger: quietLogger,
    });
    const result = await bus.publish(TOPICS.BOOKED, { appointmentId: 'a1' });
    expect(result.delivered).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe('http://notify/internal/events');
    expect(init.headers).toMatchObject({
      'x-internal-token': 'internal-token',
      'x-service-name': 'appointment-svc',
    });
    expect(JSON.parse(init.body)).toMatchObject({
      eventType: 'appointment.booked',
      source: 'appointment-svc',
      data: {},
    });
    expect(JSON.parse(init.body)).not.toHaveProperty('payload');
  });

  it('parks supported events when their consumer URL is not configured', async () => {
    const fetchImpl = vi.fn();
    const bus = new HttpEventBus({ services: {}, fetchImpl, logger: quietLogger });
    await expect(bus.publish(TOPICS.BOOKED, {})).resolves.toMatchObject({ delivered: false, reason: 'NO_CONSUMER_URL' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('parks topics without an approved consumer instead of sending them to an incompatible endpoint', async () => {
    const fetchImpl = vi.fn();
    const bus = new HttpEventBus({
      services: { clinical: 'http://clinical', reporting: 'http://reporting' },
      internalServiceToken: 'internal-token',
      fetchImpl,
      logger: quietLogger,
    });
    await expect(bus.publish(TOPICS.STARTED, {})).resolves.toMatchObject({ delivered: false, reason: 'NO_CONSUMER' });
    await expect(bus.publish(TOPICS.COMPLETED, {})).resolves.toMatchObject({ delivered: false, reason: 'NO_CONSUMER' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('does not make unauthenticated internal requests', async () => {
    const fetchImpl = vi.fn();
    const bus = new HttpEventBus({ services: { notification: 'http://notify' }, fetchImpl, logger: quietLogger });
    await expect(bus.publish(TOPICS.BOOKED, {})).resolves.toMatchObject({ delivered: false, reason: 'AUTH_NOT_CONFIGURED' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('HttpEventBus never throws when delivery fails', async () => {
    const bus = new HttpEventBus({
      services: { notification: 'http://notify' },
      internalServiceToken: 'internal-token',
      fetchImpl: vi.fn(async () => { throw new Error('ECONNREFUSED'); }),
      logger: quietLogger,
    });
    await expect(bus.publish(TOPICS.BOOKED, {})).resolves.toMatchObject({ delivered: false, reason: 'DELIVERY_FAILED' });
  });

  it('uses the approved HTTP transport and rejects unimplemented broker modes', () => {
    expect(createEventBus(loadConfig({ APPOINTMENT_EVENT_BUS_MODE: 'http' }))).toBeInstanceOf(HttpEventBus);
    expect(() => loadConfig({ APPOINTMENT_EVENT_BUS_MODE: 'async' })).toThrow(/deferred under OD-08/);
  });

  it('requires an internal service token when production HTTP delivery is configured', () => {
    expect(() => loadConfig({
      NODE_ENV: 'production',
      NOTIFICATION_SVC_URL: 'http://notification-service:3008',
    })).toThrow(/INTERNAL_SERVICE_TOKEN/);
    expect(loadConfig({
      NODE_ENV: 'production',
      NOTIFICATION_SVC_URL: 'http://notification-service:3008',
      INTERNAL_SERVICE_TOKEN: 'x'.repeat(32),
    }).internalServiceToken).toBe('x'.repeat(32));
  });
});
