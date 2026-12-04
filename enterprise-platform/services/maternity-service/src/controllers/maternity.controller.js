import { sendSuccess } from '../http/envelope.js';

function requestContext(req) {
  return {
    actorId: req.user.userId,
    role: req.user.role,
    token: req.staffToken,
    correlationId: req.id,
    sourceIp: req.ip,
  };
}

export function maternityController(service) {
  return {
    async enroll(req, res) {
      const result = await service.enroll(req.body, requestContext(req), req.get('idempotency-key'));
      return sendSuccess(req, res, result, result.idempotentReplay ? 200 : 201);
    },
    async listPregnancies(req, res) {
      const result = await service.listPregnancies(req.query.patientId, req.query, requestContext(req));
      const { rows, total, page, pageSize } = result;
      return sendSuccess(req, res, rows, 200, { total, page, pageSize });
    },
    async summary(req, res) {
      return sendSuccess(req, res, await service.getSummary(req.params.pregnancyId, requestContext(req)));
    },
    async recordVisit(req, res) {
      const result = await service.recordVisit(
        req.params.pregnancyId, req.body, requestContext(req), req.get('idempotency-key'),
      );
      return sendSuccess(req, res, result, result.idempotentReplay ? 200 : 201);
    },
    async listVisits(req, res) {
      const result = await service.listVisits(req.params.pregnancyId, req.query, requestContext(req));
      const { rows, total, page, pageSize } = result;
      return sendSuccess(req, res, rows, 200, { total, page, pageSize });
    },
    async recalculateSchedule(req, res) {
      const result = await service.recalculateSchedule(
        req.params.pregnancyId, req.body, requestContext(req), req.get('idempotency-key'),
      );
      return sendSuccess(req, res, result, result.idempotentReplay ? 200 : 201);
    },
    async openLabour(req, res) {
      const result = await service.openLabourEpisode(req.body, requestContext(req), req.get('idempotency-key'));
      return sendSuccess(req, res, result, result.idempotentReplay ? 200 : 201);
    },
    async recordObservation(req, res) {
      const result = await service.recordPartographObservation(
        req.params.labourEpisodeId, req.body, requestContext(req), req.get('idempotency-key'),
      );
      return sendSuccess(req, res, result, result.idempotentReplay ? 200 : 201);
    },
    async printPartograph(req, res) {
      return sendSuccess(req, res, await service.printablePartograph(req.params.labourEpisodeId, requestContext(req)));
    },
    async recordDelivery(req, res) {
      const result = await service.recordDelivery(
        req.params.pregnancyId, req.body, requestContext(req), req.get('idempotency-key'),
      );
      return sendSuccess(req, res, result, result.idempotentReplay ? 200 : 201);
    },
  };
}
