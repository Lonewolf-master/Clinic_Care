import { sendSuccess } from '../http/envelope.js';
import { t } from '../http/i18n.js';
import {
  enterResult, generateReport, getLabRequest, listLabRequests, receiveLabRequest, updateStatus, validateResult,
} from '../services/lab-request-service.js';
import {
  validateLabRequestEvent, validateLabRequestId, validateResultEntry, validateStatusUpdate, validateValidation, validateWorklist,
} from '../validators/lab-request-validators.js';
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
    /** 200 either way: saved, or an out-of-range warning to confirm (SRS-ERR-06, api.md). */
    enterResult: async (req, res) => {
      const { id, input } = validateResultEntry(req.params, req.body);
      const result = await enterResult(deps, id, input, actorOf(req));
      if (!result.saved) {
        const { messageKey, ...warning } = result;
        const unit = warning.refRangeUnit ?? '';
        return sendSuccess(req, res, { ...warning, message: t(req, messageKey, { low: warning.refRangeLow ?? '', high: warning.refRangeHigh ?? '', unit }).replace(' )', ')') });
      }
      sendSuccess(req, res, { saved: true, ...result.labRequest });
      return wake();
    },
    validate: async (req, res) => {
      const { id, input } = validateValidation(req.params, req.body);
      sendSuccess(req, res, await validateResult(deps, id, input, actorOf(req)));
      wake();
    },
    /** FR-LAB-05 — printable HTML; never cached (PHI). */
    report: async (req, res) => {
      const html = await generateReport(deps, validateLabRequestId(req.params), actorOf(req));
      res.set('Cache-Control', 'no-store').type('html').send(html);
      wake();
    },
    /** POST /api/v1/internal/events — 201 applied, 200 repeat delivery (SRS-INT-28). */
    receiveEvent: async (req, res) => {
      const result = await receiveLabRequest(deps, validateLabRequestEvent(req.body));
      sendSuccess(req, res, result, result.applied ? 201 : 200);
    },
  };
};
