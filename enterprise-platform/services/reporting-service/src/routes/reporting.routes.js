import { Router } from 'express';
import { createReportingController } from '../controllers/reporting.controller.js';
import { requireRoles } from '../middleware/auth.js';

export function createReportingRoutes(pool, config) {
  const router = Router();
  const controller = createReportingController(pool, config);
  router.get('/dashboard', requireRoles('Admin', 'Doctor', 'Lab', 'Laboratory', 'Pharmacist'), controller.dashboard);
  router.get('/clinical/attendance', requireRoles('Admin', 'Doctor'), controller.attendance);
  router.get('/clinical/morbidity', requireRoles('Admin', 'Doctor'), controller.morbidity);
  router.get('/financial/revenue', requireRoles('Admin'), controller.revenue);
  router.get('/operations/lab-tat', requireRoles('Admin', 'Lab', 'Laboratory'), controller.labTat);
  router.get('/operations/pharmacy', requireRoles('Admin', 'Pharmacist'), controller.pharmacy);
  router.get('/operations/wait-times', requireRoles('Admin'), controller.waitTimes);
  router.post('/export', requireRoles('Admin', 'Doctor'), controller.export);
  return { router, controller };
}
