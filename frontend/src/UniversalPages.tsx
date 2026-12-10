import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { API_BASE_URL, ACCESS_TOKEN_KEY } from './api';
import type { IdentityUser } from './IdentityPortal';

/** Universal portal pages: Notifications and My Profile (DYN-PORTAL-05),
 *  plus the documented "coming soon" landing for modules whose backend
 *  capabilities are not built yet. */

type Language = 'en' | 'fr';

const text = {
  en: {
    notifications: 'Notifications',
    notificationsHint: 'System alerts, reminders and announcements for your account.',
    profile: 'My Profile',
    profileHint: 'Your ClinicCare account information.',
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
  },
  fr: {
    notifications: 'Notifications',
    notificationsHint: 'Alertes, rappels et annonces du système pour votre compte.',
    profile: 'Mon profil',
    profileHint: 'Informations de votre compte ClinicCare.',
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

export function ProfilePage({ user, language = 'en' }: { user: IdentityUser; language?: Language }) {
  const t = text[language];
  const body = (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h2>{user.fullName}</h2>
          <p>{user.username}</p>
        </div>
        {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="avatar-thumb" /> : null}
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
  );
  return pageShell(t.profile, t.profileHint, language, body, t);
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
