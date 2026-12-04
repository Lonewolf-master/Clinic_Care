import { Router } from 'express';
import { authorize } from '../authenticate.js';

const READ = ['DOCTOR', 'NURSE', 'ADMIN'];
const CLINICAL = ['DOCTOR', 'NURSE'];

export function maternityRoutes(controller, auditDenied) {
  const router = Router();
  const allow = (roles) => authorize(roles, { auditDenied });
  const run = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

  router.post('/pregnancies', allow(CLINICAL), run(controller.enroll));
  router.get('/pregnancies', allow(READ), run(controller.listPregnancies));
  router.get('/pregnancies/:pregnancyId', allow(READ), run(controller.summary));
  router.post('/pregnancies/:pregnancyId/visits', allow(CLINICAL), run(controller.recordVisit));
  router.get('/pregnancies/:pregnancyId/visits', allow(READ), run(controller.listVisits));
  router.post('/pregnancies/:pregnancyId/schedule/recalculate', allow(CLINICAL), run(controller.recalculateSchedule));
  router.post('/labour-episodes', allow(CLINICAL), run(controller.openLabour));
  router.post('/labour-episodes/:labourEpisodeId/observations', allow(CLINICAL), run(controller.recordObservation));
  router.get('/labour-episodes/:labourEpisodeId/partograph/print', allow(CLINICAL), run(controller.printPartograph));
  router.post('/pregnancies/:pregnancyId/delivery', allow(CLINICAL), run(controller.recordDelivery));
  return router;
}
