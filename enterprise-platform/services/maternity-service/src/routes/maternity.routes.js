import { Router } from 'express';
import { authorize } from '../authenticate.js';

export function maternityRoutes(controller, auditDenied) {
  const router = Router();
  const allow = (action) => authorize(action, { auditDenied });
  const run = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

  router.post('/pregnancies', allow('ENROL_PREGNANCY'), run(controller.enroll));
  router.get('/pregnancies', allow('VIEW_PREGNANCY'), run(controller.listPregnancies));
  router.get('/pregnancies/:pregnancyId', allow('VIEW_PREGNANCY'), run(controller.summary));
  router.post('/pregnancies/:pregnancyId/visits', allow('RECORD_ANC_VISIT'), run(controller.recordVisit));
  router.get('/pregnancies/:pregnancyId/visits', allow('VIEW_PREGNANCY'), run(controller.listVisits));
  router.post('/pregnancies/:pregnancyId/schedule/recalculate', allow('RECORD_ANC_VISIT'), run(controller.recalculateSchedule));
  router.post('/labour-episodes', allow('RECORD_LABOUR'), run(controller.openLabour));
  router.post('/labour-episodes/:labourEpisodeId/observations', allow('RECORD_LABOUR'), run(controller.recordObservation));
  router.get('/labour-episodes/:labourEpisodeId/partograph/print', allow('RECORD_LABOUR'), run(controller.printPartograph));
  router.post('/pregnancies/:pregnancyId/delivery', allow('RECORD_LABOUR'), run(controller.recordDelivery));
  return router;
}
