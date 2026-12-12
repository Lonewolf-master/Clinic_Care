import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from './api';

type Language = 'en' | 'fr';
type ReportType =
  | 'clinical_attendance'
  | 'clinical_morbidity'
  | 'financial_revenue'
  | 'lab_tat'
  | 'pharmacy'
  | 'queue_wait_times';
type ExportFormat = 'CSV' | 'PDF' | 'XLSX';

interface ExportRequest {
  reportType: ReportType;
  startDate: string;
  endDate: string;
  format: ExportFormat;
  language: 'EN' | 'FR';
}

const reports: Array<{ type: ReportType; permission: string; en: string; fr: string }> = [
  { type: 'clinical_attendance', permission: 'REPORT_CLINICAL_ATTENDANCE', en: 'Clinical attendance', fr: 'Fréquentation clinique' },
  { type: 'clinical_morbidity', permission: 'REPORT_CLINICAL_MORBIDITY', en: 'Clinical morbidity', fr: 'Morbidité clinique' },
  { type: 'financial_revenue', permission: 'REPORT_FINANCIAL_REVENUE', en: 'Financial revenue', fr: 'Recettes financières' },
  { type: 'lab_tat', permission: 'REPORT_LAB_TAT', en: 'Laboratory turnaround', fr: 'Délais du laboratoire' },
  { type: 'pharmacy', permission: 'REPORT_PHARMACY', en: 'Pharmacy dispensing', fr: 'Délivrance pharmaceutique' },
  { type: 'queue_wait_times', permission: 'REPORT_WAIT_TIMES', en: 'Queue wait times', fr: 'Temps d’attente' },
];

const copy = {
  en: {
    back: 'Back to reports',
    eyebrow: 'Reporting',
    title: 'Export a report',
    description: 'Choose a report and a date range. Only reports allowed for your account are listed.',
    report: 'Report',
    startDate: 'Start date',
    endDate: 'End date',
    format: 'File format',
    submit: 'Generate and download',
    submitting: 'Generating report…',
    required: 'Choose a report and enter both dates.',
    invalidRange: 'The end date must not be earlier than the start date.',
    noToken: 'Your access token is missing. Sign in again.',
    noReports: 'Your account has no report available for export.',
    failed: 'The report could not be generated.',
    success: 'Report downloaded.',
    requestFailed: (status: number) => `Report export failed (HTTP ${status}).`,
  },
  fr: {
    back: 'Retour aux rapports',
    eyebrow: 'Rapports',
    title: 'Exporter un rapport',
    description: 'Choisissez un rapport et une période. Seuls les rapports autorisés pour votre compte sont affichés.',
    report: 'Rapport',
    startDate: 'Date de début',
    endDate: 'Date de fin',
    format: 'Format du fichier',
    submit: 'Générer et télécharger',
    submitting: 'Génération du rapport…',
    required: 'Choisissez un rapport et saisissez les deux dates.',
    invalidRange: 'La date de fin ne peut pas précéder la date de début.',
    noToken: 'Votre jeton d’accès est absent. Reconnectez-vous.',
    noReports: 'Aucun rapport n’est disponible pour votre compte.',
    failed: 'Le rapport n’a pas pu être généré.',
    success: 'Rapport téléchargé.',
    requestFailed: (status: number) => `Échec de l’export du rapport (HTTP ${status}).`,
  },
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getErrorMessage(payload: unknown, status: number, language: Language): string {
  if (isRecord(payload)) {
    const error = isRecord(payload.error) ? payload.error : payload;
    if (typeof error.message === 'string' && error.message.trim()) return error.message;
  }
  return copy[language].requestFailed(status);
}

function exportFileName(disposition: string | null, request: ExportRequest): string {
  const declared = disposition?.match(/filename="?([^";]+)"?/i)?.[1];
  const extension = request.format.toLowerCase();
  return (declared ?? `cliniccare-${request.reportType}-${request.startDate}-${request.endDate}.${extension}`)
    .replace(/[\\/:*?"<>|]/g, '_');
}

export function ReportExportPage({
  language,
  permissions,
  backTo,
}: {
  language: Language;
  permissions: string[];
  backTo: string;
}) {
  const text = copy[language];
  const availableReports = reports.filter((report) => permissions.includes(report.permission));
  const [reportType, setReportType] = useState<ReportType | ''>(() => availableReports[0]?.type ?? '');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [format, setFormat] = useState<ExportFormat>('CSV');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!reportType || !startDate || !endDate) {
      setError(text.required);
      return;
    }
    if (endDate < startDate) {
      setError(text.invalidRange);
      return;
    }
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) {
      setError(text.noToken);
      return;
    }

    const request: ExportRequest = {
      reportType,
      startDate,
      endDate,
      format,
      language: language === 'fr' ? 'FR' : 'EN',
    };
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/reports/export`, {
        method: 'POST',
        headers: {
          Accept: 'text/csv, application/pdf, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        throw new Error(getErrorMessage(payload, response.status, language));
      }

      const blob = await response.blob();
      if (blob.size === 0) throw new Error(text.failed);
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = exportFileName(response.headers.get('content-disposition'), request);
      anchor.click();
      URL.revokeObjectURL(objectUrl);
      const exportId = response.headers.get('x-export-id');
      setNotice(exportId ? `${text.success} (${exportId})` : text.success);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : text.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="portal-workspace page-enter">
      <Link to={backTo} className="portal-back-link">← {text.back}</Link>
      <header className="portal-section-heading workspace-heading">
        <div>
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{text.title}</h1>
          <p>{text.description}</p>
        </div>
      </header>
      <section className="admin-panel report-export-panel" aria-label={text.title}>
        {!availableReports.length ? (
          <p>{text.noReports}</p>
        ) : (
          <form className="identity-form-grid" onSubmit={(event) => { void submit(event); }}>
            <label>
              <span>{text.report}</span>
              <select
                value={reportType}
                onChange={(event) => {
                  const selected = availableReports.find((report) => report.type === event.target.value);
                  if (selected) setReportType(selected.type);
                }}
              >
                {availableReports.map((report) => (
                  <option value={report.type} key={report.type}>{report[language]}</option>
                ))}
              </select>
            </label>
            <label>
              <span>{text.startDate}</span>
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </label>
            <label>
              <span>{text.endDate}</span>
              <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </label>
            <label>
              <span>{text.format}</span>
              <select
                value={format}
                onChange={(event) => {
                  if (event.target.value === 'CSV' || event.target.value === 'PDF' || event.target.value === 'XLSX') {
                    setFormat(event.target.value);
                  }
                }}
              >
                <option value="CSV">CSV</option>
                <option value="PDF">PDF</option>
                <option value="XLSX">XLSX</option>
              </select>
            </label>
            {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
            {notice && <p className="identity-alert identity-alert-success" role="status">{notice}</p>}
            <button type="submit" className="button button-primary" disabled={busy}>
              {busy ? text.submitting : text.submit}
            </button>
          </form>
        )}
        {!availableReports.length && error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
        {!availableReports.length && notice && <p className="identity-alert identity-alert-success" role="status">{notice}</p>}
      </section>
    </div>
  );
}
