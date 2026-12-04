// WHAT: Synchronizes offline registrations idempotently and independently.
// COVERS: CMP-PAT-012, FR-SYN-07, OPEN(DEC-PAT-12)
// USES: patient.service and offline registration models
import { AppError } from '../domain/errors.js';

export function createOfflineRegistrationService({ patientService, models, clock }) {
  return {
    async sync(operations, actor) {
      if (!Array.isArray(operations) || operations.length < 1 || operations.length > 100) {
        throw new AppError('ERR_VALIDATION', 'Provide between one and 100 operations.');
      }
      const ordered = operations.map((operation, index) => ({ operation: operation ?? {}, index }))
        .sort((a, b) => new Date(a.operation.createdAt) - new Date(b.operation.createdAt));
      const results = {};
      const seen = new Map();
      for (const { operation, index } of ordered) {
        const provisionalId = operation.provisionalPatientId;
        const key = operation.idempotencyKey;
        const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(provisionalId ?? '');
        const validDate = typeof operation.createdAt === 'string' && !Number.isNaN(Date.parse(operation.createdAt));
        if (typeof key !== 'string' || !key.trim() || !validId || !validDate || !operation.payload || typeof operation.payload !== 'object') {
          const outputKey = provisionalId || `operation-${index}`;
          results[outputKey] = { status: 'REJECTED', replayed: false, errors: [{ field: 'operation', code: 'INVALID_FORMAT', message: 'Invalid offline operation.' }] };
          continue;
        }
        if (seen.has(key)) {
          results[provisionalId] = { ...seen.get(key), replayed: true };
          continue;
        }
        try {
          const previous = await models.offlineRegistration.get(key)
            ?? await models.offlineRegistration.get(provisionalId);
          if (previous) {
            const result = { ...previous.result, replayed: true };
            results[provisionalId] = result; seen.set(key, result); continue;
          }
          const result = await models.withTransaction(async (tx) => {
            const { patient, existing } = await patientService.register(operation.payload, actor, {
              channel: 'OFFLINE_TABLET', clinicIdAssignedAt: clock.now().toISOString(), provisionalPatientId: provisionalId, tx
            });
            const accepted = { status: 'ACCEPTED', patientId: patient.patientId, clinicId: patient.clinicId, replayed: existing };
            await tx.offlineRegistration.insert(key, { provisionalPatientId: provisionalId, idempotencyKey: key, patientId: patient.patientId, status: 'ACCEPTED', createdOfflineAt: operation.createdAt, processedAt: clock.now().toISOString(), result: accepted });
            return accepted;
          });
          results[provisionalId] = result; seen.set(key, result);
          await patientService.audit('OFFLINE_REGISTRATION', actor, result.patientId, { outcome: 'ACCEPTED' });
        } catch (error) {
          if (error.code === 'ERR_DUPLICATE_CANDIDATES') {
            const result = { status: 'CONFLICT', replayed: false, candidates: error.details?.candidates ?? [] };
            results[provisionalId] = result; seen.set(key, result);
          } else if (error.code === 'ERR_VALIDATION') {
            const result = { status: 'REJECTED', replayed: false, errors: error.fields ?? [] };
            results[provisionalId] = result; seen.set(key, result);
          } else {
            results[provisionalId] = { status: 'REJECTED', replayed: false, errors: [] };
          }
          await patientService.audit('OFFLINE_REGISTRATION', actor, null, { outcome: results[provisionalId].status }, 'FAILURE');
        }
      }
      return { results };
    }
  };
}
