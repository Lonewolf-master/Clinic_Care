import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from './api';

type Language = 'en' | 'fr';

interface PatientRecord {
  patientId: string;
  name: string;
  status: string;
}

interface SearchResult {
  items: PatientRecord[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface SearchRequest {
  query: string;
  page: number;
}

const PAGE_SIZE = 20;

const copy = {
  en: {
    eyebrow: 'Patient registry',
    title: 'Search patient records',
    intro: 'Find an authorized patient record using a name, patient ID, ClinicCare ID, phone number, or date of birth.',
    back: 'Back to workflow',
    queryLabel: 'Search',
    placeholder: 'Enter a name, ID, phone number, or date of birth',
    queryHint: 'Names can be searched partially. Other values are matched by the PatientService search rules.',
    search: 'Search records',
    searching: 'Searching…',
    required: 'Enter a search term to find patient records.',
    noToken: 'Your access token is missing. Sign in again before searching patient records.',
    privacy: 'Patient information is sensitive. Use only records required for your authorized work.',
    loading: 'Loading patient records…',
    noSearch: 'Enter a search term above to begin.',
    noResults: 'No patient records matched this search.',
    totalLabel: 'records found',
    page: 'Page',
    of: 'of',
    previous: 'Previous',
    next: 'Next',
    patientId: 'Patient ID',
    name: 'Patient name',
    status: 'Status',
    openRecord: 'Open record',
    active: 'Active',
    inactive: 'Inactive',
    deactivated: 'Deactivated',
    unknown: 'Unknown',
    invalidResponse: 'The patient search returned an invalid response.',
    requestFailed: (status: number) => `Patient search failed (HTTP ${status}).`,
  },
  fr: {
    eyebrow: 'Registre des patients',
    title: 'Rechercher des dossiers patients',
    intro: 'Trouvez un dossier autorisé par nom, identifiant patient, identifiant ClinicCare, téléphone ou date de naissance.',
    back: 'Retour au flux de travail',
    queryLabel: 'Recherche',
    placeholder: 'Saisissez un nom, identifiant, téléphone ou date de naissance',
    queryHint: 'Les noms peuvent être recherchés partiellement. Les autres valeurs suivent les règles du service PatientService.',
    search: 'Rechercher',
    searching: 'Recherche en cours…',
    required: 'Saisissez un critère pour rechercher les dossiers patients.',
    noToken: 'Votre jeton d’accès est absent. Reconnectez-vous avant de rechercher des dossiers patients.',
    privacy: 'Les renseignements sur les patients sont sensibles. Consultez uniquement les dossiers nécessaires à votre travail autorisé.',
    loading: 'Chargement des dossiers patients…',
    noSearch: 'Saisissez un critère ci-dessus pour commencer.',
    noResults: 'Aucun dossier patient ne correspond à cette recherche.',
    totalLabel: 'dossiers trouvés',
    page: 'Page',
    of: 'sur',
    previous: 'Précédent',
    next: 'Suivant',
    patientId: 'Identifiant patient',
    name: 'Nom du patient',
    status: 'Statut',
    openRecord: 'Ouvrir le dossier',
    active: 'Actif',
    inactive: 'Inactif',
    deactivated: 'Désactivé',
    unknown: 'Inconnu',
    invalidResponse: 'La recherche de patients a renvoyé une réponse invalide.',
    requestFailed: (status: number) => `Échec de la recherche des patients (HTTP ${status}).`,
  },
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePatient(value: unknown): PatientRecord {
  if (!isRecord(value) || typeof value.patientId !== 'string' || typeof value.status !== 'string') {
    throw new Error('invalid patient record');
  }

  const name = typeof value.name === 'string'
    ? value.name
    : [value.firstName, value.lastName].filter((part): part is string => typeof part === 'string' && part.length > 0).join(' ');
  if (!name) throw new Error('invalid patient record');

  return { patientId: value.patientId, name, status: value.status };
}

function parseSearchResult(value: unknown): SearchResult {
  if (!isRecord(value) || value.status !== 'success' || !isRecord(value.meta)) {
    throw new Error('invalid patient search response');
  }

  const data = value.data;
  const items = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.items)
      ? data.items
      : null;
  const pagination = isRecord(data) && isRecord(data.pagination) ? data.pagination : value.meta;
  if (!items) throw new Error('invalid patient search response');

  const page = pagination.page;
  const pageSize = pagination.pageSize;
  const total = pagination.total;
  const totalPages = pagination.totalPages;
  if (
    typeof page !== 'number' || page < 1 ||
    typeof pageSize !== 'number' || pageSize < 1 ||
    typeof total !== 'number' || total < 0 ||
    (totalPages !== undefined && (typeof totalPages !== 'number' || totalPages < 0))
  ) {
    throw new Error('invalid patient search pagination');
  }

  return {
    items: items.map(parsePatient),
    page,
    pageSize,
    total,
    totalPages: typeof totalPages === 'number' ? Math.max(1, totalPages) : Math.max(1, Math.ceil(total / pageSize)),
  };
}

function apiErrorMessage(payload: unknown, status: number, language: Language) {
  if (isRecord(payload)) {
    const error = isRecord(payload.error) ? payload.error : payload;
    if (typeof error.message === 'string' && error.message.trim()) return error.message;
  }
  return copy[language].requestFailed(status);
}

export function PatientSearchPage({
  language,
  backTo,
}: {
  language: Language;
  backTo: string;
}) {
  const text = copy[language];
  const [query, setQuery] = useState('');
  const [request, setRequest] = useState<SearchRequest | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const searchTerm = query.trim();
    if (!searchTerm) {
      setResult(null);
      setError(text.required);
      return;
    }
    setError('');
    setRequest({ query: searchTerm, page: 1 });
  }

  function changePage(page: number) {
    if (!request || page < 1 || page > (result?.totalPages ?? 1)) return;
    setError('');
    setRequest({ query: request.query, page });
  }

  useEffect(() => {
    if (!request) return undefined;
    const controller = new AbortController();
    let active = true;

    async function searchPatients() {
      setLoading(true);
      setError('');
      setResult(null);
      const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
      if (!token) {
        setError(text.noToken);
        setLoading(false);
        return;
      }

      const url = new URL(`${API_BASE_URL}/api/v1/PatientServices`, window.location.origin);
      url.searchParams.set('q', request.query);
      url.searchParams.set('page', String(request.page));
      url.searchParams.set('pageSize', String(PAGE_SIZE));

      try {
        const response = await fetch(url.toString(), {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) throw new Error(apiErrorMessage(payload, response.status, language));
        let parsed: SearchResult;
        try {
          parsed = parseSearchResult(payload);
        } catch {
          throw new Error(text.invalidResponse);
        }
        if (active) setResult(parsed);
      } catch (requestError) {
        if (active && !controller.signal.aborted) {
          setError(requestError instanceof Error
            ? requestError.message
            : text.invalidResponse);
        }
      } finally {
        if (active && !controller.signal.aborted) setLoading(false);
      }
    }

    void searchPatients();
    return () => {
      active = false;
      controller.abort();
    };
  }, [language, request]);

  function statusLabel(status: string) {
    const normalized = status.toLowerCase();
    if (normalized === 'active') return text.active;
    if (normalized === 'inactive') return text.inactive;
    if (normalized === 'deactivated') return text.deactivated;
    return status || text.unknown;
  }

  function statusClass(status: string) {
    const normalized = status.toLowerCase();
    return ['active', 'inactive', 'deactivated'].includes(normalized) ? normalized : 'unknown';
  }

  return (
    <div className="portal-workspace patient-search-workspace page-enter">
      <Link to={backTo} className="portal-back-link">← {text.back}</Link>
      <header className="portal-section-heading workspace-heading patient-search-heading">
        <div>
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{text.title}</h1>
          <p>{text.intro}</p>
        </div>
      </header>

      <section className="patient-search-panel admin-panel" aria-label={text.title}>
        <form className="patient-search-form" onSubmit={submit}>
          <label htmlFor="patient-search-query">
            <span>{text.queryLabel}</span>
            <input
              id="patient-search-query"
              aria-label={text.queryLabel}
              autoComplete="off"
              placeholder={text.placeholder}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-describedby="patient-search-hint"
            />
          </label>
          <p id="patient-search-hint" className="patient-search-hint">{text.queryHint}</p>
          <button type="submit" className="button button-primary" disabled={loading}>
            {loading ? text.searching : text.search}
          </button>
        </form>

        <p className="patient-search-privacy">{text.privacy}</p>
        {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
        {loading && <p className="admin-loading" role="status">{text.loading}</p>}

        {result && (
          <>
            <div className="patient-search-results-summary" role="status">
              <strong>{result.total}</strong> {text.totalLabel}
            </div>
            <div className="admin-table-scroll">
              <table className="admin-users-table patient-search-results">
                <thead>
                  <tr><th>{text.patientId}</th><th>{text.name}</th><th>{text.status}</th><th>{text.openRecord}</th></tr>
                </thead>
                <tbody>
                  {result.items.map((patient) => (
                    <tr key={patient.patientId}>
                      <td><code>{patient.patientId}</code></td>
                      <td><strong>{patient.name}</strong></td>
                      <td><span className={`status-pill status-${statusClass(patient.status)}`}>{statusLabel(patient.status)}</span></td>
                      <td><Link to={`${backTo}?tab=patient-detail&patientId=${encodeURIComponent(patient.patientId)}`}>{text.openRecord}</Link></td>
                    </tr>
                  ))}
                  {!result.items.length && <tr><td colSpan={4} className="admin-empty">{text.noResults}</td></tr>}
                </tbody>
              </table>
            </div>
            <nav className="admin-pagination patient-search-pagination" aria-label={`${text.page} navigation`}>
              <span>{text.page} {result.page} {text.of} {result.totalPages}</span>
              <button
                type="button"
                className="button button-secondary"
                disabled={loading || result.page <= 1}
                onClick={() => changePage(result.page - 1)}
              >
                {text.previous}
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={loading || result.page >= result.totalPages}
                onClick={() => changePage(result.page + 1)}
              >
                {text.next}
              </button>
            </nav>
          </>
        )}
        {!request && !loading && !error && <p className="patient-search-empty">{text.noSearch}</p>}
      </section>
    </div>
  );
}
