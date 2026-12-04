import { sendSuccess } from '../http/envelope.js';
import { createTest, deactivateTest, getTest, listTests, updateTest } from '../services/catalogue-service.js';
import { validateCreateTest, validateListTests, validateTestId, validateUpdateTest } from '../validators/catalogue-validators.js';
import { actorOf } from './context.js';

export const catalogueController = (deps) => {
  const wake = () => deps.outbox?.wake();
  return {
    list: async (req, res) => sendSuccess(req, res, await listTests(deps, validateListTests(req.query))),
    get: async (req, res) => sendSuccess(req, res, await getTest(deps, validateTestId(req.params))),
    create: async (req, res) => { sendSuccess(req, res, await createTest(deps, validateCreateTest(req.body), actorOf(req)), 201); wake(); },
    update: async (req, res) => {
      const { testId, changes } = validateUpdateTest(req.params, req.body);
      sendSuccess(req, res, await updateTest(deps, testId, changes, actorOf(req)));
      wake();
    },
    deactivate: async (req, res) => { sendSuccess(req, res, await deactivateTest(deps, validateTestId(req.params), actorOf(req))); wake(); },
  };
};
