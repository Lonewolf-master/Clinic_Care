import { randomUUID } from 'node:crypto';
import { AppError } from '../utils/errors.js';
import { clinicDate } from '../utils/dates.js';
import { requireExportRole } from '../middleware/validate.js';

const REPORT_ROLES = {
  dashboard: ['Admin', 'Doctor', 'Lab', 'Laboratory', 'Pharmacist'],
  attendance: ['Admin', 'Doctor'],
  morbidity: ['Admin', 'Doctor'],
  revenue: ['Admin'],
  lab: ['Admin', 'Lab', 'Laboratory'],
  pharmacy: ['Admin', 'Pharmacist'],
  waitTimes: ['Admin'],
};

function authorize(user, report) {
  if (!user?.roles?.some((role) => REPORT_ROLES[report].includes(role))) {
    throw new AppError(403, 'ERR_FORBIDDEN', 'You are not authorized to access this report');
  }
}

export class ReportingService {
  constructor(repository, config) {
    this.repository = repository;
    this.config = config;
  }

  async response(user, report, data, filters) {
    authorize(user, report);
    const projection = await this.repository.projectionStatus();
    if (projection.status === 'NO_EVENTS') {
      if (report === 'dashboard') {
        data.metrics = Object.fromEntries(Object.keys(data.metrics).map((key) => [key, null]));
        if (Object.hasOwn(data.metrics, 'topDiagnoses')) data.metrics.topDiagnoses = [];
        data.trends = data.trends.map((row) => Object.fromEntries(
          Object.keys(row).map((key) => [key, key === 'date' ? row[key] : null]),
        ));
      } else if (report === 'attendance') {
        data.totalCompletedEncounters = null;
        data.breakdown = [];
        data.registrations = [];
      } else if (report === 'morbidity') {
        data.diagnoses = [];
      } else if (report === 'revenue') {
        data.collectedXaf = null;
        data.byPaymentMethod = [];
      } else if (report === 'lab') {
        data.testsByType = [];
      } else if (report === 'pharmacy') {
        data.topDispensedMedications = [];
      }
    }
    const reportTypes = {
      dashboard: 'dashboard',
      attendance: 'clinical_attendance',
      morbidity: 'clinical_morbidity',
      revenue: 'financial_revenue',
      lab: 'lab_tat',
      pharmacy: 'pharmacy',
      waitTimes: 'queue_wait_times',
    };
    await this.repository.recordGeneration({
      generationId: randomUUID(),
      userId: user.id,
      reportType: reportTypes[report],
      filters,
      generatedAt: new Date(),
      correlationId: user.correlationId,
    });
    return {
      data,
      meta: {
        correlationId: user.correlationId,
        projection,
      },
    };
  }

  async dashboard(user, filters) {
    authorize(user, 'dashboard');
    const includeFinancial = user.roles.includes('Admin');
    const includeLab = includeFinancial || user.roles.some((role) => ['Lab', 'Laboratory'].includes(role));
    const includePharmacy = includeFinancial || user.roles.includes('Pharmacist');
    const includeClinical = user.roles.some((role) => ['Admin', 'Doctor'].includes(role));
    const today = clinicDate(new Date(), this.config.clinicTimeZone);
    const data = await this.repository.getDashboard({
      today,
      days: filters.days,
      includeFinancial,
      includeClinical,
      includeLab,
      includePharmacy,
      includeExecutive: user.roles.includes('Admin'),
    });
    return this.response(user, 'dashboard', data, filters);
  }

  async attendance(user, filters) {
    authorize(user, 'attendance');
    const data = await this.repository.getAttendance(filters);
    return this.response(user, 'attendance', data, filters);
  }

  async morbidity(user, filters) {
    authorize(user, 'morbidity');
    const data = await this.repository.getMorbidity(filters);
    return this.response(user, 'morbidity', data, filters);
  }

  async revenue(user, filters) {
    authorize(user, 'revenue');
    const data = await this.repository.getRevenue(filters);
    return this.response(user, 'revenue', data, filters);
  }

  async labTat(user, filters) {
    authorize(user, 'lab');
    const data = await this.repository.getLabTat(filters);
    return this.response(user, 'lab', data, filters);
  }

  async pharmacy(user, filters) {
    authorize(user, 'pharmacy');
    const data = await this.repository.getPharmacy(filters);
    return this.response(user, 'pharmacy', data, filters);
  }

  async waitTimes(user, filters) {
    authorize(user, 'waitTimes');
    const data = await this.repository.getWaitTimes(filters);
    return this.response(user, 'waitTimes', data, filters);
  }

  async export(user, request, correlationId, renderExport) {
    requireExportRole(user, request.reportType);
    const reportKey = {
      clinical_attendance: 'attendance',
      clinical_morbidity: 'morbidity',
      financial_revenue: 'revenue',
      lab_tat: 'lab',
      pharmacy: 'pharmacy',
      queue_wait_times: 'waitTimes',
    }[request.reportType];
    const data = await {
      attendance: () => this.repository.getAttendance(request.filters),
      morbidity: () => this.repository.getMorbidity(request.filters),
      revenue: () => this.repository.getRevenue(request.filters),
      lab: () => this.repository.getLabTat(request.filters),
      pharmacy: () => this.repository.getPharmacy(request.filters),
      waitTimes: () => this.repository.getWaitTimes(request.filters),
    }[reportKey]();

    const projection = await this.repository.projectionStatus();
    if (projection.status === 'NO_EVENTS') {
      if (request.reportType === 'financial_revenue') {
        data.collectedXaf = null;
        data.byPaymentMethod = [];
      } else if (request.reportType === 'clinical_attendance') {
        data.breakdown = [];
      } else if (request.reportType === 'clinical_morbidity') {
        data.diagnoses = [];
      } else if (request.reportType === 'lab_tat') {
        data.testsByType = [];
      } else if (request.reportType === 'pharmacy') {
        data.topDispensedMedications = [];
      } else if (request.reportType === 'queue_wait_times') {
        data.byDay = [];
      }
    }
    const generatedAt = new Date();
    const rendered = await renderExport({
      reportType: request.reportType,
      data,
      filters: request.filters,
      format: request.format,
      language: request.language,
      generatedAt,
      generatedBy: user.id,
      clinicName: this.config.clinicName,
      projectionStatus: projection.status,
    });
    const exportId = randomUUID();
    await this.repository.recordExport({
      exportId,
      userId: user.id,
      reportType: request.reportType,
      filters: request.filters,
      format: request.format,
      language: request.language,
      generatedAt,
      correlationId,
    });
    return {
      ...rendered,
      filename: `report-${request.reportType}-${request.filters.startDate}-${request.filters.endDate}.${request.format.toLowerCase()}`,
      exportId,
    };
  }
}
