import { sendSuccess } from '../http/envelope.js';
import { getLabRequest, listLabRequests, receiveLabRequest, updateStatus } from '../services/lab-request-service.js';
import { validateLabRequestEvent, validateLabRequestId, validateStatusUpdate, validateWorklist } from '../validators/lab-request-validators.js';
import { actorOf } from './context.js';

export const labRequestController = (deps) => {
  const wake = () => deps.outbox?.wake();
  return {
    list: async (req, res) => sendSuccess(req, res, await listLabRequests(deps, validateWorklist(req.query), actorOf(req))),
    get: async (req, res) => { sendSuccess(req, res, await getLabRequest(deps, validateLabRequestId(req.params), actorOf(req))); wake(); },
    updateStatus: async (req, res) => {
      const { id, input } = validateStatusUpdate(req.params, req.body);
      sendSuccess(req, res, await updateStatus(deps, id, input, actorOf(req)));
      wake();
    },
    /** POST /api/v1/internal/events — 201 applied, 200 repeat delivery (SRS-INT-28). */
    receiveEvent: async (req, res) => {
      const result = await receiveLabRequest(deps, validateLabRequestEvent(req.body));
      sendSuccess(req, res, result, result.applied ? 201 : 200);
    },
  };
};
