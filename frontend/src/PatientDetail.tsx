import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from './api';

type Language = 'en' | 'fr';

interface PatientRecord {
  patientId: string;
  name: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  phone?: string;
  email?: string;
  insuranceNumber?: string;
  medicalRecordNumber?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface Barcode {
  barcode: string;
  generatedAt?: string;
}

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

const copy = {
  en: {
    back: 'Back to patient search',
    eyebrow: 'Patient registry',
    title: 'Patient record',
    loading: 'Loading patient record…',
    details: 'Patient details',
    photo: 'Patient photo',
    photoEmpty: 'No photo is on file.',
    photoUnavailable: 'You do not have permission to view patient photos.',
    photoChoose: 'Choose JPEG photo',
    photoUploading: 'Uploading…',
    photoUploaded: 'Patient photo updated.',
    photoInvalidType: 'Choose a JPEG image.',
    photoTooLarge: 'The photo must be 2 MB or smaller.',
    barcode: 'Patient barcode',
    generateBarcode: 'Generate barcode',
    generatingBarcode: 'Generating…',
    barcodeUnavailable: 'You do not have permission to generate patient barcodes.',
    noToken: 'Your access token is missing. Sign in again.',
    invalidResponse: 'The patient service returned an invalid response.',
    requestFailed: (status: number) => `Patient request failed (HTTP ${status}).`,
    fieldLabels: {
      patientId: 'Patient ID',
      name: 'Name',
      dateOfBirth: 'Date of birth',
      gender: 'Gender',
      address: 'Address',
      phone: 'Phone',
      email: 'Email',
      insuranceNumber: 'Insurance number',
      medicalRecordNumber: 'Medical record number',
      status: 'Status',
      createdAt: 'Created',
      updatedAt: 'Last updated',
    },
  },
  fr: {
    back: 'Retour à la recherche',
    eyebrow: 'Registre des patients',
    title: 'Dossier patient',
    loading: 'Chargement du dossier patient…',
    details: 'Informations du patient',
    photo: 'Photo du patient',
    photoEmpty: 'Aucune photo enregistrée.',
    photoUnavailable: 'Vous ne disposez pas des droits nécessaires pour consulter les photos.',
    photoChoose: 'Choisir une photo JPEG',
    photoUploading: 'Téléversement…',
    photoUploaded: 'La photo du patient a été mise à jour.',
    photoInvalidType: 'Choisissez une image JPEG.',
    photoTooLarge: 'La photo doit peser au plus 2 Mo.',
    barcode: 'Code-barres du patient',
    generateBarcode: 'Générer le code-barres',
    generatingBarcode: 'Génération…',
    barcodeUnavailable: 'Vous ne disposez pas des droits nécessaires pour générer un code-barres.',
    noToken: 'Votre jeton d’accès est absent. Reconnectez-vous.',
    invalidResponse: 'Le service patient a renvoyé une réponse invalide.',
    requestFailed: (status: number) => `Échec de la requête patient (HTTP ${status}).`,
    fieldLabels: {
      patientId: 'Identifiant patient',
      name: 'Nom',
      dateOfBirth: 'Date de naissance',
      gender: 'Genre',
      address: 'Adresse',
      phone: 'Téléphone',
      email: 'Courriel',
      insuranceNumber: 'Numéro d’assurance',
      medicalRecordNumber: 'Numéro de dossier médical',
      status: 'Statut',
      createdAt: 'Créé le',
      updatedAt: 'Mis à jour le',
    },
  },
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function responsePayload(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

function apiError(payload: unknown, status: number, language: Language): string {
  if (isRecord(payload)) {
    const error = isRecord(payload.error) ? payload.error : payload;
    if (typeof error.message === 'string' && error.message.trim()) return error.message;
  }
  return copy[language].requestFailed(status);
}

function parsePatient(value: unknown): PatientRecord {
  const data = isRecord(value) && isRecord(value.data) ? value.data : value;
  if (!isRecord(data) || typeof data.patientId !== 'string') throw new Error('invalid patient response');
  const name = typeof data.name === 'string'
    ? data.name
    : [data.firstName, data.lastName].filter((part): part is string => typeof part === 'string' && part.length > 0).join(' ');
  if (!name) throw new Error('invalid patient response');

  const optionalString = (key: string) => {
    const field = data[key];
    return typeof field === 'string' ? field : undefined;
  };
  return {
    patientId: data.patientId,
    name,
    dateOfBirth: optionalString('dateOfBirth'),
    gender: optionalString('gender'),
    address: optionalString('address'),
    phone: optionalString('phone'),
    email: optionalString('email'),
    insuranceNumber: optionalString('insuranceNumber'),
    medicalRecordNumber: optionalString('medicalRecordNumber'),
    status: optionalString('status'),
    createdAt: optionalString('createdAt'),
    updatedAt: optionalString('updatedAt'),
  };
}

function parseBarcode(value: unknown): Barcode {
  const data = isRecord(value) && isRecord(value.data) ? value.data : value;
  if (!isRecord(data) || typeof data.barcode !== 'string' || !data.barcode.trim()) {
    throw new Error('invalid barcode response');
  }
  return {
    barcode: data.barcode,
    generatedAt: typeof data.generatedAt === 'string' ? data.generatedAt : undefined,
  };
}

export function PatientDetailPage({
  language,
  patientId,
  backTo,
  canDownloadPhoto,
  canUploadPhoto,
  canGenerateBarcode,
}: {
  language: Language;
  patientId: string;
  backTo: string;
  canDownloadPhoto: boolean;
  canUploadPhoto: boolean;
  canGenerateBarcode: boolean;
}) {
  const text = copy[language];
  const [patient, setPatient] = useState<PatientRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [photoNotice, setPhotoNotice] = useState('');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [barcode, setBarcode] = useState<Barcode | null>(null);
  const [barcodeError, setBarcodeError] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setPatient(null);
    setLoading(true);
    setError('');
    setPhotoUrl('');
    setPhotoError('');
    setPhotoNotice('');
    setBarcode(null);
    setBarcodeError('');
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) {
      setError(text.noToken);
      setLoading(false);
      return () => controller.abort();
    }

    async function loadPatient() {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/v1/PatientServices/${encodeURIComponent(patientId)}`,
          { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }, signal: controller.signal },
        );
        const payload = await responsePayload(response);
        if (!response.ok) throw new Error(apiError(payload, response.status, language));
        let parsed: PatientRecord;
        try {
          parsed = parsePatient(payload);
        } catch {
          throw new Error(text.invalidResponse);
        }
        if (active) setPatient(parsed);
      } catch (requestError) {
        if (active && !controller.signal.aborted) {
          setError(requestError instanceof Error ? requestError.message : text.invalidResponse);
        }
      } finally {
        if (active && !controller.signal.aborted) setLoading(false);
      }
    }

    void loadPatient();
    return () => {
      active = false;
      controller.abort();
    };
  }, [language, patientId, text.invalidResponse, text.noToken]);

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  const loadPhoto = useCallback(async (signal?: AbortSignal): Promise<void> => {
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) throw new Error(text.noToken);
    setPhotoLoading(true);
    setPhotoError('');
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/v1/PatientServices/${encodeURIComponent(patientId)}/photo`,
        { headers: { Accept: 'image/jpeg', Authorization: `Bearer ${token}` }, signal },
      );
      if (response.status === 404) {
        setPhotoUrl('');
        return;
      }
      if (!response.ok) {
        const payload = await responsePayload(response);
        throw new Error(apiError(payload, response.status, language));
      }
      const nextUrl = URL.createObjectURL(await response.blob());
      setPhotoUrl(nextUrl);
    } finally {
      if (!signal?.aborted) setPhotoLoading(false);
    }
  }, [language, patientId, text.noToken]);

  useEffect(() => {
    if (!canDownloadPhoto) return undefined;
    const controller = new AbortController();
    void loadPhoto(controller.signal).catch((requestError: unknown) => {
      if (!controller.signal.aborted) {
        setPhotoError(requestError instanceof Error ? requestError.message : text.invalidResponse);
      }
    });
    return () => controller.abort();
  }, [canDownloadPhoto, loadPhoto, text.invalidResponse]);

  async function generateBarcode() {
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) {
      setBarcodeError(text.noToken);
      return;
    }
    setBarcodeError('');
    setBarcode(null);
    setBarcodeLoading(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/v1/PatientServices/${encodeURIComponent(patientId)}/barcode`,
        { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } },
      );
      const payload = await responsePayload(response);
      if (!response.ok) throw new Error(apiError(payload, response.status, language));
      try {
        setBarcode(parseBarcode(payload));
      } catch {
        throw new Error(text.invalidResponse);
      }
    } catch (requestError) {
      setBarcodeError(requestError instanceof Error ? requestError.message : text.invalidResponse);
    } finally {
      setBarcodeLoading(false);
    }
  }

  async function uploadPhoto(file: File | undefined) {
    setPhotoError('');
    setPhotoNotice('');
    if (!file) return;
    if (file.type !== 'image/jpeg') {
      setPhotoError(text.photoInvalidType);
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError(text.photoTooLarge);
      return;
    }
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) {
      setPhotoError(text.noToken);
      return;
    }
    setPhotoUploading(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/v1/PatientServices/${encodeURIComponent(patientId)}/photo`,
        {
          method: 'PUT',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/octet-stream',
          },
          body: file,
        },
      );
      const payload = await responsePayload(response);
      if (!response.ok) throw new Error(apiError(payload, response.status, language));
      setPhotoNotice(text.photoUploaded);
      if (canDownloadPhoto) await loadPhoto();
    } catch (requestError) {
      setPhotoError(requestError instanceof Error ? requestError.message : text.invalidResponse);
    } finally {
      setPhotoUploading(false);
    }
  }

  const fields: Array<[keyof typeof text.fieldLabels, string | undefined]> = patient ? [
    ['patientId', patient.patientId],
    ['name', patient.name],
    ['dateOfBirth', patient.dateOfBirth],
    ['gender', patient.gender],
    ['address', patient.address],
    ['phone', patient.phone],
    ['email', patient.email],
    ['insuranceNumber', patient.insuranceNumber],
    ['medicalRecordNumber', patient.medicalRecordNumber],
    ['status', patient.status],
    ['createdAt', patient.createdAt],
    ['updatedAt', patient.updatedAt],
  ] : [];

  return (
    <div className="portal-workspace patient-search-workspace patient-detail-workspace page-enter">
      <Link to={backTo} className="portal-back-link">← {text.back}</Link>
      <header className="portal-section-heading workspace-heading patient-search-heading">
        <div>
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{text.title}</h1>
          {patient && <p>{patient.name} · <code>{patient.patientId}</code></p>}
        </div>
      </header>

      {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
      {loading && <p className="admin-loading" role="status">{text.loading}</p>}

      {patient && (
        <div className="patient-detail-grid">
          <section className="patient-registration-section admin-panel" aria-label={text.details}>
            <h2>{text.details}</h2>
            <dl className="patient-detail-fields">
              {fields.map(([key, value]) => value ? (
                <div key={key}>
                  <dt>{text.fieldLabels[key]}</dt>
                  <dd>{value}</dd>
                </div>
              ) : null)}
            </dl>
          </section>

          <section className="patient-registration-section admin-panel" aria-label={text.photo}>
            <h2>{text.photo}</h2>
            {photoError && <p className="identity-alert identity-alert-error" role="alert">{photoError}</p>}
            {canDownloadPhoto ? (
              <>
                {photoLoading && <p className="admin-loading" role="status">{text.loading}</p>}
                {photoUrl ? <img className="patient-detail-photo" src={photoUrl} alt={text.photo} /> : !photoLoading && <p>{text.photoEmpty}</p>}
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={photoLoading}
                  onClick={() => { void loadPhoto().catch((requestError: unknown) => setPhotoError(requestError instanceof Error ? requestError.message : text.invalidResponse)); }}
                >
                  {language === 'fr' ? 'Actualiser la photo' : 'Refresh photo'}
                </button>
              </>
            ) : <p>{text.photoUnavailable}</p>}
            {canUploadPhoto && (
              <div className="patient-photo-upload">
                <label>
                  <span>{text.photoChoose}</span>
                  <input
                    type="file"
                    accept="image/jpeg"
                    disabled={photoUploading}
                    onChange={(event) => {
                      void uploadPhoto(event.target.files?.[0]);
                      event.currentTarget.value = '';
                    }}
                  />
                </label>
                {photoUploading && <p role="status">{text.photoUploading}</p>}
                {photoNotice && <p role="status">{photoNotice}</p>}
              </div>
            )}
          </section>

          <section className="patient-registration-section admin-panel" aria-label={text.barcode}>
            <h2>{text.barcode}</h2>
            {canGenerateBarcode ? (
              <>
                <button type="button" className="button button-secondary" disabled={barcodeLoading} onClick={() => { void generateBarcode(); }}>
                  {barcodeLoading ? text.generatingBarcode : text.generateBarcode}
                </button>
                {barcodeError && <p className="identity-alert identity-alert-error" role="alert">{barcodeError}</p>}
                {barcode && (
                  <div className="patient-barcode-result">
                    {barcode.barcode.startsWith('data:image/') ? (
                      <img src={barcode.barcode} alt={text.barcode} />
                    ) : <code>{barcode.barcode}</code>}
                    {barcode.generatedAt && <small>{barcode.generatedAt}</small>}
                  </div>
                )}
              </>
            ) : <p>{text.barcodeUnavailable}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
