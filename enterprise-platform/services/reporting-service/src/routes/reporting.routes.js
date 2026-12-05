import { Router } from 'express';
import { createReportingController } from '../controllers/reporting.controller.js';
import { requireRoles } from '../middleware/auth.js';

export function createReportingRoutes(pool, config) {
  const router = Router();
  const controller = createReportingController(pool, config);
  router.get('/dashboard', requireRoles('REPORT_DASHBOARD', 'Admin', 'Doctor', 'Lab', 'Laboratory', 'Pharmacist'), controller.dashboard);
  router.get('/clinical/attendance', requireRoles('REPORT_CLINICAL_ATTENDANCE', 'Admin', 'Doctor'), controller.attendance);
  router.get('/clinical/morbidity', requireRoles('REPORT_CLINICAL_MORBIDITY', 'Admin', 'Doctor'), controller.morbidity);
  router.get('/financial/revenue', requireRoles('REPORT_FINANCIAL_REVENUE', 'Admin'), controller.revenue);
  router.get('/operations/lab-tat', requireRoles('REPORT_LAB_TAT', 'Admin', 'Lab', 'Laboratory'), controller.labTat);
  router.get('/operations/pharmacy', requireRoles('REPORT_PHARMACY', 'Admin', 'Pharmacist'), controller.pharmacy);
  router.get('/operations/wait-times', requireRoles('REPORT_WAIT_TIMES', 'Admin'), controller.waitTimes);
  router.post('/export', requireRoles('REPORT_EXPORT', 'Admin', 'Doctor'), controller.export);
  return { router, controller };
}
