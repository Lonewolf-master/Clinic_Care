import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from './api';

type Language = 'en' | 'fr';

interface RegistrationForm {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  sex: string;
  phoneNumber: string;
  nextOfKinName: string;
  nextOfKinPhone: string;
  villageNeighbourhood: string;
  alternatePhone: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  email: string;
  nationalIdNumber: string;
  insuranceNumber: string;
  bloodGroup: string;
  preferredLanguage: string;
}

interface DuplicateCandidate {
  patientId: string;
  clinicId: string;
  name: string;
  dateOfBirth: string;
  status: string;
  matchReasons: string[];
}

interface RegistrationResult {
  patientId: string;
  clinicId: string;
  name: string;
  existing: boolean;
}

const EMPTY_FORM: RegistrationForm = {
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  sex: '',
  phoneNumber: '',
  nextOfKinName: '',
  nextOfKinPhone: '',
  villageNeighbourhood: '',
  alternatePhone: '',
  address: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  email: '',
  nationalIdNumber: '',
  insuranceNumber: '',
  bloodGroup: '',
  preferredLanguage: '',
};

const requiredFields: Array<keyof RegistrationForm> = [
  'firstName',
  'lastName',
  'dateOfBirth',
  'sex',
  'phoneNumber',
  'nextOfKinName',
  'nextOfKinPhone',
  'villageNeighbourhood',
];

const copy = {
  en: {
    eyebrow: 'Patient registry',
    title: 'Register a patient',
    intro: 'Enter the required patient and contact details. Possible matches must be resolved before registration can continue.',
    back: 'Back to workflow',
    identity: 'Patient details',
    firstName: 'First name',
    lastName: 'Last name',
    dateOfBirth: 'Date of birth',
    sex: 'Sex',
    chooseSex: 'Select sex',
    male: 'Male',
    female: 'Female',
    other: 'Other',
    contact: 'Required contact details',
    phoneNumber: 'Primary phone number',
    nextOfKinName: 'Next-of-kin name',
    nextOfKinPhone: 'Next-of-kin phone number',
    villageNeighbourhood: 'Village / neighbourhood',
    additional: 'Additional details (optional)',
    alternatePhone: 'Alternate phone number',
    address: 'Address',
    emergencyContactName: 'Emergency contact name',
    emergencyContactPhone: 'Emergency contact phone number',
    email: 'Email address',
    nationalIdNumber: 'National ID number',
    insuranceNumber: 'Insurance number',
    bloodGroup: 'Blood group',
    chooseBloodGroup: 'Not recorded',
    unknownBloodGroup: 'Unknown',
    preferredLanguage: 'Preferred language',
    useDefaultLanguage: 'Use service default',
    english: 'English',
    french: 'French',
    requiredMark: 'Required',
    privacy: 'Patient details are sensitive. Enter only information needed for authorized care and registration.',
    submit: 'Check and register',
    submitting: 'Submitting…',
    noToken: 'Your access token is missing. Sign in again before registering a patient.',
    requiredFields: 'Complete all required fields before continuing.',
    requestFailed: (status: number) => `Patient registration failed (HTTP ${status}).`,
    invalidResponse: 'The service returned an invalid response. Verify the patient registry before retrying.',
    acceptedUnconfirmed: 'The service accepted the request but did not return patient identifiers. Verify the patient registry before retrying.',
    success: 'Patient record registered.',
    existingSuccess: 'Existing patient selected. No new patient record was created.',
    patientName: 'Patient name',
    clinicId: 'ClinicCare ID',
    patientId: 'Patient ID',
    registerAnother: 'Register another patient',
    duplicateTitle: 'Possible matching patient records',
    duplicateIntro: 'The service found possible matches. Select the existing patient if this is the same person. This form cannot create a new record while matches remain unresolved.',
    candidateSelection: 'Select the existing record',
    candidateName: 'Patient name',
    candidateDob: 'Date of birth',
    candidateStatus: 'Status',
    candidateReason: 'Match reason',
    reasonNameDob: 'Name and date of birth',
    reasonPhone: 'Phone number',
    reasonUnknown: 'Possible match',
    useExisting: 'Use selected record',
    chooseCandidate: 'Select a patient record to continue.',
    editDetails: 'Review registration details',
    apiError: 'The service reported possible duplicates but did not return usable candidate details.',
    active: 'Active',
    inactive: 'Inactive',
    deactivated: 'Deactivated',
  },
  fr: {
    eyebrow: 'Registre des patients',
    title: 'Enregistrer un patient',
    intro: 'Saisissez les renseignements obligatoires du patient et ses coordonnées. Les correspondances possibles doivent être résolues avant de continuer.',
    back: 'Retour au flux de travail',
    identity: 'Renseignements du patient',
    firstName: 'Prénom',
    lastName: 'Nom',
    dateOfBirth: 'Date de naissance',
    sex: 'Sexe',
    chooseSex: 'Sélectionner le sexe',
    male: 'Masculin',
    female: 'Féminin',
    other: 'Autre',
    contact: 'Coordonnées obligatoires',
    phoneNumber: 'Téléphone principal',
    nextOfKinName: 'Nom du proche parent',
    nextOfKinPhone: 'Téléphone du proche parent',
    villageNeighbourhood: 'Village / quartier',
    additional: 'Renseignements supplémentaires (facultatifs)',
    alternatePhone: 'Téléphone secondaire',
    address: 'Adresse',
    emergencyContactName: 'Nom du contact d’urgence',
    emergencyContactPhone: 'Téléphone du contact d’urgence',
    email: 'Adresse e-mail',
    nationalIdNumber: 'Numéro de carte nationale',
    insuranceNumber: 'Numéro d’assurance',
    bloodGroup: 'Groupe sanguin',
    chooseBloodGroup: 'Non renseigné',
    unknownBloodGroup: 'Inconnu',
    preferredLanguage: 'Langue préférée',
    useDefaultLanguage: 'Utiliser la langue par défaut du service',
    english: 'Anglais',
    french: 'Français',
    requiredMark: 'Obligatoire',
    privacy: 'Les renseignements sur les patients sont sensibles. Saisissez uniquement les informations nécessaires aux soins et à l’inscription autorisés.',
    submit: 'Vérifier et enregistrer',
    submitting: 'Envoi en cours…',
    noToken: 'Votre jeton d’accès est absent. Reconnectez-vous avant d’enregistrer un patient.',
    requiredFields: 'Remplissez tous les champs obligatoires avant de continuer.',
    requestFailed: (status: number) => `Échec de l’enregistrement du patient (HTTP ${status}).`,
    invalidResponse: 'Le service a renvoyé une réponse invalide. Vérifiez le registre avant de réessayer.',
    acceptedUnconfirmed: 'Le service a accepté la demande sans renvoyer les identifiants du patient. Vérifiez le registre avant de réessayer.',
    success: 'Dossier patient enregistré.',
    existingSuccess: 'Dossier existant sélectionné. Aucun nouveau dossier patient n’a été créé.',
    patientName: 'Nom du patient',
    clinicId: 'Identifiant ClinicCare',
    patientId: 'Identifiant patient',
    registerAnother: 'Enregistrer un autre patient',
    duplicateTitle: 'Dossiers patients susceptibles de correspondre',
    duplicateIntro: 'Le service a trouvé des correspondances possibles. Sélectionnez le dossier existant s’il s’agit de la même personne. Ce formulaire ne peut pas créer de dossier tant que les correspondances ne sont pas résolues.',
    candidateSelection: 'Sélectionner le dossier existant',
    candidateName: 'Nom du patient',
    candidateDob: 'Date de naissance',
    candidateStatus: 'Statut',
    candidateReason: 'Motif de correspondance',
    reasonNameDob: 'Nom et date de naissance',
    reasonPhone: 'Numéro de téléphone',
    reasonUnknown: 'Correspondance possible',
    useExisting: 'Utiliser le dossier sélectionné',
    chooseCandidate: 'Sélectionnez un dossier patient pour continuer.',
    editDetails: 'Vérifier les renseignements saisis',
    apiError: 'Le service a signalé des doublons possibles sans fournir de détails de dossier utilisables.',
    active: 'Actif',
    inactive: 'Inactif',
    deactivated: 'Désactivé',
  },
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseCandidate(value: unknown): DuplicateCandidate {
  if (
    !isRecord(value) ||
    typeof value.patientId !== 'string' ||
    typeof value.clinicId !== 'string' ||
    typeof value.firstName !== 'string' ||
    typeof value.lastName !== 'string' ||
    typeof value.dateOfBirth !== 'string' ||
    typeof value.status !== 'string'
  ) {
    throw new Error('invalid duplicate candidate');
  }
  return {
    patientId: value.patientId,
    clinicId: value.clinicId,
    name: `${value.firstName} ${value.lastName}`.trim(),
    dateOfBirth: value.dateOfBirth,
    status: value.status,
    matchReasons: Array.isArray(value.matchReasons)
      ? value.matchReasons.filter((reason): reason is string => typeof reason === 'string')
      : [],
  };
}

function getError(payload: unknown, status: number, language: Language) {
  const error = isRecord(payload) && isRecord(payload.error) ? payload.error : {};
  const fields = Array.isArray(error.fields)
    ? error.fields.filter(isRecord).flatMap((field) => (
      typeof field.field === 'string' && typeof field.message === 'string'
        ? [{ field: field.field, message: field.message }]
        : []
    ))
    : [];
  return {
    code: typeof error.code === 'string' ? error.code : '',
    message: typeof error.message === 'string' && error.message.trim()
      ? error.message
      : copy[language].requestFailed(status),
    fields,
    details: error.details,
  };
}

function readCandidates(details: unknown): DuplicateCandidate[] {
  if (!isRecord(details) || !Array.isArray(details.candidates)) return [];
  return details.candidates.map(parseCandidate);
}

function patientResult(payload: unknown, language: Language): Omit<RegistrationResult, 'existing'> {
  if (!isRecord(payload) || payload.status !== 'success' || !isRecord(payload.data)) {
    throw new Error(copy[language].acceptedUnconfirmed);
  }
  const data = payload.data;
  if (typeof data.patientId !== 'string' || typeof data.clinicId !== 'string') {
    throw new Error(copy[language].acceptedUnconfirmed);
  }
  const name = typeof data.name === 'string'
    ? data.name
    : [data.firstName, data.lastName].filter((part): part is string => typeof part === 'string').join(' ').trim();
  return {
    patientId: data.patientId,
    clinicId: data.clinicId,
    name,
  };
}

export function PatientRegistrationPage({
  language,
  backTo,
}: {
  language: Language;
  backTo: string;
}) {
  const text = copy[language];
  const [form, setForm] = useState<RegistrationForm>(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [candidates, setCandidates] = useState<DuplicateCandidate[] | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [pendingSubmission, setPendingSubmission] = useState<Record<string, unknown> | null>(null);
  const [success, setSuccess] = useState<RegistrationResult | null>(null);

  function updateField(field: keyof RegistrationForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
    setError('');
  }

  function requestBody(values: RegistrationForm) {
    const body: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(values)) {
      if (value.trim()) body[field] = value.trim();
    }
    return body;
  }

  async function submitRegistration(existingPatientId?: string) {
    setLoading(true);
    setError('');
    setFieldErrors({});
    const submission = existingPatientId ? pendingSubmission : requestBody(form);
    if (!submission) {
      setError(text.invalidResponse);
      setLoading(false);
      return;
    }
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) {
      setError(text.noToken);
      setLoading(false);
      return;
    }

    if (!existingPatientId) setPendingSubmission(submission);
    const body = existingPatientId
      ? {
        ...submission,
        duplicateResolution: { decision: 'USE_EXISTING', existingPatientId },
      }
      : submission;

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/PatientServices`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-Language': language,
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const apiError = getError(payload, response.status, language);
        if (response.status === 409 && apiError.code === 'ERR_STALE_DUPLICATE_SELECTION') {
          setCandidates(null);
          setSelectedCandidateId('');
          setError(apiError.message);
          return;
        }
        if (response.status === 409 && apiError.code === 'ERR_DUPLICATE_CANDIDATES') {
          try {
            const found = readCandidates(apiError.details);
            if (!found.length) throw new Error(text.apiError);
            setCandidates(found);
            setSelectedCandidateId('');
            return;
          } catch {
            setError(text.apiError);
            return;
          }
        }
        setFieldErrors(Object.fromEntries(apiError.fields.map(({ field, message }) => [field, message])));
        setError(apiError.message);
        return;
      }

      if (response.status !== 200 && response.status !== 201) {
        setError(text.invalidResponse);
        return;
      }

      try {
        const result = patientResult(payload, language);
        if (response.status === 200 && (!existingPatientId || result.patientId !== existingPatientId)) {
          setError(text.invalidResponse);
          return;
        }
        setSuccess({ ...result, existing: response.status === 200 });
        setCandidates(null);
        setSelectedCandidateId('');
      } catch {
        setError(text.acceptedUnconfirmed);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : text.invalidResponse);
    } finally {
      setLoading(false);
    }
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing = requiredFields.filter((field) => !form[field].trim());
    if (missing.length) {
      setFieldErrors(Object.fromEntries(missing.map((field) => [field, text.requiredMark])));
      setError(text.requiredFields);
      return;
    }
    void submitRegistration();
  }

  function beginAnotherRegistration() {
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setCandidates(null);
    setSelectedCandidateId('');
    setPendingSubmission(null);
    setSuccess(null);
    setError('');
  }

  function statusLabel(status: string) {
    const normalized = status.toLowerCase();
    if (normalized === 'active') return text.active;
    if (normalized === 'inactive') return text.inactive;
    if (normalized === 'deactivated') return text.deactivated;
    return status;
  }

  function inputProps(field: keyof RegistrationForm) {
    return {
      value: form[field],
      onChange: (event: ChangeEvent<HTMLInputElement>) => updateField(field, event.target.value),
      'aria-invalid': Boolean(fieldErrors[field]),
      ...(fieldErrors[field] ? { 'aria-describedby': `${field}-error` } : {}),
    };
  }

  function renderFieldError(field: keyof RegistrationForm) {
    return fieldErrors[field] && <small id={`${field}-error`} className="patient-field-error">{fieldErrors[field]}</small>;
  }

  return (
    <div className="portal-workspace patient-search-workspace patient-registration-workspace page-enter">
      <Link to={backTo} className="portal-back-link">← {text.back}</Link>
      <header className="portal-section-heading workspace-heading patient-search-heading">
        <div>
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{text.title}</h1>
          <p>{text.intro}</p>
        </div>
      </header>

      <section className="patient-registration-panel admin-panel" aria-label={text.title}>
        {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
        {success ? (
          <div className="patient-registration-success">
            <p className="identity-alert identity-alert-success" role="status">
              {success.existing ? text.existingSuccess : text.success}
            </p>
            <dl>
              <div><dt>{text.patientName}</dt><dd>{success.name || '—'}</dd></div>
              <div><dt>{text.clinicId}</dt><dd>{success.clinicId}</dd></div>
              <div><dt>{text.patientId}</dt><dd><code>{success.patientId}</code></dd></div>
            </dl>
            <button type="button" className="button button-primary" onClick={beginAnotherRegistration}>
              {text.registerAnother}
            </button>
          </div>
        ) : candidates ? (
          <div className="patient-duplicate-panel">
            <h2>{text.duplicateTitle}</h2>
            <p>{text.duplicateIntro}</p>
            <fieldset>
              <legend>{text.candidateSelection}</legend>
              <div className="patient-duplicate-list">
                {candidates.map((candidate) => (
                  <label className="patient-duplicate-option" key={candidate.patientId}>
                    <input
                      type="radio"
                      name="duplicate-candidate"
                      value={candidate.patientId}
                      checked={selectedCandidateId === candidate.patientId}
                      onChange={() => setSelectedCandidateId(candidate.patientId)}
                    />
                    <span className="patient-duplicate-copy">
                      <strong>{candidate.clinicId} · {candidate.name}</strong>
                      <span>{text.candidateDob}: {candidate.dateOfBirth} · {text.candidateStatus}: {statusLabel(candidate.status)}</span>
                      <span>{text.candidateReason}: {candidate.matchReasons.map((reason) => (
                        reason === 'NAME_DOB' ? text.reasonNameDob : reason === 'PHONE' ? text.reasonPhone : text.reasonUnknown
                      )).join(', ') || text.reasonUnknown}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="patient-registration-actions">
              <button
                type="button"
                className="button button-primary"
                disabled={loading || !selectedCandidateId}
                onClick={() => {
                  if (selectedCandidateId) void submitRegistration(selectedCandidateId);
                  else setError(text.chooseCandidate);
                }}
              >
                {loading ? text.submitting : text.useExisting}
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={loading}
                onClick={() => {
                  setCandidates(null);
                  setSelectedCandidateId('');
                  setError('');
                }}
              >
                {text.editDetails}
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="patient-search-privacy">{text.privacy}</p>
            <form className="patient-registration-form" onSubmit={submitForm}>
              <section className="patient-registration-section">
                <h2>{text.identity}</h2>
                <div className="identity-form-grid patient-registration-grid">
                  <label>
                    <span>{text.firstName} · {text.requiredMark}</span>
                    <input autoComplete="given-name" required {...inputProps('firstName')} />
                    {renderFieldError('firstName')}
                  </label>
                  <label>
                    <span>{text.lastName} · {text.requiredMark}</span>
                    <input autoComplete="family-name" required {...inputProps('lastName')} />
                    {renderFieldError('lastName')}
                  </label>
                  <label>
                    <span>{text.dateOfBirth} · {text.requiredMark}</span>
                    <input type="date" required {...inputProps('dateOfBirth')} />
                    {renderFieldError('dateOfBirth')}
                  </label>
                  <label>
                    <span>{text.sex} · {text.requiredMark}</span>
                    <select
                      required
                      value={form.sex}
                      onChange={(event) => updateField('sex', event.target.value)}
                      aria-invalid={Boolean(fieldErrors.sex)}
                    >
                      <option value="">{text.chooseSex}</option>
                      <option value="MALE">{text.male}</option>
                      <option value="FEMALE">{text.female}</option>
                      <option value="OTHER">{text.other}</option>
                    </select>
                    {renderFieldError('sex')}
                  </label>
                </div>
              </section>

              <section className="patient-registration-section">
                <h2>{text.contact}</h2>
                <div className="identity-form-grid patient-registration-grid">
                  <label>
                    <span>{text.phoneNumber} · {text.requiredMark}</span>
                    <input type="tel" autoComplete="tel" required {...inputProps('phoneNumber')} />
                    {renderFieldError('phoneNumber')}
                  </label>
                  <label>
                    <span>{text.nextOfKinName} · {text.requiredMark}</span>
                    <input required {...inputProps('nextOfKinName')} />
                    {renderFieldError('nextOfKinName')}
                  </label>
                  <label>
                    <span>{text.nextOfKinPhone} · {text.requiredMark}</span>
                    <input type="tel" required {...inputProps('nextOfKinPhone')} />
                    {renderFieldError('nextOfKinPhone')}
                  </label>
                  <label>
                    <span>{text.villageNeighbourhood} · {text.requiredMark}</span>
                    <input required {...inputProps('villageNeighbourhood')} />
                    {renderFieldError('villageNeighbourhood')}
                  </label>
                </div>
              </section>

              <details className="patient-registration-section patient-registration-optional">
                <summary>{text.additional}</summary>
                <div className="identity-form-grid patient-registration-grid">
                  <label>
                    <span>{text.alternatePhone}</span>
                    <input type="tel" {...inputProps('alternatePhone')} />
                    {renderFieldError('alternatePhone')}
                  </label>
                  <label>
                    <span>{text.email}</span>
                    <input type="email" autoComplete="email" {...inputProps('email')} />
                    {renderFieldError('email')}
                  </label>
                  <label>
                    <span>{text.address}</span>
                    <input autoComplete="street-address" {...inputProps('address')} />
                    {renderFieldError('address')}
                  </label>
                  <label>
                    <span>{text.emergencyContactName}</span>
                    <input {...inputProps('emergencyContactName')} />
                    {renderFieldError('emergencyContactName')}
                  </label>
                  <label>
                    <span>{text.emergencyContactPhone}</span>
                    <input type="tel" {...inputProps('emergencyContactPhone')} />
                    {renderFieldError('emergencyContactPhone')}
                  </label>
                  <label>
                    <span>{text.nationalIdNumber}</span>
                    <input {...inputProps('nationalIdNumber')} />
                    {renderFieldError('nationalIdNumber')}
                  </label>
                  <label>
                    <span>{text.insuranceNumber}</span>
                    <input {...inputProps('insuranceNumber')} />
                    {renderFieldError('insuranceNumber')}
                  </label>
                  <label>
                    <span>{text.bloodGroup}</span>
                    <select value={form.bloodGroup} onChange={(event) => updateField('bloodGroup', event.target.value)}>
                      <option value="">{text.chooseBloodGroup}</option>
                      {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN'].map((group) => (
                        <option value={group} key={group}>{group === 'UNKNOWN' ? text.unknownBloodGroup : group}</option>
                      ))}
                    </select>
                    {renderFieldError('bloodGroup')}
                  </label>
                  <label>
                    <span>{text.preferredLanguage}</span>
                    <select value={form.preferredLanguage} onChange={(event) => updateField('preferredLanguage', event.target.value)}>
                      <option value="">{text.useDefaultLanguage}</option>
                      <option value="en">{text.english}</option>
                      <option value="fr">{text.french}</option>
                    </select>
                    {renderFieldError('preferredLanguage')}
                  </label>
                </div>
              </details>

              <div className="patient-registration-actions">
                <button type="submit" className="button button-primary" disabled={loading}>
                  {loading ? text.submitting : text.submit}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
