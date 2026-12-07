import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from './api';

type Language = 'en' | 'fr';
export type MaternityMode = 'records' | 'enrol' | 'visit' | 'labour';
type View = 'pregnancies' | 'summary' | 'enrol' | 'visit' | 'labour';

/** Action codes signed into the identity token; maternity-service enforces the same codes on every request. */
export const MATERNITY_PERMISSIONS = {
  view: 'VIEW_PREGNANCY',
  enrol: 'ENROL_PREGNANCY',
  visit: 'RECORD_ANC_VISIT',
  labour: 'RECORD_LABOUR',
} as const;

interface Patient { patientId: string; name: string; clinicId?: string; status?: string }
interface Pregnancy {
  pregnancyId: string; patientId: string; enrollmentDate: string; lmpDate: string; eddDate: string;
  eddProvenance?: string; gravidity: number; parity: number; bloodGroup?: string | null;
  rhesusFactor?: string | null; previousObstetricHistory?: string | null; status: string;
}
interface Summary extends Pregnancy {
  latestRisk?: { riskFlag: boolean; visitDate: string; riskDescription?: string } | null;
  schedule?: { scheduledDates?: Array<{ visitNumber: number; gestationalAgeWeeks: number; date?: string; scheduledDate?: string }> } | null;
}
interface Visit {
  visitId: string; visitNumber: number; visitDate: string; gestationalAgeWeeks: number;
  observations?: Record<string, unknown>; riskFlag: boolean; riskDescription?: string | null; nextVisitDate?: string | null;
}
interface ApiFailure { status: number; code: string; message: string; fields: Record<string, string>; details?: unknown }

const copy = {
  en: {
    eyebrow: 'Maternity & antenatal care',
    titles: { records: 'Pregnancy records', enrol: 'Enrol a pregnancy', visit: 'Record an ANC visit', labour: 'Labour & delivery' },
    intros: {
      records: 'Find the patient, then open her pregnancy record, antenatal visits and risk status.',
      enrol: 'Find the registered patient, then open her antenatal record.',
      visit: 'Find the patient, choose the pregnancy, then record the antenatal visit.',
      labour: 'Find the patient, choose the pregnancy, then open a labour episode and record the delivery.',
    },
    back: 'Back to workflow',
    privacy: 'Maternity records are sensitive clinical information. Open only the records your current care requires.',
    noToken: 'Your access token is missing. Sign in again to continue.',
    requestFailed: (status: number) => `The maternity service could not complete the request (HTTP ${status}).`,
    invalidResponse: 'The maternity service returned an unexpected response.',
    forbidden: 'Your account is not allowed to perform this maternity action.',
    unavailable: 'The maternity service is unavailable. Try again shortly.',
    patientStep: 'Patient',
    searchLabel: 'Find the patient',
    searchPlaceholder: 'Name, ClinicCare ID, phone number or date of birth',
    search: 'Search',
    searching: 'Searching…',
    noMatches: 'No patient records matched this search.',
    select: 'Select',
    idLabel: 'Or enter the patient ID',
    useId: 'Use this ID',
    invalidId: 'Enter a valid patient ID (UUID).',
    selected: 'Selected patient',
    change: 'Change patient',
    pregnancies: 'Pregnancies',
    noPregnancies: 'No pregnancy is recorded for this patient.',
    loading: 'Loading…',
    enrolled: 'Enrolled', lmp: 'LMP', edd: 'EDD', gp: 'G / P', status: 'Status',
    open: 'Open', choose: 'Choose',
    enrolNew: 'Enrol a new pregnancy',
    statusLabels: { ACTIVE: 'Active', DELIVERED: 'Delivered', TERMINATED: 'Terminated', LOST_TO_FOLLOW_UP: 'Lost to follow-up' } as Record<string, string>,
    // enrolment
    lmpDate: 'Last menstrual period (LMP)',
    eddDate: 'Expected delivery date (EDD)',
    calculateEdd: 'Calculate EDD as LMP + 280 days',
    gravidity: 'Gravidity', parity: 'Parity',
    bloodGroup: 'Blood group', rhesus: 'Rhesus factor',
    history: 'Previous obstetric history',
    vocabularyNote: 'Blood group, rhesus and history are free text until the clinic approves a vocabulary (OD-MAT-01).',
    required: 'Required',
    enrol: 'Enrol pregnancy', enrolling: 'Enrolling…',
    enrolSuccess: 'Pregnancy enrolled.',
    openRecord: 'Open the pregnancy record',
    ineligible: 'This patient does not meet the maternity eligibility requirement.',
    patientNotFound: 'This patient was not found in the patient registry.',
    // summary
    record: 'Pregnancy record',
    provenance: { CLINICIAN_ENTERED: 'entered by clinician', LMP_PLUS_280: 'LMP + 280 days' } as Record<string, string>,
    latestRisk: 'Latest risk', noRisk: 'No risk flagged at a visit.', riskOn: 'Risk flagged on',
    schedule: 'ANC schedule', noSchedule: 'No ANC schedule is configured for this pregnancy.',
    visitN: 'Visit', weeks: 'weeks',
    visits: 'Antenatal visits', noVisits: 'No antenatal visit recorded yet.',
    date: 'Date', ga: 'GA (weeks)', risk: 'Risk', next: 'Next visit', yes: 'Yes', no: 'No',
    recordVisit: 'Record an ANC visit', labourDelivery: 'Labour & delivery', backToList: 'All pregnancies for this patient',
    backToRecord: 'Back to the pregnancy record',
    // visit
    visitNumber: 'Visit number', visitDate: 'Visit date and time', gaWeeks: 'Gestational age (weeks)',
    gaHint: 'Calculated from LMP; adjust if dated otherwise.',
    observations: 'Observations',
    obs: {
      weightKg: 'Weight (kg)', bloodPressure: 'Blood pressure', fundalHeightCm: 'Fundal height (cm)',
      foetalHeartRateBpm: 'Foetal heart rate (bpm)', presentation: 'Presentation', foetalMovements: 'Foetal movements',
      oedema: 'Oedema', urineProtein: 'Urine protein', urineGlucose: 'Urine glucose', haemoglobin: 'Haemoglobin',
    } as Record<string, string>,
    riskFlag: 'Flag this pregnancy as at risk', riskDescription: 'Risk description',
    clinicalNotes: 'Clinical notes', nextVisitDate: 'Next visit date',
    saveVisit: 'Save visit', saving: 'Saving…', visitSaved: 'Antenatal visit recorded.',
    earlyTitle: 'This visit is earlier than the ANC schedule',
    earlyBody: (n: number, expected: number, given: number) => `Visit ${n} is scheduled from ${expected} weeks; this visit is at ${given} weeks. Confirm it and give a reason to save it.`,
    confirmEarly: 'I confirm this early visit', overrideReason: 'Reason for the early visit',
    // labour
    labourDisabled: 'Labour, partograph and delivery capture are switched off until the clinic approves the clinical standard. Nothing was saved.',
    openEpisode: 'Open a labour episode', startedAt: 'Labour started at', location: 'Location',
    openingEpisode: 'Opening…', episodeOpen: 'Labour episode open',
    partograph: 'Partograph observation', observedAt: 'Observed at',
    partographNote: 'Units and ranges follow the clinic’s approved partograph; numbers are sent as numbers, other entries as text.',
    part: {
      cervicalDilation: 'Cervical dilation', foetalDescent: 'Foetal descent', uterineContractions: 'Uterine contractions',
      maternalPulse: 'Maternal pulse', foetalHeartRate: 'Foetal heart rate', liquor: 'Liquor', moulding: 'Moulding',
      oxytocin: 'Oxytocin', drugs: 'Drugs', urine: 'Urine',
    } as Record<string, string>,
    saveObservation: 'Save observation', observationSaved: 'Partograph observation recorded.', observationsCount: 'observations recorded in this episode',
    atLeastOne: 'Enter at least one observation.',
    delivery: 'Delivery outcome', deliveredAt: 'Delivered at', mode: 'Mode of delivery', birthWeight: 'Birth weight',
    birthWeightHint: 'Record in the unit the clinic uses; the unit is pending approval (OD-MAT-01).',
    babySex: 'Baby’s sex', apgar1: 'APGAR at 1 minute', apgar5: 'APGAR at 5 minutes', complications: 'Complications',
    linkEpisode: 'Linked to the open labour episode',
    saveDelivery: 'Record delivery', deliverySaved: 'Delivery recorded.',
    wholeNumber: 'Enter a whole number.', number: 'Enter a number.',
  },
  fr: {
    eyebrow: 'Maternité et soins prénatals',
    titles: { records: 'Dossiers de grossesse', enrol: 'Inscrire une grossesse', visit: 'Consigner une visite prénatale', labour: 'Travail et accouchement' },
    intros: {
      records: 'Recherchez la patiente, puis ouvrez son dossier de grossesse, ses visites prénatales et son niveau de risque.',
      enrol: 'Recherchez la patiente enregistrée, puis ouvrez son dossier prénatal.',
      visit: 'Recherchez la patiente, choisissez la grossesse, puis consignez la visite prénatale.',
      labour: 'Recherchez la patiente, choisissez la grossesse, puis ouvrez un épisode de travail et consignez l’accouchement.',
    },
    back: 'Retour au flux de travail',
    privacy: 'Les dossiers de maternité sont des informations cliniques sensibles. N’ouvrez que les dossiers nécessaires aux soins en cours.',
    noToken: 'Votre jeton d’accès est absent. Reconnectez-vous pour continuer.',
    requestFailed: (status: number) => `Le service de maternité n’a pas pu traiter la demande (HTTP ${status}).`,
    invalidResponse: 'Le service de maternité a renvoyé une réponse inattendue.',
    forbidden: 'Votre compte n’est pas autorisé à effectuer cette action de maternité.',
    unavailable: 'Le service de maternité est indisponible. Réessayez bientôt.',
    patientStep: 'Patiente',
    searchLabel: 'Rechercher la patiente',
    searchPlaceholder: 'Nom, identifiant ClinicCare, téléphone ou date de naissance',
    search: 'Rechercher',
    searching: 'Recherche…',
    noMatches: 'Aucun dossier patient ne correspond à cette recherche.',
    select: 'Choisir',
    idLabel: 'Ou saisissez l’identifiant patient',
    useId: 'Utiliser cet identifiant',
    invalidId: 'Saisissez un identifiant patient valide (UUID).',
    selected: 'Patiente sélectionnée',
    change: 'Changer de patiente',
    pregnancies: 'Grossesses',
    noPregnancies: 'Aucune grossesse n’est enregistrée pour cette patiente.',
    loading: 'Chargement…',
    enrolled: 'Inscription', lmp: 'DDR', edd: 'DPA', gp: 'G / P', status: 'Statut',
    open: 'Ouvrir', choose: 'Choisir',
    enrolNew: 'Inscrire une nouvelle grossesse',
    statusLabels: { ACTIVE: 'En cours', DELIVERED: 'Accouchée', TERMINATED: 'Interrompue', LOST_TO_FOLLOW_UP: 'Perdue de vue' } as Record<string, string>,
    lmpDate: 'Date des dernières règles (DDR)',
    eddDate: 'Date prévue d’accouchement (DPA)',
    calculateEdd: 'Calculer la DPA : DDR + 280 jours',
    gravidity: 'Gestité', parity: 'Parité',
    bloodGroup: 'Groupe sanguin', rhesus: 'Rhésus',
    history: 'Antécédents obstétricaux',
    vocabularyNote: 'Groupe sanguin, rhésus et antécédents restent en texte libre jusqu’à l’approbation d’un vocabulaire (OD-MAT-01).',
    required: 'Obligatoire',
    enrol: 'Inscrire la grossesse', enrolling: 'Inscription…',
    enrolSuccess: 'Grossesse inscrite.',
    openRecord: 'Ouvrir le dossier de grossesse',
    ineligible: 'Cette patiente ne répond pas aux critères d’éligibilité de la maternité.',
    patientNotFound: 'Cette patiente est introuvable dans le registre des patients.',
    record: 'Dossier de grossesse',
    provenance: { CLINICIAN_ENTERED: 'saisie par le clinicien', LMP_PLUS_280: 'DDR + 280 jours' } as Record<string, string>,
    latestRisk: 'Dernier risque', noRisk: 'Aucun risque signalé lors d’une visite.', riskOn: 'Risque signalé le',
    schedule: 'Calendrier prénatal', noSchedule: 'Aucun calendrier prénatal n’est configuré pour cette grossesse.',
    visitN: 'Visite', weeks: 'semaines',
    visits: 'Visites prénatales', noVisits: 'Aucune visite prénatale consignée.',
    date: 'Date', ga: 'AG (semaines)', risk: 'Risque', next: 'Prochaine visite', yes: 'Oui', no: 'Non',
    recordVisit: 'Consigner une visite prénatale', labourDelivery: 'Travail et accouchement', backToList: 'Toutes les grossesses de la patiente',
    backToRecord: 'Retour au dossier de grossesse',
    visitNumber: 'Numéro de visite', visitDate: 'Date et heure de la visite', gaWeeks: 'Âge gestationnel (semaines)',
    gaHint: 'Calculé à partir de la DDR ; ajustez si la datation diffère.',
    observations: 'Observations',
    obs: {
      weightKg: 'Poids (kg)', bloodPressure: 'Tension artérielle', fundalHeightCm: 'Hauteur utérine (cm)',
      foetalHeartRateBpm: 'Bruits du cœur fœtal (bpm)', presentation: 'Présentation', foetalMovements: 'Mouvements fœtaux',
      oedema: 'Œdèmes', urineProtein: 'Protéinurie', urineGlucose: 'Glycosurie', haemoglobin: 'Hémoglobine',
    } as Record<string, string>,
    riskFlag: 'Signaler cette grossesse à risque', riskDescription: 'Description du risque',
    clinicalNotes: 'Notes cliniques', nextVisitDate: 'Date de la prochaine visite',
    saveVisit: 'Enregistrer la visite', saving: 'Enregistrement…', visitSaved: 'Visite prénatale consignée.',
    earlyTitle: 'Cette visite précède le calendrier prénatal',
    earlyBody: (n: number, expected: number, given: number) => `La visite ${n} est prévue à partir de ${expected} semaines ; cette visite est à ${given} semaines. Confirmez-la et indiquez un motif pour l’enregistrer.`,
    confirmEarly: 'Je confirme cette visite anticipée', overrideReason: 'Motif de la visite anticipée',
    labourDisabled: 'La saisie du travail, du partogramme et de l’accouchement est désactivée jusqu’à l’approbation du standard clinique. Rien n’a été enregistré.',
    openEpisode: 'Ouvrir un épisode de travail', startedAt: 'Début du travail', location: 'Lieu',
    openingEpisode: 'Ouverture…', episodeOpen: 'Épisode de travail ouvert',
    partograph: 'Observation du partogramme', observedAt: 'Observé le',
    partographNote: 'Unités et plages selon le partogramme approuvé par la clinique ; les nombres sont envoyés comme nombres, le reste comme texte.',
    part: {
      cervicalDilation: 'Dilatation du col', foetalDescent: 'Descente fœtale', uterineContractions: 'Contractions utérines',
      maternalPulse: 'Pouls maternel', foetalHeartRate: 'Rythme cardiaque fœtal', liquor: 'Liquide amniotique', moulding: 'Chevauchement',
      oxytocin: 'Ocytocine', drugs: 'Médicaments', urine: 'Urines',
    } as Record<string, string>,
    saveObservation: 'Enregistrer l’observation', observationSaved: 'Observation du partogramme consignée.', observationsCount: 'observations consignées dans cet épisode',
    atLeastOne: 'Saisissez au moins une observation.',
    delivery: 'Issue de l’accouchement', deliveredAt: 'Accouchement le', mode: 'Mode d’accouchement', birthWeight: 'Poids de naissance',
    birthWeightHint: 'Saisissez dans l’unité utilisée par la clinique ; l’unité reste à approuver (OD-MAT-01).',
    babySex: 'Sexe du bébé', apgar1: 'APGAR à 1 minute', apgar5: 'APGAR à 5 minutes', complications: 'Complications',
    linkEpisode: 'Lié à l’épisode de travail ouvert',
    saveDelivery: 'Consigner l’accouchement', deliverySaved: 'Accouchement consigné.',
    wholeNumber: 'Saisissez un nombre entier.', number: 'Saisissez un nombre.',
  },
};
type Copy = typeof copy.en;

const ANC_FIELDS = ['weightKg', 'bloodPressure', 'fundalHeightCm', 'foetalHeartRateBpm', 'presentation',
  'foetalMovements', 'oedema', 'urineProtein', 'urineGlucose', 'haemoglobin'] as const;
const NUMERIC_ANC_FIELDS = new Set(['weightKg', 'fundalHeightCm', 'foetalHeartRateBpm']);
const PARTOGRAPH_FIELDS = ['cervicalDilation', 'foetalDescent', 'uterineContractions', 'maternalPulse',
  'foetalHeartRate', 'liquor', 'moulding', 'oxytocin', 'drugs', 'urine'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function newKey() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function nowLocal() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** datetime-local value (clinic local time) → ISO 8601 with timezone, as the contract requires. */
function toIso(local: string) {
  const date = new Date(local);
  return Number.isNaN(date.valueOf()) ? '' : date.toISOString();
}

function formatDate(value: string | null | undefined, language: Language) {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.valueOf())) return value;
  return date.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function weeksBetween(lmpDate: string, at: string) {
  const days = (new Date(at).getTime() - new Date(`${lmpDate}T00:00:00`).getTime()) / 86400000;
  return Number.isFinite(days) && days >= 0 ? Math.floor(days / 7) : '';
}

/** Numbers stay numbers; anything else is sent as text (the contract fixes no units or vocabularies). */
function scalar(value: string): string | number {
  const trimmed = value.trim();
  return trimmed !== '' && /^-?\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : trimmed;
}

function readFailure(payload: unknown, status: number, text: Copy): ApiFailure {
  const error = isRecord(payload) && isRecord(payload.error) ? payload.error : {};
  const fields: Record<string, string> = {};
  if (Array.isArray(error.fields)) {
    for (const field of error.fields) {
      if (isRecord(field) && typeof field.field === 'string' && typeof field.message === 'string') {
        fields[field.field.replace(/^observations\./, '')] = field.message;
      }
    }
  }
  const code = typeof error.code === 'string' ? error.code : '';
  const fallback = status === 403 ? text.forbidden
    : status === 502 || status === 503 || status === 504 ? text.unavailable
      : text.requestFailed(status);
  const message = code === 'ERR_PATIENT_INELIGIBLE' ? text.ineligible
    : code === 'ERR_PATIENT_NOT_FOUND' ? text.patientNotFound
      : code === 'ERR_DECISION_REQUIRED' ? text.labourDisabled
        : typeof error.message === 'string' && error.message.trim() ? error.message : fallback;
  return { status, code, message, fields, details: error.details };
}

class MaternityRequestError extends Error {
  constructor(readonly failure: ApiFailure) {
    super(failure.message);
  }
}

async function callApi<T>(
  path: string,
  text: Copy,
  language: Language,
  options: { method?: 'GET' | 'POST'; body?: unknown; idempotencyKey?: string; signal?: AbortSignal } = {},
): Promise<{ data: T; meta: Record<string, unknown> }> {
  const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) throw new MaternityRequestError({ status: 401, code: 'ERR_UNAUTHENTICATED', message: text.noToken, fields: {} });
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': language,
    Authorization: `Bearer ${token}`,
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new MaternityRequestError({ status: 0, code: 'ERR_NETWORK', message: text.unavailable, fields: {} });
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new MaternityRequestError(readFailure(payload, response.status, text));
  if (!isRecord(payload) || payload.status !== 'success' || !('data' in payload)) {
    throw new MaternityRequestError({ status: response.status, code: 'ERR_INVALID_RESPONSE', message: text.invalidResponse, fields: {} });
  }
  return { data: payload.data as T, meta: isRecord(payload.meta) ? payload.meta : {} };
}

function failureOf(error: unknown, text: Copy): ApiFailure {
  if (error instanceof MaternityRequestError) return error.failure;
  return { status: 0, code: '', message: text.invalidResponse, fields: {} };
}

function Alert({ kind, children }: { kind: 'error' | 'success' | 'warning'; children: ReactNode }) {
  if (kind === 'warning') {
    return (
      <div className="attention-banner attention-banner-warning maternity-banner" role="status">
        <span className="attention-symbol" aria-hidden="true">!</span>
        <p>{children}</p>
      </div>
    );
  }
  return <p className={`identity-alert identity-alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</p>;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <small id={`${id}-error`} className="patient-field-error">{message}</small> : null;
}

/* ───────────────────────── Patient lookup ───────────────────────── */

function parsePatients(payload: unknown): Patient[] {
  const data = isRecord(payload) ? payload.data : undefined;
  const items = Array.isArray(data) ? data : isRecord(data) && Array.isArray(data.items) ? data.items : [];
  return items.filter(isRecord).flatMap((item) => {
    if (typeof item.patientId !== 'string') return [];
    const name = typeof item.name === 'string'
      ? item.name
      : [item.firstName, item.lastName].filter((part): part is string => typeof part === 'string' && part.length > 0).join(' ');
    return [{
      patientId: item.patientId,
      name: name || item.patientId,
      clinicId: typeof item.clinicId === 'string' ? item.clinicId : undefined,
      status: typeof item.status === 'string' ? item.status : undefined,
    }];
  });
}

function PatientPicker({ text, language, canSearch, onSelect }: {
  text: Copy; language: Language; canSearch: boolean; onSelect: (patient: Patient) => void;
}) {
  const [query, setQuery] = useState('');
  const [manualId, setManualId] = useState('');
  const [results, setResults] = useState<Patient[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) return;
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) { setError(text.noToken); return; }
    setLoading(true);
    setError('');
    setResults(null);
    const url = new URL(`${API_BASE_URL}/api/v1/PatientServices`, window.location.origin);
    url.searchParams.set('q', query.trim());
    url.searchParams.set('page', '1');
    url.searchParams.set('pageSize', '10');
    try {
      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json', 'Accept-Language': language, Authorization: `Bearer ${token}` },
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new MaternityRequestError(readFailure(payload, response.status, text));
      setResults(parsePatients(payload));
    } catch (searchError) {
      setError(failureOf(searchError, text).message);
    } finally {
      setLoading(false);
    }
  }

  function useManualId(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = manualId.trim();
    if (!UUID.test(id)) { setError(text.invalidId); return; }
    setError('');
    onSelect({ patientId: id, name: id });
  }

  return (
    <section className="patient-registration-section maternity-step" aria-label={text.patientStep}>
      <h2>{text.patientStep}</h2>
      {error && <Alert kind="error">{error}</Alert>}
      {canSearch && (
        <form className="patient-search-form maternity-inline-form" onSubmit={search}>
          <label htmlFor="maternity-patient-query">
            <span>{text.searchLabel}</span>
            <input
              id="maternity-patient-query"
              autoComplete="off"
              placeholder={text.searchPlaceholder}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button type="submit" className="button button-primary" disabled={loading || !query.trim()}>
            {loading ? text.searching : text.search}
          </button>
        </form>
      )}
      {results && (
        <ul className="maternity-patient-results">
          {results.map((patient) => (
            <li key={patient.patientId}>
              <span>
                <strong>{patient.name}</strong>
                <small>{patient.clinicId ? `${patient.clinicId} · ` : ''}<code>{patient.patientId}</code></small>
              </span>
              <button type="button" className="button button-secondary" onClick={() => onSelect(patient)}>{text.select}</button>
            </li>
          ))}
          {!results.length && <li className="admin-empty">{text.noMatches}</li>}
        </ul>
      )}
      <form className="patient-search-form maternity-inline-form" onSubmit={useManualId}>
        <label htmlFor="maternity-patient-id">
          <span>{text.idLabel}</span>
          <input
            id="maternity-patient-id"
            autoComplete="off"
            placeholder="00000000-0000-4000-8000-000000000000"
            value={manualId}
            onChange={(event) => setManualId(event.target.value)}
          />
        </label>
        <button type="submit" className="button button-secondary" disabled={!manualId.trim()}>{text.useId}</button>
      </form>
    </section>
  );
}

/* ───────────────────────── Pregnancy list ───────────────────────── */

function PregnancyList({ text, language, patient, actionLabel, canEnrol, onOpen, onEnrol }: {
  text: Copy; language: Language; patient: Patient; actionLabel: string; canEnrol: boolean;
  onOpen: (pregnancy: Pregnancy) => void; onEnrol: () => void;
}) {
  const [rows, setRows] = useState<Pregnancy[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setRows(null);
    setError('');
    const params = new URLSearchParams({ patientId: patient.patientId, page: '1', pageSize: '50' });
    callApi<Pregnancy[]>(`/api/v1/maternity/pregnancies?${params}`, text, language, { signal: controller.signal })
      .then(({ data }) => setRows(Array.isArray(data) ? data : []))
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [patient.patientId, text, language]);

  return (
    <section className="patient-registration-section" aria-label={text.pregnancies}>
      <div className="maternity-section-heading">
        <h2>{text.pregnancies}</h2>
        {canEnrol && <button type="button" className="button button-secondary" onClick={onEnrol}>{text.enrolNew}</button>}
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {!rows && !error && <p className="admin-loading" role="status">{text.loading}</p>}
      {rows && (
        <div className="admin-table-scroll">
          <table className="admin-users-table">
            <thead>
              <tr><th>{text.enrolled}</th><th>{text.lmp}</th><th>{text.edd}</th><th>{text.gp}</th><th>{text.status}</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((pregnancy) => (
                <tr key={pregnancy.pregnancyId}>
                  <td>{formatDate(pregnancy.enrollmentDate, language)}</td>
                  <td>{formatDate(pregnancy.lmpDate, language)}</td>
                  <td><strong>{formatDate(pregnancy.eddDate, language)}</strong></td>
                  <td>{pregnancy.gravidity} / {pregnancy.parity}</td>
                  <td><StatusPill text={text} status={pregnancy.status} /></td>
                  <td><button type="button" className="button button-secondary" onClick={() => onOpen(pregnancy)}>{actionLabel}</button></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={6} className="admin-empty">{text.noPregnancies}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function StatusPill({ text, status }: { text: Copy; status: string }) {
  const tone = status === 'ACTIVE' ? 'active' : status === 'DELIVERED' ? 'inactive' : 'deactivated';
  return <span className={`status-pill status-${tone}`}>{text.statusLabels[status] ?? status}</span>;
}

/* ───────────────────────── Enrolment ───────────────────────── */

function EnrolForm({ text, language, patient, onEnrolled, onOpen }: {
  text: Copy; language: Language; patient: Patient; onEnrolled?: () => void; onOpen: (pregnancy: Pregnancy) => void;
}) {
  const [form, setForm] = useState({
    lmpDate: '', eddDate: '', calculateEdd: true, gravidity: '1', parity: '0',
    bloodGroup: '', rhesusFactor: '', previousObstetricHistory: '',
  });
  const [key, setKey] = useState(newKey);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [created, setCreated] = useState<Pregnancy | null>(null);

  function update<K extends keyof typeof form>(field: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setKey(newKey());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields: Record<string, string> = {};
    if (!form.lmpDate) fields.lmpDate = text.required;
    if (!form.calculateEdd && !form.eddDate) fields.eddDate = text.required;
    if (!/^\d+$/.test(form.gravidity) || Number(form.gravidity) < 1) fields.gravidity = text.wholeNumber;
    if (!/^\d+$/.test(form.parity)) fields.parity = text.wholeNumber;
    if (Object.keys(fields).length) {
      setFailure({ status: 400, code: 'ERR_VALIDATION', message: text.required, fields });
      return;
    }
    const body: Record<string, unknown> = {
      patientId: patient.patientId,
      lmpDate: form.lmpDate,
      gravidity: Number(form.gravidity),
      parity: Number(form.parity),
      ...(form.calculateEdd ? { calculateEdd: true } : { eddDate: form.eddDate }),
    };
    for (const field of ['bloodGroup', 'rhesusFactor', 'previousObstetricHistory'] as const) {
      if (form[field].trim()) body[field] = form[field].trim();
    }
    setSaving(true);
    setFailure(null);
    try {
      const { data } = await callApi<Pregnancy>('/api/v1/maternity/pregnancies', text, language, {
        method: 'POST', body, idempotencyKey: key,
      });
      setCreated(data);
      onEnrolled?.();
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  if (created) {
    return (
      <section className="patient-registration-success">
        <Alert kind="success">{text.enrolSuccess}</Alert>
        <dl>
          <div><dt>{text.lmp}</dt><dd>{formatDate(created.lmpDate, language)}</dd></div>
          <div><dt>{text.edd}</dt><dd>{formatDate(created.eddDate, language)}</dd></div>
          <div><dt>{text.gp}</dt><dd>{created.gravidity} / {created.parity}</dd></div>
        </dl>
        <button type="button" className="button button-primary" onClick={() => onOpen(created)}>{text.openRecord}</button>
      </section>
    );
  }

  const error = failure?.fields ?? {};
  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate>
      {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
      <section className="patient-registration-section">
        <h2>{text.titles.enrol}</h2>
        <div className="identity-form-grid patient-registration-grid">
          <label>
            <span>{text.lmpDate} · {text.required}</span>
            <input type="date" max={today()} value={form.lmpDate} aria-invalid={Boolean(error.lmpDate)}
              onChange={(event) => update('lmpDate', event.target.value)} />
            <FieldError id="lmpDate" message={error.lmpDate} />
          </label>
          <label>
            <span>{text.eddDate}{form.calculateEdd ? '' : ` · ${text.required}`}</span>
            <input type="date" value={form.eddDate} disabled={form.calculateEdd} aria-invalid={Boolean(error.eddDate)}
              onChange={(event) => update('eddDate', event.target.value)} />
            <FieldError id="eddDate" message={error.eddDate} />
          </label>
          <label className="maternity-check">
            <input type="checkbox" checked={form.calculateEdd}
              onChange={(event) => { update('calculateEdd', event.target.checked); if (event.target.checked) update('eddDate', ''); }} />
            <span>{text.calculateEdd}</span>
          </label>
          <span />
          <label>
            <span>{text.gravidity} · {text.required}</span>
            <input type="number" min={1} step={1} value={form.gravidity} aria-invalid={Boolean(error.gravidity)}
              onChange={(event) => update('gravidity', event.target.value)} />
            <FieldError id="gravidity" message={error.gravidity} />
          </label>
          <label>
            <span>{text.parity} · {text.required}</span>
            <input type="number" min={0} step={1} value={form.parity} aria-invalid={Boolean(error.parity)}
              onChange={(event) => update('parity', event.target.value)} />
            <FieldError id="parity" message={error.parity} />
          </label>
          <label>
            <span>{text.bloodGroup}</span>
            <input value={form.bloodGroup} onChange={(event) => update('bloodGroup', event.target.value)} />
          </label>
          <label>
            <span>{text.rhesus}</span>
            <input value={form.rhesusFactor} onChange={(event) => update('rhesusFactor', event.target.value)} />
          </label>
        </div>
        <label className="maternity-wide">
          <span>{text.history}</span>
          <textarea rows={3} value={form.previousObstetricHistory}
            onChange={(event) => update('previousObstetricHistory', event.target.value)} />
        </label>
        <p className="patient-search-hint">{text.vocabularyNote}</p>
      </section>
      <div className="patient-registration-actions">
        <button type="submit" className="button button-primary" disabled={saving}>{saving ? text.enrolling : text.enrol}</button>
      </div>
    </form>
  );
}

/* ───────────────────────── Summary & visits ───────────────────────── */

function useVisits(text: Copy, language: Language, pregnancyId: string, refresh: number) {
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setVisits(null);
    setError('');
    callApi<Visit[]>(`/api/v1/maternity/pregnancies/${encodeURIComponent(pregnancyId)}/visits?page=1&pageSize=100`, text, language, { signal: controller.signal })
      .then(({ data }) => setVisits(Array.isArray(data) ? data : []))
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [pregnancyId, refresh, text, language]);
  return { visits, error };
}

function VisitTable({ text, language, visits }: { text: Copy; language: Language; visits: Visit[] }) {
  return (
    <div className="admin-table-scroll">
      <table className="admin-users-table">
        <thead><tr><th>{text.visitN}</th><th>{text.date}</th><th>{text.ga}</th><th>{text.risk}</th><th>{text.next}</th></tr></thead>
        <tbody>
          {visits.map((visit) => (
            <tr key={visit.visitId}>
              <td><strong>{visit.visitNumber}</strong></td>
              <td>{formatDate(visit.visitDate, language)}</td>
              <td>{visit.gestationalAgeWeeks}</td>
              <td>{visit.riskFlag
                ? <span className="status-pill status-deactivated" title={visit.riskDescription ?? undefined}>{text.yes}</span>
                : <span className="status-pill status-active">{text.no}</span>}</td>
              <td>{formatDate(visit.nextVisitDate, language)}</td>
            </tr>
          ))}
          {!visits.length && <tr><td colSpan={5} className="admin-empty">{text.noVisits}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function PregnancySummary({ text, language, pregnancyId, canVisit, canLabour, onVisit, onLabour }: {
  text: Copy; language: Language; pregnancyId: string; canVisit: boolean; canLabour: boolean;
  onVisit: (pregnancy: Pregnancy) => void; onLabour: (pregnancy: Pregnancy) => void;
}) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const { visits, error: visitsError } = useVisits(text, language, pregnancyId, 0);

  useEffect(() => {
    const controller = new AbortController();
    setSummary(null);
    setError('');
    callApi<Summary>(`/api/v1/maternity/pregnancies/${encodeURIComponent(pregnancyId)}`, text, language, { signal: controller.signal })
      .then(({ data }) => setSummary(data))
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [pregnancyId, text, language]);

  if (error) return <section className="patient-registration-section"><Alert kind="error">{error}</Alert></section>;
  if (!summary) return <section className="patient-registration-section"><p className="admin-loading" role="status">{text.loading}</p></section>;

  const milestones = summary.schedule?.scheduledDates ?? [];
  return (
    <>
      <section className="patient-registration-section" aria-label={text.record}>
        <div className="maternity-section-heading">
          <h2>{text.record}</h2>
          <StatusPill text={text} status={summary.status} />
        </div>
        <dl className="maternity-facts">
          <div><dt>{text.lmp}</dt><dd>{formatDate(summary.lmpDate, language)}</dd></div>
          <div><dt>{text.edd}</dt><dd><strong>{formatDate(summary.eddDate, language)}</strong>
            {summary.eddProvenance && <small> · {text.provenance[summary.eddProvenance] ?? summary.eddProvenance}</small>}</dd></div>
          <div><dt>{text.gp}</dt><dd>{summary.gravidity} / {summary.parity}</dd></div>
          <div><dt>{text.enrolled}</dt><dd>{formatDate(summary.enrollmentDate, language)}</dd></div>
          <div><dt>{text.bloodGroup}</dt><dd>{[summary.bloodGroup, summary.rhesusFactor].filter(Boolean).join(' ') || '—'}</dd></div>
          <div className="maternity-facts-wide"><dt>{text.history}</dt><dd>{summary.previousObstetricHistory || '—'}</dd></div>
        </dl>
        {summary.latestRisk?.riskFlag ? (
          <Alert kind="warning">
            <strong>{text.latestRisk}:</strong> {text.riskOn} {formatDate(summary.latestRisk.visitDate, language)}
            {summary.latestRisk.riskDescription ? ` — ${summary.latestRisk.riskDescription}` : ''}
          </Alert>
        ) : <p className="patient-search-hint">{text.noRisk}</p>}
        {(canVisit || canLabour) && (
          <div className="patient-registration-actions maternity-actions">
            {canVisit && summary.status === 'ACTIVE' && <button type="button" className="button button-primary" onClick={() => onVisit(summary)}>{text.recordVisit}</button>}
            {canLabour && summary.status === 'ACTIVE' && <button type="button" className="button button-secondary" onClick={() => onLabour(summary)}>{text.labourDelivery}</button>}
          </div>
        )}
      </section>
      <section className="patient-registration-section" aria-label={text.schedule}>
        <h2>{text.schedule}</h2>
        {milestones.length ? (
          <ol className="maternity-schedule">
            {milestones.map((milestone) => (
              <li key={milestone.visitNumber}>
                <strong>{text.visitN} {milestone.visitNumber}</strong>
                <span>{milestone.gestationalAgeWeeks} {text.weeks}</span>
                <span>{formatDate(milestone.date ?? milestone.scheduledDate, language)}</span>
              </li>
            ))}
          </ol>
        ) : <p className="patient-search-hint">{text.noSchedule}</p>}
      </section>
      <section className="patient-registration-section" aria-label={text.visits}>
        <h2>{text.visits}</h2>
        {visitsError && <Alert kind="error">{visitsError}</Alert>}
        {!visits && !visitsError && <p className="admin-loading" role="status">{text.loading}</p>}
        {visits && <VisitTable text={text} language={language} visits={visits} />}
      </section>
    </>
  );
}

/* ───────────────────────── ANC visit ───────────────────────── */

interface EarlyWarning { visitNumber: number; scheduledGestationalAgeWeeks: number; submittedGestationalAgeWeeks: number }

function readEarlyWarning(details: unknown): EarlyWarning | null {
  const warning = isRecord(details) && isRecord(details.warning) ? details.warning : null;
  if (!warning) return null;
  const expected = warning.scheduledGestationalAgeWeeks ?? warning.milestoneGestationalAgeWeeks ?? warning.expectedGestationalAgeWeeks;
  return {
    visitNumber: Number(warning.visitNumber),
    scheduledGestationalAgeWeeks: Number(expected),
    submittedGestationalAgeWeeks: Number(warning.submittedGestationalAgeWeeks),
  };
}

function VisitForm({ text, language, pregnancy, onSaved }: {
  text: Copy; language: Language; pregnancy: Pregnancy; onSaved: () => void;
}) {
  const [refresh, setRefresh] = useState(0);
  const { visits, error: visitsError } = useVisits(text, language, pregnancy.pregnancyId, refresh);
  const [visitDate, setVisitDate] = useState(nowLocal);
  const [visitNumber, setVisitNumber] = useState('');
  const [ga, setGa] = useState(() => String(weeksBetween(pregnancy.lmpDate, nowLocal())));
  const [observations, setObservations] = useState<Record<string, string>>({});
  const [riskFlag, setRiskFlag] = useState(false);
  const [riskDescription, setRiskDescription] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [nextVisitDate, setNextVisitDate] = useState('');
  const [early, setEarly] = useState<EarlyWarning | null>(null);
  const [confirmEarly, setConfirmEarly] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [key, setKey] = useState(newKey);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (visits && visitNumber === '') setVisitNumber(String(visits.length + 1));
  }, [visits, visitNumber]);

  const changed = useCallback(() => { setKey(newKey()); setSaved(false); }, []);

  function changeDate(value: string) {
    setVisitDate(value);
    setGa(String(weeksBetween(pregnancy.lmpDate, value)));
    changed();
  }

  function reset() {
    setVisitDate(nowLocal());
    setGa(String(weeksBetween(pregnancy.lmpDate, nowLocal())));
    setVisitNumber('');
    setObservations({});
    setRiskFlag(false);
    setRiskDescription('');
    setClinicalNotes('');
    setNextVisitDate('');
    setEarly(null);
    setConfirmEarly(false);
    setOverrideReason('');
    setKey(newKey());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields: Record<string, string> = {};
    if (!/^\d+$/.test(visitNumber) || Number(visitNumber) < 1) fields.visitNumber = text.wholeNumber;
    if (!/^\d+$/.test(ga) || Number(ga) > 42) fields.gestationalAgeWeeks = text.wholeNumber;
    if (!toIso(visitDate)) fields.visitDate = text.required;
    if (riskFlag && !riskDescription.trim()) fields.riskDescription = text.required;
    for (const field of NUMERIC_ANC_FIELDS) {
      const value = observations[field]?.trim();
      if (value && !/^\d+(\.\d+)?$/.test(value)) fields[field] = text.number;
    }
    if (early && (!confirmEarly || !overrideReason.trim())) fields.overrideReason = text.required;
    if (Object.keys(fields).length) {
      setFailure({ status: 400, code: 'ERR_VALIDATION', message: text.required, fields });
      return;
    }
    const observationBody: Record<string, string | number> = {};
    for (const field of ANC_FIELDS) {
      const value = observations[field]?.trim();
      if (value) observationBody[field] = NUMERIC_ANC_FIELDS.has(field) ? Number(value) : scalar(value);
    }
    const body: Record<string, unknown> = {
      visitNumber: Number(visitNumber),
      visitDate: toIso(visitDate),
      gestationalAgeWeeks: Number(ga),
      observations: observationBody,
      riskFlag,
      ...(riskFlag ? { riskDescription: riskDescription.trim() } : {}),
      ...(clinicalNotes.trim() ? { clinicalNotes: clinicalNotes.trim() } : {}),
      ...(nextVisitDate ? { nextVisitDate } : {}),
      ...(early ? { confirmEarlyVisit: confirmEarly, overrideReason: overrideReason.trim() } : {}),
    };
    setSaving(true);
    setFailure(null);
    try {
      await callApi<Visit>(`/api/v1/maternity/pregnancies/${encodeURIComponent(pregnancy.pregnancyId)}/visits`, text, language, {
        method: 'POST', body, idempotencyKey: key,
      });
      setSaved(true);
      reset();
      setRefresh((value) => value + 1);
      onSaved();
    } catch (error) {
      const result = failureOf(error, text);
      if (result.code === 'ERR_EARLY_VISIT_CONFIRMATION_REQUIRED') {
        setEarly(readEarlyWarning(result.details) ?? { visitNumber: Number(visitNumber), scheduledGestationalAgeWeeks: NaN, submittedGestationalAgeWeeks: Number(ga) });
        setFailure(null);
      } else {
        setFailure(result);
      }
    } finally {
      setSaving(false);
    }
  }

  const error = failure?.fields ?? {};
  return (
    <>
      <form className="patient-registration-form" onSubmit={submit} noValidate>
        {saved && <div className="maternity-form-alert"><Alert kind="success">{text.visitSaved}</Alert></div>}
        {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
        <section className="patient-registration-section">
          <h2>{text.recordVisit}</h2>
          <div className="identity-form-grid patient-registration-grid">
            <label>
              <span>{text.visitDate} · {text.required}</span>
              <input type="datetime-local" value={visitDate} max={nowLocal()} aria-invalid={Boolean(error.visitDate)}
                onChange={(event) => changeDate(event.target.value)} />
              <FieldError id="visitDate" message={error.visitDate} />
            </label>
            <label>
              <span>{text.visitNumber} · {text.required}</span>
              <input type="number" min={1} step={1} value={visitNumber} aria-invalid={Boolean(error.visitNumber)}
                onChange={(event) => { setVisitNumber(event.target.value); setEarly(null); changed(); }} />
              <FieldError id="visitNumber" message={error.visitNumber} />
            </label>
            <label>
              <span>{text.gaWeeks} · {text.required}</span>
              <input type="number" min={0} max={42} step={1} value={ga} aria-invalid={Boolean(error.gestationalAgeWeeks)}
                aria-describedby="maternity-ga-hint"
                onChange={(event) => { setGa(event.target.value); setEarly(null); changed(); }} />
              <small id="maternity-ga-hint" className="patient-search-hint">{text.gaHint}</small>
              <FieldError id="gestationalAgeWeeks" message={error.gestationalAgeWeeks} />
            </label>
            <label>
              <span>{text.nextVisitDate}</span>
              <input type="date" min={today()} value={nextVisitDate}
                onChange={(event) => { setNextVisitDate(event.target.value); changed(); }} />
            </label>
          </div>
        </section>
        <section className="patient-registration-section">
          <h2>{text.observations}</h2>
          <div className="identity-form-grid patient-registration-grid maternity-grid-3">
            {ANC_FIELDS.map((field) => (
              <label key={field}>
                <span>{text.obs[field]}</span>
                <input
                  inputMode={NUMERIC_ANC_FIELDS.has(field) ? 'decimal' : undefined}
                  value={observations[field] ?? ''}
                  aria-invalid={Boolean(error[field])}
                  onChange={(event) => { setObservations((current) => ({ ...current, [field]: event.target.value })); changed(); }}
                />
                <FieldError id={field} message={error[field]} />
              </label>
            ))}
          </div>
        </section>
        <section className="patient-registration-section">
          <label className="maternity-check">
            <input type="checkbox" checked={riskFlag}
              onChange={(event) => { setRiskFlag(event.target.checked); changed(); }} />
            <span>{text.riskFlag}</span>
          </label>
          {riskFlag && (
            <label className="maternity-wide">
              <span>{text.riskDescription} · {text.required}</span>
              <textarea rows={2} value={riskDescription} aria-invalid={Boolean(error.riskDescription)}
                onChange={(event) => { setRiskDescription(event.target.value); changed(); }} />
              <FieldError id="riskDescription" message={error.riskDescription} />
            </label>
          )}
          <label className="maternity-wide">
            <span>{text.clinicalNotes}</span>
            <textarea rows={3} value={clinicalNotes} onChange={(event) => { setClinicalNotes(event.target.value); changed(); }} />
          </label>
        </section>
        {early && (
          <section className="patient-registration-section">
            <Alert kind="warning">
              <strong>{text.earlyTitle}.</strong>{' '}
              {Number.isFinite(early.scheduledGestationalAgeWeeks)
                ? text.earlyBody(early.visitNumber, early.scheduledGestationalAgeWeeks, early.submittedGestationalAgeWeeks)
                : ''}
            </Alert>
            <label className="maternity-check">
              <input type="checkbox" checked={confirmEarly} onChange={(event) => setConfirmEarly(event.target.checked)} />
              <span>{text.confirmEarly}</span>
            </label>
            <label className="maternity-wide">
              <span>{text.overrideReason} · {text.required}</span>
              <textarea rows={2} value={overrideReason} aria-invalid={Boolean(error.overrideReason)}
                onChange={(event) => setOverrideReason(event.target.value)} />
              <FieldError id="overrideReason" message={error.overrideReason} />
            </label>
          </section>
        )}
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary" disabled={saving}>{saving ? text.saving : text.saveVisit}</button>
        </div>
      </form>
      <section className="patient-registration-section" aria-label={text.visits}>
        <h2>{text.visits}</h2>
        {visitsError && <Alert kind="error">{visitsError}</Alert>}
        {visits && <VisitTable text={text} language={language} visits={visits} />}
      </section>
    </>
  );
}

/* ───────────────────────── Labour & delivery ───────────────────────── */

interface Episode { labourEpisodeId: string; startedAt: string; location?: string | null }

function LabourPanel({ text, language, pregnancy }: { text: Copy; language: Language; pregnancy: Pregnancy }) {
  const [episode, setEpisode] = useState<Episode | null>(null);
  const [disabled, setDisabled] = useState(false);
  const [startedAt, setStartedAt] = useState(nowLocal);
  const [location, setLocation] = useState('');
  const [episodeKey, setEpisodeKey] = useState(newKey);
  const [busy, setBusy] = useState<'' | 'episode' | 'observation' | 'delivery'>('');
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [notice, setNotice] = useState('');

  const [observedAt, setObservedAt] = useState(nowLocal);
  const [partograph, setPartograph] = useState<Record<string, string>>({});
  const [observationKey, setObservationKey] = useState(newKey);
  const [observationCount, setObservationCount] = useState(0);

  const [delivery, setDelivery] = useState({ deliveredAt: nowLocal(), modeOfDelivery: '', birthWeight: '', babySex: '', apgar1Minute: '', apgar5Minute: '', complications: '' });
  const [deliveryKey, setDeliveryKey] = useState(newKey);
  const [delivered, setDelivered] = useState(false);

  function handle(error: unknown) {
    const result = failureOf(error, text);
    if (result.code === 'ERR_DECISION_REQUIRED') setDisabled(true);
    setFailure(result);
  }

  async function openEpisode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!toIso(startedAt)) { setFailure({ status: 400, code: 'ERR_VALIDATION', message: text.required, fields: { startedAt: text.required } }); return; }
    setBusy('episode'); setFailure(null); setNotice('');
    try {
      const { data } = await callApi<Episode>('/api/v1/maternity/labour-episodes', text, language, {
        method: 'POST', idempotencyKey: episodeKey,
        body: { pregnancyId: pregnancy.pregnancyId, startedAt: toIso(startedAt), ...(location.trim() ? { location: location.trim() } : {}) },
      });
      setEpisode(data);
    } catch (error) { handle(error); } finally { setBusy(''); }
  }

  async function saveObservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!episode) return;
    const observations: Record<string, string | number> = {};
    for (const field of PARTOGRAPH_FIELDS) if (partograph[field]?.trim()) observations[field] = scalar(partograph[field]);
    if (!Object.keys(observations).length) { setFailure({ status: 400, code: 'ERR_VALIDATION', message: text.atLeastOne, fields: {} }); return; }
    setBusy('observation'); setFailure(null); setNotice('');
    try {
      await callApi(`/api/v1/maternity/labour-episodes/${encodeURIComponent(episode.labourEpisodeId)}/observations`, text, language, {
        method: 'POST', idempotencyKey: observationKey, body: { observedAt: toIso(observedAt), observations },
      });
      setObservationCount((count) => count + 1);
      setPartograph({});
      setObservedAt(nowLocal());
      setObservationKey(newKey());
      setNotice(text.observationSaved);
    } catch (error) { handle(error); } finally { setBusy(''); }
  }

  async function saveDelivery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields: Record<string, string> = {};
    if (!toIso(delivery.deliveredAt)) fields.deliveredAt = text.required;
    if (delivery.birthWeight && !/^\d+(\.\d+)?$/.test(delivery.birthWeight)) fields.birthWeight = text.number;
    for (const field of ['apgar1Minute', 'apgar5Minute'] as const) {
      if (delivery[field] && !/^\d+$/.test(delivery[field])) fields[field] = text.wholeNumber;
    }
    if (Object.keys(fields).length) { setFailure({ status: 400, code: 'ERR_VALIDATION', message: text.required, fields }); return; }
    const body: Record<string, unknown> = { deliveredAt: toIso(delivery.deliveredAt) };
    if (episode) body.labourEpisodeId = episode.labourEpisodeId;
    for (const field of ['modeOfDelivery', 'babySex', 'complications'] as const) if (delivery[field].trim()) body[field] = delivery[field].trim();
    if (delivery.birthWeight) body.birthWeight = Number(delivery.birthWeight);
    for (const field of ['apgar1Minute', 'apgar5Minute'] as const) if (delivery[field]) body[field] = Number(delivery[field]);
    setBusy('delivery'); setFailure(null); setNotice('');
    try {
      await callApi(`/api/v1/maternity/pregnancies/${encodeURIComponent(pregnancy.pregnancyId)}/delivery`, text, language, {
        method: 'POST', idempotencyKey: deliveryKey, body,
      });
      setDelivered(true);
      setNotice(text.deliverySaved);
    } catch (error) { handle(error); } finally { setBusy(''); }
  }

  const error = failure?.fields ?? {};
  const updateDelivery = (field: keyof typeof delivery, value: string) => {
    setDelivery((current) => ({ ...current, [field]: value }));
    setDeliveryKey(newKey());
  };

  return (
    <>
      {disabled && <section className="patient-registration-section"><Alert kind="warning">{text.labourDisabled}</Alert></section>}
      {failure && !disabled && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
      {notice && <div className="maternity-form-alert"><Alert kind="success">{notice}</Alert></div>}

      {!episode ? (
        <form className="patient-registration-form" onSubmit={openEpisode} noValidate>
          <section className="patient-registration-section">
            <h2>{text.openEpisode}</h2>
            <div className="identity-form-grid patient-registration-grid">
              <label>
                <span>{text.startedAt} · {text.required}</span>
                <input type="datetime-local" value={startedAt} max={nowLocal()} aria-invalid={Boolean(error.startedAt)}
                  onChange={(event) => { setStartedAt(event.target.value); setEpisodeKey(newKey()); }} />
                <FieldError id="startedAt" message={error.startedAt} />
              </label>
              <label>
                <span>{text.location}</span>
                <input value={location} onChange={(event) => { setLocation(event.target.value); setEpisodeKey(newKey()); }} />
              </label>
            </div>
          </section>
          <div className="patient-registration-actions">
            <button type="submit" className="button button-primary" disabled={busy !== '' || disabled}>
              {busy === 'episode' ? text.openingEpisode : text.openEpisode}
            </button>
          </div>
        </form>
      ) : (
        <form className="patient-registration-form" onSubmit={saveObservation} noValidate>
          <section className="patient-registration-section">
            <div className="maternity-section-heading">
              <h2>{text.partograph}</h2>
              <span className="status-pill status-active">{text.episodeOpen} · {formatDate(episode.startedAt, language)}</span>
            </div>
            <p className="patient-search-hint">{text.partographNote}</p>
            <div className="identity-form-grid patient-registration-grid maternity-grid-3">
              <label>
                <span>{text.observedAt} · {text.required}</span>
                <input type="datetime-local" value={observedAt} max={nowLocal()}
                  onChange={(event) => { setObservedAt(event.target.value); setObservationKey(newKey()); }} />
              </label>
              {PARTOGRAPH_FIELDS.map((field) => (
                <label key={field}>
                  <span>{text.part[field]}</span>
                  <input value={partograph[field] ?? ''} aria-invalid={Boolean(error[field])}
                    onChange={(event) => { setPartograph((current) => ({ ...current, [field]: event.target.value })); setObservationKey(newKey()); }} />
                  <FieldError id={field} message={error[field]} />
                </label>
              ))}
            </div>
            {observationCount > 0 && <p className="patient-search-hint"><strong>{observationCount}</strong> {text.observationsCount}</p>}
          </section>
          <div className="patient-registration-actions">
            <button type="submit" className="button button-primary" disabled={busy !== '' || disabled}>
              {busy === 'observation' ? text.saving : text.saveObservation}
            </button>
          </div>
        </form>
      )}

      <form className="patient-registration-form" onSubmit={saveDelivery} noValidate>
        <section className="patient-registration-section">
          <h2>{text.delivery}</h2>
          {episode && <p className="patient-search-hint">{text.linkEpisode}</p>}
          <div className="identity-form-grid patient-registration-grid maternity-grid-3">
            <label>
              <span>{text.deliveredAt} · {text.required}</span>
              <input type="datetime-local" value={delivery.deliveredAt} max={nowLocal()} aria-invalid={Boolean(error.deliveredAt)}
                onChange={(event) => updateDelivery('deliveredAt', event.target.value)} />
              <FieldError id="deliveredAt" message={error.deliveredAt} />
            </label>
            <label>
              <span>{text.mode}</span>
              <input value={delivery.modeOfDelivery} onChange={(event) => updateDelivery('modeOfDelivery', event.target.value)} />
            </label>
            <label>
              <span>{text.babySex}</span>
              <input value={delivery.babySex} onChange={(event) => updateDelivery('babySex', event.target.value)} />
            </label>
            <label>
              <span>{text.birthWeight}</span>
              <input inputMode="decimal" value={delivery.birthWeight} aria-invalid={Boolean(error.birthWeight)} aria-describedby="maternity-weight-hint"
                onChange={(event) => updateDelivery('birthWeight', event.target.value)} />
              <small id="maternity-weight-hint" className="patient-search-hint">{text.birthWeightHint}</small>
              <FieldError id="birthWeight" message={error.birthWeight} />
            </label>
            <label>
              <span>{text.apgar1}</span>
              <input inputMode="numeric" value={delivery.apgar1Minute} aria-invalid={Boolean(error.apgar1Minute)}
                onChange={(event) => updateDelivery('apgar1Minute', event.target.value)} />
              <FieldError id="apgar1Minute" message={error.apgar1Minute} />
            </label>
            <label>
              <span>{text.apgar5}</span>
              <input inputMode="numeric" value={delivery.apgar5Minute} aria-invalid={Boolean(error.apgar5Minute)}
                onChange={(event) => updateDelivery('apgar5Minute', event.target.value)} />
              <FieldError id="apgar5Minute" message={error.apgar5Minute} />
            </label>
          </div>
          <label className="maternity-wide">
            <span>{text.complications}</span>
            <textarea rows={2} value={delivery.complications} onChange={(event) => updateDelivery('complications', event.target.value)} />
          </label>
        </section>
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary" disabled={busy !== '' || disabled || delivered}>
            {busy === 'delivery' ? text.saving : text.saveDelivery}
          </button>
        </div>
      </form>
    </>
  );
}

/* ───────────────────────── Page ───────────────────────── */

export function MaternityPage({ language, backTo, mode, permissions }: {
  language: Language; backTo: string; mode: MaternityMode; permissions: string[];
}) {
  const text = copy[language];
  const can = {
    view: permissions.includes(MATERNITY_PERMISSIONS.view),
    enrol: permissions.includes(MATERNITY_PERMISSIONS.enrol),
    visit: permissions.includes(MATERNITY_PERMISSIONS.visit),
    labour: permissions.includes(MATERNITY_PERMISSIONS.labour),
    searchPatients: permissions.includes('search'),
  };
  const [patient, setPatient] = useState<Patient | null>(null);
  const [pregnancy, setPregnancy] = useState<Pregnancy | null>(null);
  const [view, setView] = useState<View>(mode === 'enrol' ? 'enrol' : 'pregnancies');

  function selectPatient(selected: Patient) {
    setPatient(selected);
    setPregnancy(null);
    setView(mode === 'enrol' ? 'enrol' : 'pregnancies');
  }

  function openPregnancy(selected: Pregnancy) {
    setPregnancy(selected);
    if (mode === 'visit' && can.visit) setView('visit');
    else if (mode === 'labour' && can.labour) setView('labour');
    else setView('summary');
  }

  const actionLabel = mode === 'visit' || mode === 'labour' ? text.choose : text.open;
  // Listing needs VIEW_PREGNANCY; enrolment alone does not.
  const canList = can.view;

  return (
    <div className="portal-workspace patient-search-workspace patient-registration-workspace maternity-workspace page-enter">
      <Link to={backTo} className="portal-back-link">← {text.back}</Link>
      <header className="portal-section-heading workspace-heading patient-search-heading">
        <div>
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{text.titles[mode]}</h1>
          <p>{text.intros[mode]}</p>
        </div>
      </header>

      <section className="patient-registration-panel admin-panel" aria-label={text.titles[mode]}>
        <p className="patient-search-privacy maternity-privacy">{text.privacy}</p>
        {!patient ? (
          <PatientPicker text={text} language={language} canSearch={can.searchPatients} onSelect={selectPatient} />
        ) : (
          <>
            <section className="patient-registration-section maternity-selected">
              <span>
                <small>{text.selected}</small>
                <strong>{patient.name}</strong>
                {patient.clinicId && <span>{patient.clinicId}</span>}
              </span>
              <button type="button" className="button button-secondary" onClick={() => { setPatient(null); setPregnancy(null); }}>{text.change}</button>
            </section>

            {pregnancy && view !== 'summary' && view !== 'pregnancies' && canList && (
              <nav className="maternity-crumbs">
                <button type="button" className="text-button" onClick={() => setView('summary')}>← {text.backToRecord}</button>
              </nav>
            )}
            {view === 'summary' && canList && (
              <nav className="maternity-crumbs">
                <button type="button" className="text-button" onClick={() => { setPregnancy(null); setView('pregnancies'); }}>← {text.backToList}</button>
              </nav>
            )}

            {view === 'pregnancies' && canList && (
              <PregnancyList
                text={text} language={language} patient={patient} actionLabel={actionLabel}
                canEnrol={can.enrol} onOpen={openPregnancy} onEnrol={() => setView('enrol')}
              />
            )}
            {view === 'enrol' && can.enrol && (
              <EnrolForm text={text} language={language} patient={patient}
                onOpen={(created) => { setPregnancy(created); setView(canList ? 'summary' : 'enrol'); }} />
            )}
            {view === 'summary' && pregnancy && canList && (
              <PregnancySummary
                text={text} language={language} pregnancyId={pregnancy.pregnancyId}
                canVisit={can.visit} canLabour={can.labour}
                onVisit={(selected) => { setPregnancy(selected); setView('visit'); }}
                onLabour={(selected) => { setPregnancy(selected); setView('labour'); }}
              />
            )}
            {view === 'visit' && pregnancy && can.visit && (
              <VisitForm text={text} language={language} pregnancy={pregnancy} onSaved={() => undefined} />
            )}
            {view === 'labour' && pregnancy && can.labour && (
              <LabourPanel text={text} language={language} pregnancy={pregnancy} />
            )}
          </>
        )}
      </section>
    </div>
  );
}
