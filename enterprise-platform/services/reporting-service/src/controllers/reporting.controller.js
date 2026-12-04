import { ReportingRepository } from '../repositories/reporting.repository.js';
import { ReportingService } from '../services/reporting.service.js';
import { renderExport } from '../services/export.service.js';
import { consumeEvent } from '../events/subscribers/reporting.subscriber.js';
import { AppError } from '../utils/errors.js';
import { validateExportBody, validateReportQuery } from '../middleware/validate.js';

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

export function createReportingController(pool, config) {
  const repository = new ReportingRepository(pool);
  const service = new ReportingService(repository, config);

  function principal(req) {
    return { ...req.user, correlationId: req.correlationId };
  }

  return {
    dashboard: asyncRoute(async (req, res) => {
      const filters = validateReportQuery('dashboard', req.query);
      res.json(await service.dashboard(principal(req), filters));
    }),
    attendance: asyncRoute(async (req, res) => {
      const filters = validateReportQuery('attendance', req.query);
      res.json(await service.attendance(principal(req), filters));
    }),
    morbidity: asyncRoute(async (req, res) => {
      const filters = validateReportQuery('morbidity', req.query);
      res.json(await service.morbidity(principal(req), filters));
    }),
    revenue: asyncRoute(async (req, res) => {
      const filters = validateReportQuery('revenue', req.query);
      res.json(await service.revenue(principal(req), filters));
    }),
    labTat: asyncRoute(async (req, res) => {
      const filters = validateReportQuery('lab', req.query);
      res.json(await service.labTat(principal(req), filters));
    }),
    pharmacy: asyncRoute(async (req, res) => {
      const filters = validateReportQuery('pharmacy', req.query);
      res.json(await service.pharmacy(principal(req), filters));
    }),
    waitTimes: asyncRoute(async (req, res) => {
      const filters = validateReportQuery('waitTimes', req.query);
      res.json(await service.waitTimes(principal(req), filters));
    }),
    export: asyncRoute(async (req, res) => {
      const request = validateExportBody(req.body);
      const file = await service.export(principal(req), request, req.correlationId, renderExport);
      res.set({
        'content-type': file.contentType,
        'content-disposition': `attachment; filename="${file.filename}"`,
        'cache-control': 'no-store',
        'x-export-id': file.exportId,
      });
      res.status(200).send(file.buffer);
    }),
    ready: asyncRoute(async (req, res, next) => {
      try {
        await pool.query('SELECT 1');
        await repository.checkReady();
        res.json({ status: 'ready', service: 'reporting-service', meta: { correlationId: req.correlationId } });
      } catch {
        next(new AppError(503, 'ERR_DEPENDENCY_UNAVAILABLE', 'Reporting database or schema is unavailable'));
      }
    }),
    consumeEvent: (event) => consumeEvent(repository, event, config.clinicTimeZone),
  };
}
