import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { IdentityUser } from './IdentityPortal';

/**
 * Unified dynamic portal home dashboard (PNG reference design).
 *
 * One universal, permission-driven dashboard: the service cards shown are
 * derived from the signed-in user's effective permissions (granted
 * permissions minus denied permissions) and profile bundles assigned by an
 * administrator — never hardcoded role screens (DYN-PORTAL-03/04).
 * Notifications and My Profile are universal (DYN-PORTAL-05).
 *
 * Permission codes are the real identifiers from the Identity Service
 * catalogue (services/identity-service/src/permissions/catalog.js). Patient
 * Management falls back to profile bundles because PatientService routes are
 * authenticated but carry no permission codes yet (recorded in the
 * backend-gap list).
 */

type Language = 'en' | 'fr';

type CardAccess = {
  /** Any one of these effective permissions grants the card. */
  anyOf?: string[];
  /** Fallback where the owning service publishes no permission codes. */
  profiles?: string[];
  /** Available to every authenticated user. */
  universal?: boolean;
};

type ModuleCardDef = {
  id: string;
  icon: ReactNode;
  name: Record<Language, string>;
  description: Record<Language, string>;
  access: CardAccess;
  to: string;
};

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden="true" width={42} height={42} viewBox="0 0 24 24" {...stroke}>
      {children}
    </svg>
  );
}

export const HOME_MODULES: ModuleCardDef[] = [
  {
    id: 'patient-management',
    icon: <Glyph><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.6-3 2.9-4.5 5.5-4.5S13.9 16 14.5 19" /><circle cx="17" cy="9" r="2.2" /><path d="M15.6 14.2c2.3.2 4.1 1.6 4.7 4.3" /></Glyph>,
    name: { en: 'Patient Management', fr: 'Gestion des patients' },
    description: { en: 'Manage patients, demographics, records and interactions', fr: 'Gérez les patients, données démographiques, dossiers et interactions' },
    access: { profiles: ['RECEPTION', 'NURSE', 'DOCTOR', 'CASHIER', 'LABORATORY', 'PHARMACY', 'ADMIN'] },
    to: '/portals/reception/work/registration',
  },
  {
    id: 'appointments-queue',
    icon: <Glyph><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M8 3.5v3M16 3.5v3M3.5 10h17" /><path d="M9 14.5l2 2 4-4" /></Glyph>,
    name: { en: 'Appointments & Queue', fr: 'Rendez-vous et file d’attente' },
    description: { en: 'Schedule appointments and manage queues', fr: 'Planifiez les rendez-vous et gérez les files d’attente' },
    access: { anyOf: ['VIEW_CALENDAR', 'VIEW_QUEUE', 'BOOK_APPOINTMENT', 'CHECK_IN', 'ADD_WALK_IN', 'CALL_NEXT', 'MODIFY_APPOINTMENT', 'CANCEL_APPOINTMENT', 'MARK_NO_SHOW'] },
    to: '/portals/reception/work/appointments',
  },
  {
    id: 'clinical-management',
    icon: <Glyph><path d="M6 3.5v5a4.5 4.5 0 0 0 9 0v-5" /><path d="M6 3.5H4.5M15 3.5h1.5" /><path d="M10.5 13v2.2a4.3 4.3 0 0 0 8.6 0v-1.7" /><circle cx="19.1" cy="11.6" r="1.8" /></Glyph>,
    name: { en: 'Clinical Management', fr: 'Gestion clinique' },
    description: { en: 'Manage consultations, diagnoses and clinical records', fr: 'Gérez consultations, diagnostics et dossiers cliniques' },
    access: { anyOf: ['VIEW_ENCOUNTER', 'CREATE_ENCOUNTER', 'WRITE_SOAP', 'RECORD_VITALS', 'MANAGE_DIAGNOSES', 'CREATE_PRESCRIPTION', 'CREATE_LAB_REQUEST', 'FINALISE_ENCOUNTER', 'UNLOCK_ENCOUNTER'] },
    to: '/portals/doctor/work/consultation',
  },
  {
    id: 'laboratory',
    icon: <Glyph><path d="M9.5 3.5h5" /><path d="M10.5 3.5v6L5.8 17.2A2 2 0 0 0 7.5 20h9a2 2 0 0 0 1.7-2.8L13.5 9.5v-6" /><path d="M8.2 14h7.6" /></Glyph>,
    name: { en: 'Laboratory', fr: 'Laboratoire' },
    description: { en: 'Manage lab tests, results and laboratory workflows', fr: 'Gérez tests, résultats et processus de laboratoire' },
    access: { anyOf: ['VIEW_LAB_REQUESTS', 'VIEW_CATALOGUE', 'MANAGE_CATALOGUE', 'ENTER_RESULT', 'VALIDATE_RESULT', 'UPDATE_LAB_STATUS', 'PRINT_REPORT'] },
    to: '/portals/laboratory/work/worklist',
  },
  {
    id: 'pharmacy',
    icon: <Glyph><rect x="3" y="9" width="18" height="7.5" rx="3.75" transform="rotate(-40 12 12)" /><path d="M9.2 8.1l5.6 5.6" /></Glyph>,
    name: { en: 'Pharmacy', fr: 'Pharmacie' },
    description: { en: 'Manage prescriptions, inventory and dispensing', fr: 'Gérez prescriptions, inventaire et dispensation' },
    access: { anyOf: ['VIEW_FORMULARY', 'VIEW_PRESCRIPTIONS', 'DISPENSE', 'MANAGE_FORMULARY', 'VIEW_INVENTORY', 'RECORD_STOCK_MOVEMENT', 'CANCEL_PRESCRIPTION'] },
    to: '/portals/pharmacy/work/dispensing',
  },
  {
    id: 'billing-payments',
    icon: <Glyph><rect x="2.8" y="5.5" width="18.4" height="13" rx="2.5" /><path d="M2.8 10h18.4" /><path d="M6 14.5h4" /></Glyph>,
    name: { en: 'Billing & Payments', fr: 'Facturation et paiements' },
    description: { en: 'Invoices, payments, refunds and financial transactions', fr: 'Factures, paiements, remboursements et transactions financières' },
    access: { anyOf: ['BILLING_VIEW_TARIFFS', 'BILLING_CREATE_TARIFF', 'BILLING_UPDATE_TARIFF', 'BILLING_LIST_INVOICES', 'BILLING_GET_INVOICE', 'BILLING_ADD_INVOICE_ITEM', 'BILLING_RECORD_PAYMENT'] },
    to: '/billing',
  },
  {
    id: 'maternity',
    icon: <Glyph><circle cx="12" cy="7.2" r="2.6" /><path d="M8 20c.3-4.6 1.6-7.8 4-9 1.6-.8 3.4-.3 4.4 1 1.2 1.6 1.4 4.4 1.6 8" /><path d="M8 20h3" /></Glyph>,
    name: { en: 'Maternity', fr: 'Maternité' },
    description: { en: 'ANC, delivery, partograph and postnatal care', fr: 'CPN, accouchement, partogramme et soins postnatals' },
    access: { anyOf: ['VIEW_PREGNANCY', 'ENROL_PREGNANCY', 'RECORD_ANC_VISIT', 'RECORD_LABOUR'] },
    to: '/portals/nurse/work/triage-maternity',
  },
  {
    id: 'inventory-supplies',
    icon: <Glyph><path d="M4 8.2l8-4 8 4v7.6l-8 4-8-4z" /><path d="M4 8.2l8 4 8-4M12 12.2v7.6" /></Glyph>,
    name: { en: 'Inventory & Supplies', fr: 'Inventaire et fournitures' },
    description: { en: 'Manage stock, categories, suppliers and requests', fr: 'Gérez stock, catégories, fournisseurs et demandes' },
    access: { anyOf: ['VIEW_INVENTORY', 'RECORD_STOCK_MOVEMENT', 'MANAGE_FORMULARY'] },
    to: '/portals/pharmacy/work/stock',
  },
  {
    id: 'reports-analytics',
    icon: <Glyph><path d="M4 20h16" /><rect x="5.5" y="11" width="3.4" height="6" rx="1" /><rect x="10.6" y="7.5" width="3.4" height="9.5" rx="1" /><rect x="15.7" y="4.8" width="3.4" height="12.2" rx="1" /></Glyph>,
    name: { en: 'Reports & Analytics', fr: 'Rapports et analyses' },
    description: { en: 'View reports, dashboards and data analytics', fr: 'Consultez rapports, tableaux de bord et analyses' },
    access: { anyOf: ['REPORT_DASHBOARD', 'REPORT_CLINICAL_ATTENDANCE', 'REPORT_CLINICAL_MORBIDITY', 'REPORT_FINANCIAL_REVENUE', 'REPORT_LAB_TAT', 'REPORT_PHARMACY', 'REPORT_WAIT_TIMES', 'REPORT_EXPORT'] },
    to: '/portals/management/work/operations-reports',
  },
  {
    id: 'administration',
    icon: <Glyph><rect x="5.5" y="3.8" width="13" height="16.4" rx="2.2" /><path d="M9 3.8V2.6h6v1.2" /><path d="M8.6 9h6.8M8.6 12.4h6.8M8.6 15.8h4.2" /></Glyph>,
    name: { en: 'Administration', fr: 'Administration' },
    description: { en: 'User management, roles, permissions and audit logs', fr: 'Gestion des utilisateurs, rôles, permissions et journaux d’audit' },
    access: { anyOf: ['IDENTITY_LIST_USERS', 'IDENTITY_CREATE_USER', 'IDENTITY_EDIT_USER', 'IDENTITY_VIEW_AUDIT', 'IDENTITY_RESEND_INVITATION', 'IDENTITY_UNLOCK_USER', 'IDENTITY_RESET_PASSWORD', 'IDENTITY_RESET_MFA'], profiles: ['ADMIN'] },
    to: '/admin',
  },
  {
    id: 'notifications',
    icon: <Glyph><path d="M6 10a6 6 0 0 1 12 0c0 4 1.4 5.4 1.4 5.4H4.6S6 14 6 10z" /><path d="M10 18.6a2.2 2.2 0 0 0 4 0" /></Glyph>,
    name: { en: 'Notifications', fr: 'Notifications' },
    description: { en: 'View system alerts, reminders and announcements', fr: 'Consultez alertes, rappels et annonces du système' },
    access: { universal: true },
    to: '/notifications',
  },
  {
    id: 'my-profile',
    icon: <Glyph><rect x="3" y="5" width="18" height="14" rx="2.4" /><circle cx="8.8" cy="10.8" r="2.2" /><path d="M5.6 16c.5-1.8 1.7-2.7 3.2-2.7s2.7.9 3.2 2.7" /><path d="M14.6 9.8h4M14.6 13h3" /></Glyph>,
    name: { en: 'My Profile', fr: 'Mon profil' },
    description: { en: 'Manage your profile, password and preferences', fr: 'Gérez votre profil, mot de passe et préférences' },
    access: { universal: true },
    to: '/profile',
  },
  {
    id: 'security',
    icon: <Glyph><path d="M12 3.2l7 2.8v5.4c0 4.2-2.8 7.4-7 9.4-4.2-2-7-5.2-7-9.4V6z" /><path d="M9.2 11.8l2 2 3.6-3.8" /></Glyph>,
    name: { en: 'Security', fr: 'Sécurité' },
    description: { en: 'Password policy, 2FA, sessions and security logs', fr: 'Politique de mot de passe, 2FA, sessions et journaux de sécurité' },
    access: { profiles: ['ADMIN'] },
    to: '/coming-soon/security',
  },
  {
    id: 'backup-recovery',
    icon: <Glyph><path d="M7.5 17.5a4.5 4.5 0 0 1-.6-8.96A5.5 5.5 0 0 1 17.4 9.6a3.95 3.95 0 0 1-.4 7.9" /><path d="M12 20.5v-7M9.4 16l2.6-2.6 2.6 2.6" /></Glyph>,
    name: { en: 'Backup & Recovery', fr: 'Sauvegarde et reprise' },
    description: { en: 'Backup status, restore data and disaster recovery', fr: 'État des sauvegardes, restauration et reprise après sinistre' },
    access: { profiles: ['ADMIN'] },
    to: '/coming-soon/backup',
  },
  {
    id: 'system-settings',
    icon: <Glyph><circle cx="12" cy="12" r="3.1" /><path d="M12 2.8l1.2 2.4 2.6.5 1.9-1 .9 2.3 2.3.9-1 1.9.5 2.6 2.4 1.2-2.4 1.2-.5 2.6 1 1.9-2.3.9-.9 2.3-2.6-.5-1.9 1L13.2 21 12 18.6l-1.2 2.4-2.6-.5-1.9 1-.9-2.3-2.3-.9 1-1.9-.5-2.6L2.8 12l2.4-1.2.5-2.6-1-1.9 2.3-.9.9-2.3 2.6.5 1.9-1z" /></Glyph>,
    name: { en: 'System Settings', fr: 'Paramètres système' },
    description: { en: 'General settings, configurations and integrations', fr: 'Paramètres généraux, configurations et intégrations' },
    access: { profiles: ['ADMIN'] },
    to: '/coming-soon/settings',
  },
];

export function hasCardAccess(access: CardAccess, user: IdentityUser): boolean {
  if (access.universal) return true;
  const effective = user.permissions.filter((code) => !user.deniedPermissions?.includes(code));
  if (access.anyOf?.some((code) => effective.includes(code))) return true;
  if (access.profiles?.some((profile) => user.profiles.includes(profile))) return true;
  return false;
}

const copy = {
  en: {
    manage: 'Manage your hospital operations and settings',
    search: 'Find a setting or module...',
    footnote: 'Only modules and settings you have permission to access are shown.',
    contact: 'Contact your administrator for more access.',
    rights: '© 2025 ClinicCare. Santé Plus Polyclinic. All rights reserved.',
    notifications: 'Notifications',
    help: 'Help',
    cardRole: 'Service module',
    noMatch: 'No module matches your search.',
  },
  fr: {
    manage: 'Gérez les opérations et paramètres de votre hôpital',
    search: 'Trouver un paramètre ou un module...',
    footnote: 'Seuls les modules et paramètres autorisés pour votre compte sont affichés.',
    contact: 'Contactez votre administrateur pour plus d’accès.',
    rights: '© 2025 ClinicCare. Polyclinique Santé Plus. Tous droits réservés.',
    notifications: 'Notifications',
    help: 'Aide',
    cardRole: 'Module de service',
    noMatch: 'Aucun module ne correspond à votre recherche.',
  },
} as const;

function greetingFor(language: Language, fullName: string): string {
  const first = fullName.split(' ')[0] || fullName;
  const hour = new Date().getHours();
  if (language === 'fr') {
    return hour < 18 ? `Bonjour, ${first} 👋` : `Bonsoir, ${first} 👋`;
  }
  return hour < 12 ? `Good morning, ${first} 👋` : hour < 18 ? `Good afternoon, ${first} 👋` : `Good evening, ${first} 👋`;
}

export function DashboardHome({
  user,
  language = 'en',
}: {
  user: IdentityUser;
  language?: Language;
}) {
  const [query, setQuery] = useState('');
  const t = copy[language];

  const visibleCards = useMemo(
    () => HOME_MODULES.filter((card) => hasCardAccess(card.access, user)),
    [user],
  );

  const shownCards = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return visibleCards;
    return visibleCards.filter((card) =>
      `${card.name.en} ${card.name.fr} ${card.description.en} ${card.description.fr}`.toLowerCase().includes(needle),
    );
  }, [visibleCards, query]);

  return (
    <div className="portal-home">
      <main id="main-content" className="portal-home-main">
        <div className="portal-home-hero">
          <h1>{greetingFor(language, user.fullName)}</h1>
          <p>{t.manage}</p>
          <label className="portal-home-search">
            <span className="sr-only">{t.search}</span>
            <svg aria-hidden="true" width={19} height={19} viewBox="0 0 24 24" {...stroke}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
            <input
              type="search"
              placeholder={t.search}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>

        <section className="portal-card-grid" aria-label={t.cardRole}>
          {shownCards.map((card) => (
            <Link key={card.id} to={card.to} className="portal-module-card">
              <span className="portal-module-icon">{card.icon}</span>
              <strong>{card.name[language]}</strong>
              <span>{card.description[language]}</span>
            </Link>
          ))}
          {!shownCards.length && <p className="portal-home-empty">{t.noMatch}</p>}
        </section>

        <p className="portal-home-footnote">
          <svg aria-hidden="true" width={18} height={18} viewBox="0 0 24 24" {...stroke}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8.2v.1" /></svg>
          <span>{t.footnote}<br />{t.contact}</span>
        </p>
      </main>
      <footer className="portal-home-footer">{t.rights}</footer>
    </div>
  );
}
