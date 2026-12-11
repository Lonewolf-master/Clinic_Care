import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { API_BASE_URL, ACCESS_TOKEN_KEY } from './api';
import type { IdentityUser } from './IdentityPortal';

/** Universal portal pages: Notifications and User settings (the nav-bar
 *  profile surface), the admin Security and Backup & Recovery monitors wired
 *  to the identity-service APIs, plus the documented "coming soon" landing for
 *  modules whose backend capabilities are not built yet. */

type Language = 'en' | 'fr';

const text = {
  en: {
    notifications: 'Notifications',
    notificationsHint: 'System alerts, reminders and announcements for your account.',
    profile: 'User settings',
    profileHint: 'Manage your profile photo, account details and preferences.',
    back: 'Back to dashboard',
    loading: 'Loading…',
    empty: 'No notifications were returned.',
    error: 'The notification service did not answer. This area becomes available when the API responds.',
    unavailable: 'Coming soon',
    username: 'Username',
    fullName: 'Full name',
    email: 'Email',
    phone: 'Phone',
    profiles: 'Access profiles',
    roles: 'Roles',
    permissions: 'Effective permissions',
    denied: 'Denied permissions',
    none: '—',
    status: 'Status',
    created: 'Created',
    channel: 'Channel',
    comingHint: 'This module is part of the approved portal design, but its backend capability is not built yet. It stays hidden until the APIs exist — see the delivery notes for the exact missing backend items.',
    photo: 'Profile photo',
    photoHint: 'Drop an image or click to choose. JPEG, PNG, WebP or GIF, up to 5 MB.',
    photoChoose: 'Drop an image here or click to choose',
    photoUploading: 'Uploading…',
    photoUpdated: 'Profile photo updated successfully',
    photoInvalidType: 'Please select a valid image file (JPEG, PNG, WebP, or GIF)',
    photoTooLarge: 'Image file size must be less than 5MB',
    photoFailed: 'Failed to upload profile image',
    photoUrlHint: 'Paste an HTTPS link to a hosted image and save it as your profile photo.',
    photoUrlLabel: 'Profile photo URL',
    photoUrlSave: 'Save photo URL',
    photoInvalidUrl: 'Enter a valid https:// image URL.',
    securityHint: 'Password policy, two-factor authentication and account sessions.',
    security: 'Security',
    backup: 'Backup & Recovery',
    actions: 'Actions',
    policy: 'Security policy',
    minPasswordLength: 'Minimum password length',
    requireUppercase: 'Require an uppercase letter',
    requireLowercase: 'Require a lowercase letter',
    requireDigit: 'Require a digit',
    requireSpecial: 'Require a special character',
    mfaRequired: 'Require two-factor authentication',
    sessionIdleTimeout: 'Session idle timeout (minutes)',
    save: 'Save changes',
    saved: 'Security policy updated',
    sessions: 'Sessions',
    sessionCreated: 'Created',
    sessionLastUsed: 'Last used',
    sessionExpires: 'Expires',
    sessionStatus: 'Status',
    sessionRole: 'Role',
    revoke: 'Revoke',
    revoked: 'Session revoked',
    revokeAll: 'Sign out everywhere',
    revokedAll: 'All sessions were revoked',
    backupHint: 'Backup posture, run history and restore drills.',
    backupStatus: 'Backup status',
    lastSuccess: 'Last successful backup',
    lastFailure: 'Last failed backup',
    rpoTarget: 'RPO target (minutes)',
    rpoSince: 'Minutes since last success',
    rpoBreached: 'RPO breached',
    verifiedAt: 'Last verified',
    dailyExpected: 'Daily verification expected',
    lastDrill: 'Last restore drill',
    runs: 'Backup runs',
    drills: 'Restore drills',
    runType: 'Type',
    runStarted: 'Started',
    runFinished: 'Finished',
    runDestination: 'Destination',
    runEncrypted: 'Encrypted',
    runVerified: 'Verified',
    drillExecuted: 'Executed',
    drillDuration: 'Duration (minutes)',
    drillRto: 'RTO met',
    drillNotes: 'Notes',
    recordDrill: 'Record a restore drill',
    drillSaved: 'Restore drill recorded',
    noRows: 'No records returned.',
  },
  fr: {
    notifications: 'Notifications',
    notificationsHint: 'Alertes, rappels et annonces du système pour votre compte.',
    profile: 'Paramètres utilisateur',
    profileHint: 'Gérez votre photo de profil, vos informations de compte et vos préférences.',
    back: 'Retour au tableau de bord',
    loading: 'Chargement…',
    empty: 'Aucune notification retournée.',
    error: 'Le service de notification n’a pas répondu. Cet espace sera disponible lorsque l’API répondra.',
    unavailable: 'Bientôt disponible',
    username: 'Nom d’utilisateur',
    fullName: 'Nom complet',
    email: 'E-mail',
    phone: 'Téléphone',
    profiles: 'Profils d’accès',
    roles: 'Rôles',
    permissions: 'Permissions effectives',
    denied: 'Permissions refusées',
    none: '—',
    status: 'Statut',
    created: 'Créé',
    channel: 'Canal',
    comingHint: 'Ce module fait partie du portail approuvé, mais sa capacité backend n’est pas encore construite. Il reste masqué tant que les API n’existent pas — voir les notes de livraison pour la liste exacte.',
    photo: 'Photo de profil',
    photoHint: 'Déposez une image ou cliquez pour choisir. JPEG, PNG, WebP ou GIF, jusqu’à 5 Mo.',
    photoChoose: 'Déposez une image ici ou cliquez pour choisir',
    photoUploading: 'Téléchargement…',
    photoUpdated: 'Photo de profil mise à jour avec succès',
    photoInvalidType: 'Veuillez choisir une image valide (JPEG, PNG, WebP ou GIF)',
    photoTooLarge: 'La taille de l’image doit être inférieure à 5 Mo',
    photoFailed: 'Échec du téléchargement de la photo de profil',
    photoUrlHint: 'Collez un lien HTTPS vers une image hébergée et enregistrez-le comme photo de profil.',
    photoUrlLabel: 'URL de la photo de profil',
    photoUrlSave: 'Enregistrer la photo',
    photoInvalidUrl: 'Saisissez une URL d’image https:// valide.',
    securityHint: 'Politique de mot de passe, authentification à deux facteurs et sessions du compte.',
    security: 'Sécurité',
    backup: 'Sauvegarde et reprise',
    actions: 'Actions',
    policy: 'Politique de sécurité',
    minPasswordLength: 'Longueur minimale du mot de passe',
    requireUppercase: 'Exiger une majuscule',
    requireLowercase: 'Exiger une minuscule',
    requireDigit: 'Exiger un chiffre',
    requireSpecial: 'Exiger un caractère spécial',
    mfaRequired: 'Exiger l’authentification à deux facteurs',
    sessionIdleTimeout: 'Délai d’inactivité de session (minutes)',
    save: 'Enregistrer',
    saved: 'Politique de sécurité mise à jour',
    sessions: 'Sessions',
    sessionCreated: 'Créée',
    sessionLastUsed: 'Dernière utilisation',
    sessionExpires: 'Expire',
    sessionStatus: 'Statut',
    sessionRole: 'Rôle',
    revoke: 'Révoquer',
    revoked: 'Session révoquée',
    revokeAll: 'Déconnecter partout',
    revokedAll: 'Toutes les sessions ont été révoquées',
    backupHint: 'État des sauvegardes, historique des exécutions et exercices de restauration.',
    backupStatus: 'État des sauvegardes',
    lastSuccess: 'Dernière sauvegarde réussie',
    lastFailure: 'Dernière sauvegarde échouée',
    rpoTarget: 'Cible RPO (minutes)',
    rpoSince: 'Minutes depuis le dernier succès',
    rpoBreached: 'RPO dépassé',
    verifiedAt: 'Dernière vérification',
    dailyExpected: 'Vérification quotidienne attendue',
    lastDrill: 'Dernier exercice de restauration',
    runs: 'Exécutions de sauvegarde',
    drills: 'Exercices de restauration',
    runType: 'Type',
    runStarted: 'Début',
    runFinished: 'Fin',
    runDestination: 'Destination',
    runEncrypted: 'Chiffrée',
    runVerified: 'Vérifiée',
    drillExecuted: 'Exécuté le',
    drillDuration: 'Durée (minutes)',
    drillRto: 'RTO respecté',
    drillNotes: 'Notes',
    recordDrill: 'Consigner un exercice de restauration',
    drillSaved: 'Exercice de restauration consigné',
    noRows: 'Aucun enregistrement retourné.',
  },
} as const;

const pageShell = (title: string, hint: string, language: Language, body: React.ReactNode, t: typeof text.en) => (
  <div className="admin-workspace universal-page">
    <header className="admin-welcome">
      <div>
        <p className="eyebrow">CLINICCARE</p>
        <h1>{title}</h1>
        <p>{hint}</p>
      </div>
    </header>
    {body}
    <p className="universal-back"><Link to="/">{t.back}</Link></p>
  </div>
);

export function NotificationsPage({ language = 'en' }: { language?: Language }) {
  const t = text[language];
  const [rows, setRows] = useState<Array<Record<string, unknown>> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? '';
    fetch(`${API_BASE_URL}/api/v1/notifications?page=1&pageSize=20`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((payload: { data?: Array<Record<string, unknown>> }) => {
        if (!controller.signal.aborted) setRows(Array.isArray(payload.data) ? payload.data : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) { setFailed(true); setRows([]); }
      });
    return () => controller.abort();
  }, []);

  const body = failed
    ? <p className="identity-alert identity-alert-error" role="alert">{t.error}</p>
    : rows === null
      ? <p className="admin-loading" role="status">{t.loading}</p>
      : rows.length === 0
        ? <p className="admin-loading">{t.empty}</p>
        : (
          <section className="admin-panel">
            <div className="admin-table-scroll">
              <table className="admin-users-table">
                <thead><tr><th>{t.status}</th><th>{t.channel}</th><th>{t.created}</th></tr></thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={String(row.notificationId ?? row.id ?? index)}>
                      <td data-label={t.status}><span className={`status-pill status-${String(row.status ?? 'pending').toLowerCase()}`}>{String(row.status ?? '—')}</span></td>
                      <td data-label={t.channel}>{String(row.channel ?? row.deliveryChannel ?? '—')}</td>
                      <td data-label={t.created}>{String(row.createdAt ?? row.queuedAt ?? '—')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );

  return pageShell(t.notifications, t.notificationsHint, language, body, t);
}

export function ProfilePage({ user, language = 'en', onUserUpdate }: { user: IdentityUser; language?: Language; onUserUpdate?: (user: IdentityUser) => void }) {
  const t = text[language];
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarUploadProgress, setAvatarUploadProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [urlSaving, setUrlSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const cloudEnv = (import.meta as ImportMeta & { env?: Record<string, string> }).env ?? {};
  const cloudName = cloudEnv.VITE_CLOUDINARY_CLOUD_NAME || '';
  const uploadPreset = cloudEnv.VITE_CLOUDINARY_UPLOAD_PRESET || 'cliniccare_profile';
  const uploadConfigured = Boolean(cloudName);

  const patchAvatar = async (avatarUrl: string) => {
    const accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? '';
    const response = await fetch(`${API_BASE_URL}/api/v1/users/me/avatar`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify({ avatarUrl }),
    });
    if (!response.ok) throw new Error(`${t.photoFailed} (${response.status})`);
    onUserUpdate?.({ ...user, avatarUrl });
  };

  const uploadToCloudinary = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', uploadPreset);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || 'Failed to upload image to Cloudinary');
    if (!data.secure_url || !data.secure_url.startsWith('https://')) throw new Error('Invalid image URL returned from Cloudinary');
    return data.secure_url;
  };

  const handleAvatarFileSelect = async (file: File) => {
    setError('');
    setMessage('');
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError(t.photoInvalidType);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(t.photoTooLarge);
      return;
    }
    setAvatarUploading(true);
    setAvatarUploadProgress(0);
    try {
      setAvatarPreview(URL.createObjectURL(file));
      const progressInterval = window.setInterval(() => {
        setAvatarUploadProgress((prev) => Math.min(prev + 10, 90));
      }, 100);
      const avatarUrl = await uploadToCloudinary(file);
      window.clearInterval(progressInterval);
      setAvatarUploadProgress(100);
      await patchAvatar(avatarUrl);
      setMessage(t.photoUpdated);
      setAvatarPreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.photoFailed);
      setAvatarPreview(null);
    } finally {
      setAvatarUploading(false);
      setAvatarUploadProgress(0);
    }
  };

  const saveAvatarUrl = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    const trimmed = avatarUrlInput.trim();
    let parsed: URL | null = null;
    try {
      parsed = new URL(trimmed);
    } catch {
      parsed = null;
    }
    if (!parsed || parsed.protocol !== 'https:') {
      setError(t.photoInvalidUrl);
      return;
    }
    setUrlSaving(true);
    try {
      await patchAvatar(trimmed);
      setMessage(t.photoUpdated);
      setAvatarUrlInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.photoFailed);
    } finally {
      setUrlSaving(false);
    }
  };

  const body = (
    <>
      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h2>{t.photo}</h2>
            <p>{t.photoHint}</p>
          </div>
          {user.avatarUrl && !avatarPreview ? <img src={user.avatarUrl} alt="" className="avatar-thumb" /> : null}
        </div>
        <div className="avatar-upload-zone">
          {avatarPreview ? (
            <div className="avatar-preview-wrapper">
              <img src={avatarPreview} alt="" className="avatar-preview" />
              {avatarUploading && (
                <div className="upload-overlay">
                  <div className="upload-spinner" aria-label={t.photoUploading} />
                  <p>{t.photoUploading}</p>
                </div>
              )}
            </div>
          ) : user.avatarUrl ? (
            <div className="avatar-preview-wrapper">
              <img src={user.avatarUrl} alt="" className="avatar-preview" />
            </div>
          ) : (
            <div className="avatar-placeholder-large" aria-hidden="true">👤</div>
          )}
          <div className="avatar-upload-controls">
            {!uploadConfigured && (
              <form className="identity-form avatar-url-form" onSubmit={(event) => void saveAvatarUrl(event)}>
                <p className="field-hint">{t.photoUrlHint}</p>
                <label><span>{t.photoUrlLabel}</span><input type="url" required placeholder="https://" value={avatarUrlInput} onChange={(event) => setAvatarUrlInput(event.target.value)} /></label>
                <button className="button button-primary" type="submit" disabled={urlSaving}>{urlSaving ? t.loading : t.photoUrlSave}</button>
              </form>
            )}
            {uploadConfigured && (
            <div
              className="drag-drop-area"
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') fileInputRef.current?.click(); }}
              onDragOver={(event) => { event.preventDefault(); event.stopPropagation(); }}
              onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                const file = event.dataTransfer.files[0];
                if (file) void handleAvatarFileSelect(file);
              }}
              aria-label={t.photo}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="file-input"
                aria-hidden="true"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleAvatarFileSelect(file);
                }}
              />
              <div className="drag-drop-content">
                <svg aria-hidden="true" width={48} height={48} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <p>{t.photoChoose}</p>
                <small>{t.photoHint}</small>
              </div>
            </div>
            )}
            {avatarUploading && (
              <div className="upload-progress">
                <div className="progress-bar" role="progressbar" aria-valuenow={avatarUploadProgress} aria-valuemin={0} aria-valuemax={100}>
                  <div className="progress-fill" style={{ width: `${avatarUploadProgress}%` }} />
                </div>
                <span>{avatarUploadProgress}%</span>
              </div>
            )}
            {error ? <p className="identity-alert identity-alert-error" role="alert">{error}</p> : null}
            {message ? <p className="identity-alert identity-alert-success" role="status">{message}</p> : null}
          </div>
        </div>
      </section>
      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h2>{user.fullName}</h2>
            <p>{user.username}</p>
          </div>
        </div>
        <div className="profile-facts">
          <p><strong>{t.fullName}:</strong> {user.fullName}</p>
          <p><strong>{t.username}:</strong> {user.username}</p>
          <p><strong>{t.email}:</strong> {user.email || t.none}</p>
          <p><strong>{t.phone}:</strong> {user.phone || t.none}</p>
          <p><strong>{t.profiles}:</strong> {user.profiles.join(', ') || t.none}</p>
          <p><strong>{t.roles}:</strong> {user.roles.join(', ') || t.none}</p>
          <p><strong>{t.permissions}:</strong> {user.permissions.filter((p) => !user.deniedPermissions?.includes(p)).join(', ') || t.none}</p>
          {user.deniedPermissions?.length ? <p><strong>{t.denied}:</strong> {user.deniedPermissions.join(', ')}</p> : null}
        </div>
      </section>
    </>
  );
  return pageShell(t.profile, t.profileHint, language, body, t);
}

async function apiJson<T>(path: string, method: string, body?: unknown): Promise<T> {
  const token = sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? '';
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const payload: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (payload as { error?: { message?: string } })?.error?.message;
    throw new Error(message ?? `Request failed (${response.status})`);
  }
  return (payload as { data?: T }).data as T;
}

type SecurityPolicy = {
  minPasswordLength?: number;
  requireUppercase?: boolean;
  requireLowercase?: boolean;
  requireDigit?: boolean;
  requireSpecial?: boolean;
  mfaRequired?: boolean;
  sessionIdleTimeoutMinutes?: number;
};

type SecuritySession = {
  sessionId: string;
  activeRole?: string;
  createdAt?: string;
  expiresAt?: string;
  lastUsedAt?: string;
  status?: string;
  revokeReason?: string | null;
};

export function SecurityPage({ language = 'en' }: { language?: Language }) {
  const t = text[language];
  const [policy, setPolicy] = useState<SecurityPolicy | null>(null);
  const [sessions, setSessions] = useState<Array<SecuritySession> | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = () => {
    const controller = new AbortController();
    void apiJson<SecurityPolicy>('/api/v1/security/policy', 'GET')
      .then((result) => setPolicy(result ?? {}))
      .catch(() => setError(t.error));
    void apiJson<{ items?: Array<SecuritySession> }>('/api/v1/security/sessions', 'GET')
      .then((result) => setSessions(result?.items ?? []))
      .catch(() => setSessions([]));
    return () => controller.abort();
  };

  useEffect(() => {
    const stop = reload();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const savePolicy = async () => {
    if (!policy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await apiJson<SecurityPolicy>('/api/v1/security/policy', 'PUT', policy);
      setPolicy(saved ?? policy);
      setNotice(t.saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.error);
    } finally {
      setBusy(false);
    }
  };

  const revokeOne = async (sessionId: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiJson(`/api/v1/security/sessions/${sessionId}`, 'DELETE');
      setNotice(t.revoked);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.error);
    } finally {
      setBusy(false);
    }
  };

  const revokeAll = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiJson('/api/v1/security/sessions', 'DELETE');
      setNotice(t.revokedAll);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.error);
    } finally {
      setBusy(false);
    }
  };

  const toggle = (field: 'requireUppercase' | 'requireLowercase' | 'requireDigit' | 'requireSpecial' | 'mfaRequired') => () => {
    setPolicy((current) => (current ? { ...current, [field]: !current[field] } : current));
  };

  const body = (
    <>
      {error ? <p className="identity-alert identity-alert-error" role="alert">{error}</p> : null}
      {notice ? <p className="identity-alert identity-alert-success" role="status">{notice}</p> : null}
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><h2>{t.policy}</h2></div></div>
        {policy === null ? (
          <p className="admin-loading" role="status">{t.loading}</p>
        ) : (
          <form className="identity-form" onSubmit={(event) => { event.preventDefault(); void savePolicy(); }}>
            <label>
              <span>{t.minPasswordLength}</span>
              <input type="number" min={8} max={64} value={policy.minPasswordLength ?? 8}
                onChange={(event) => setPolicy((current) => (current ? { ...current, minPasswordLength: Number(event.target.value) } : current))} />
            </label>
            <label>
              <span>{t.sessionIdleTimeout}</span>
              <input type="number" min={5} max={30} value={policy.sessionIdleTimeoutMinutes ?? 15}
                onChange={(event) => setPolicy((current) => (current ? { ...current, sessionIdleTimeoutMinutes: Number(event.target.value) } : current))} />
            </label>
            <fieldset>
              <legend>{t.policy}</legend>
              {(['requireUppercase', 'requireLowercase', 'requireDigit', 'requireSpecial', 'mfaRequired'] as const).map((field) => (
                <label key={field}>
                  <input type="checkbox" checked={Boolean(policy[field])} onChange={toggle(field)} /> {t[field]}
                </label>
              ))}
            </fieldset>
            <button className="button button-primary" type="submit" disabled={busy}>{busy ? t.loading : t.save}</button>
          </form>
        )}
      </section>
      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div><h2>{t.sessions}</h2></div>
          <button type="button" className="button button-secondary" disabled={busy} onClick={() => void revokeAll()}>{t.revokeAll}</button>
        </div>
        <div className="admin-table-scroll">
          <table className="admin-users-table">
            <thead><tr><th>{t.sessionRole}</th><th>{t.sessionCreated}</th><th>{t.sessionLastUsed}</th><th>{t.sessionExpires}</th><th>{t.sessionStatus}</th><th>{t.actions}</th></tr></thead>
            <tbody>
              {(sessions ?? []).map((session) => (
                <tr key={session.sessionId}>
                  <td data-label={t.sessionRole}>{String(session.activeRole ?? '—')}</td>
                  <td data-label={t.sessionCreated}>{String(session.createdAt ?? '—')}</td>
                  <td data-label={t.sessionLastUsed}>{String(session.lastUsedAt ?? '—')}</td>
                  <td data-label={t.sessionExpires}>{String(session.expiresAt ?? '—')}</td>
                  <td data-label={t.sessionStatus}><span className={`status-pill status-${String(session.status ?? 'active').toLowerCase()}`}>{String(session.status ?? '—')}</span></td>
                  <td data-label={t.actions}>
                    {String(session.status) === 'ACTIVE' ? (
                      <button type="button" className="text-button" disabled={busy} onClick={() => void revokeOne(session.sessionId)}>{t.revoke}</button>
                    ) : '—'}
                  </td>
                </tr>
              ))}
              {sessions !== null && !sessions.length ? <tr><td colSpan={6} className="admin-empty">{t.noRows}</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
  return pageShell(t.security, t.securityHint, language, body, t);
}

export function BackupPage({ language = 'en' }: { language?: Language }) {
  const t = text[language];
  const [status, setStatus] = useState<Record<string, unknown> | null>(null);
  const [runs, setRuns] = useState<Array<Record<string, unknown>> | null>(null);
  const [drills, setDrills] = useState<Array<Record<string, unknown>> | null>(null);
  const [executedAt, setExecutedAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [notes, setNotes] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = () => {
    void apiJson<Record<string, unknown>>('/api/v1/backup/status', 'GET')
      .then((result) => setStatus(result ?? {}))
      .catch(() => setError(t.error));
    void apiJson<{ items?: Array<Record<string, unknown>> }>('/api/v1/backup/runs?page=1&pageSize=20', 'GET')
      .then((result) => setRuns(result?.items ?? []))
      .catch(() => setRuns([]));
    void apiJson<{ items?: Array<Record<string, unknown>> }>('/api/v1/backup/drills?page=1&pageSize=20', 'GET')
      .then((result) => setDrills(result?.items ?? []))
      .catch(() => setDrills([]));
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recordDrill = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiJson('/api/v1/backup/drills', 'POST', {
        executedAt: executedAt ? new Date(executedAt).toISOString() : new Date().toISOString(),
        durationMinutes: Number(durationMinutes),
        notes,
      });
      setNotice(t.drillSaved);
      setExecutedAt('');
      setDurationMinutes('');
      setNotes('');
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.error);
    } finally {
      setBusy(false);
    }
  };

  const rpo = (status?.rpo ?? {}) as Record<string, unknown>;
  const verification = (status?.verification ?? {}) as Record<string, unknown>;
  const format = (value: unknown) => (value === null || value === undefined ? t.none : String(value));

  const body = (
    <>
      {error ? <p className="identity-alert identity-alert-error" role="alert">{error}</p> : null}
      {notice ? <p className="identity-alert identity-alert-success" role="status">{notice}</p> : null}
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><h2>{t.backupStatus}</h2></div></div>
        {status === null ? (
          <p className="admin-loading" role="status">{t.loading}</p>
        ) : (
          <div className="profile-facts">
            <p><strong>{t.lastSuccess}:</strong> {format((status.lastSuccessfulBackup as Record<string, unknown> | null)?.finishedAt ?? (status.lastSuccessfulBackup as Record<string, unknown> | null)?.startedAt)}</p>
            <p><strong>{t.lastFailure}:</strong> {format((status.lastFailedBackup as Record<string, unknown> | null)?.finishedAt ?? (status.lastFailedBackup as Record<string, unknown> | null)?.startedAt)}</p>
            <p><strong>{t.rpoTarget}:</strong> {format(rpo.targetMinutes)}</p>
            <p><strong>{t.rpoSince}:</strong> {format(rpo.minutesSinceLastSuccess)}</p>
            <p><strong>{t.rpoBreached}:</strong> {rpo.breached ? '✓' : '—'}</p>
            <p><strong>{t.verifiedAt}:</strong> {format(verification.lastVerifiedAt)}</p>
            <p><strong>{t.dailyExpected}:</strong> {verification.dailyExpected ? '✓' : '—'}</p>
            <p><strong>{t.lastDrill}:</strong> {format((status.lastRestoreDrill as Record<string, unknown> | null)?.executedAt)}</p>
          </div>
        )}
      </section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><h2>{t.runs}</h2></div></div>
        <div className="admin-table-scroll">
          <table className="admin-users-table">
            <thead><tr><th>{t.sessionStatus}</th><th>{t.runType}</th><th>{t.runStarted}</th><th>{t.runFinished}</th><th>{t.runDestination}</th><th>{t.runEncrypted}</th><th>{t.runVerified}</th></tr></thead>
            <tbody>
              {(runs ?? []).map((run, index) => (
                <tr key={String(run.backupId ?? index)}>
                  <td data-label={t.sessionStatus}><span className={`status-pill status-${String(run.status ?? '').toLowerCase()}`}>{format(run.status)}</span></td>
                  <td data-label={t.runType}>{format(run.backupType ?? run.type)}</td>
                  <td data-label={t.runStarted}>{format(run.startedAt)}</td>
                  <td data-label={t.runFinished}>{format(run.finishedAt)}</td>
                  <td data-label={t.runDestination}>{format(run.destinationLabel ?? run.destination)}</td>
                  <td data-label={t.runEncrypted}>{run.encrypted ? '✓' : '—'}</td>
                  <td data-label={t.runVerified}>{format(run.verifiedAt ?? (run.verification as Record<string, unknown> | undefined)?.verifiedAt)}</td>
                </tr>
              ))}
              {runs !== null && !runs.length ? <tr><td colSpan={7} className="admin-empty">{t.noRows}</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><h2>{t.drills}</h2></div></div>
        <div className="admin-table-scroll">
          <table className="admin-users-table">
            <thead><tr><th>{t.drillExecuted}</th><th>{t.drillDuration}</th><th>{t.drillRto}</th><th>{t.drillNotes}</th></tr></thead>
            <tbody>
              {(drills ?? []).map((drill, index) => (
                <tr key={String(drill.drillId ?? index)}>
                  <td data-label={t.drillExecuted}>{format(drill.executedAt)}</td>
                  <td data-label={t.drillDuration}>{format(drill.durationMinutes)}</td>
                  <td data-label={t.drillRto}>{drill.rtoMet ? '✓' : '—'}</td>
                  <td data-label={t.drillNotes}>{format(drill.notes)}</td>
                </tr>
              ))}
              {drills !== null && !drills.length ? <tr><td colSpan={4} className="admin-empty">{t.noRows}</td></tr> : null}
            </tbody>
          </table>
        </div>
        <form className="identity-form" onSubmit={(event) => void recordDrill(event)}>
          <h3>{t.recordDrill}</h3>
          <label>
            <span>{t.drillExecuted}</span>
            <input type="datetime-local" value={executedAt} onChange={(event) => setExecutedAt(event.target.value)} />
          </label>
          <label>
            <span>{t.drillDuration}</span>
            <input type="number" min={1} max={1440} required value={durationMinutes} onChange={(event) => setDurationMinutes(event.target.value)} />
          </label>
          <label>
            <span>{t.drillNotes}</span>
            <textarea required maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </label>
          <button className="button button-primary" type="submit" disabled={busy}>{busy ? t.loading : t.recordDrill}</button>
        </form>
      </section>
    </>
  );
  return pageShell(t.backup, t.backupHint, language, body, t);
}

const COMING_SOON_TITLES: Record<string, { en: string; fr: string }> = {
  clinical: { en: 'Clinical Management', fr: 'Gestion clinique' },
  security: { en: 'Security', fr: 'Sécurité' },
  backup: { en: 'Backup & Recovery', fr: 'Sauvegarde et reprise' },
  settings: { en: 'System Settings', fr: 'Paramètres système' },
};

export function ComingSoonPage({ language = 'en' }: { language?: Language }) {
  const t = text[language];
  const { moduleKey = '' } = useParams();
  const title = COMING_SOON_TITLES[moduleKey] ?? { en: t.unavailable, fr: t.unavailable };
  return pageShell(title[language], t.comingHint, language, <p className="admin-loading">{t.unavailable}</p>, t);
}
