import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from './api';

const REFRESH_TOKEN_KEY = 'cliniccare.session.refresh-token.v1';

export interface IdentityUser {
  userId: string;
  username: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  role: string;
  roles: string[];
  profiles: string[];
  permissions: string[];
  deniedPermissions: string[];
  isActive: boolean;
  activatedAt: string | null;
  activationStatus: string;
}

interface Profile {
  id: string;
  name: string;
  roles: string[];
  permissions: string[];
}

interface Permission {
  code: string;
  portal: string;
  roles: string[];
  denied?: boolean;
}

interface InviteResult {
  invitation?: {
    activationUrl?: string;
    deliveryStatus: string;
    expiresAt: string;
    failureCode?: string | null;
  };
}

interface ApiEnvelope<T> {
  data?: T;
  error?: {
    message?: string;
    details?: Array<{ field?: string; messageKey?: string }>;
    fields?: Array<{ field?: string; message?: string }>;
  };
}

export const REFRESH_TOKEN_STORAGE_KEY = REFRESH_TOKEN_KEY;

export async function identityRequest<T>(
  path: string,
  token?: string,
  body?: unknown,
  signal?: AbortSignal,
  method?: 'GET' | 'POST' | 'PUT',
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const payload = await response.json().catch(() => null) as ApiEnvelope<T> | null;
  if (!response.ok) {
    const detail = payload?.error?.details?.[0] ?? payload?.error?.fields?.[0];
    throw new Error(detail?.field
      ? `${detail.field}: ${'messageKey' in detail ? detail.messageKey : detail.message ?? payload?.error?.message ?? 'Request failed'}`
      : payload?.error?.message ?? `Request failed (${response.status})`);
  }
  return (payload && Object.hasOwn(payload, 'data') ? payload.data : payload) as T;
}

export function saveIdentityTokens(data: { accessToken?: string; refreshToken?: string }) {
  if (data.accessToken) sessionStorage.setItem(ACCESS_TOKEN_KEY, data.accessToken);
  if (data.refreshToken) sessionStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken);
  window.dispatchEvent(new Event('cliniccare-session-updated'));
}

function clearTokens() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  window.dispatchEvent(new Event('cliniccare-session-updated'));
}

export function IdentityEntry({
  onAuthenticated,
}: {
  onAuthenticated: (user: IdentityUser) => void;
}) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const invitationToken = searchParams.get('token') ?? '';
  const [mode, setMode] = useState<'login' | 'activate' | 'change-password' | 'mfa'>(invitationToken ? 'activate' : 'login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [mfaEnrolled, setMfaEnrolled] = useState(false);
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (invitationToken) setMode('activate');
  }, [invitationToken]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    if ((mode === 'activate' || mode === 'change-password') && password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'activate') {
        await identityRequest('/api/v1/auth/activate', undefined, { token: invitationToken, password });
        setMessage('Your account is activated. You can now sign in.');
        setMode('login');
        setPassword('');
        setConfirmation('');
        navigate('/', { replace: true });
      } else if (mode === 'mfa') {
        if (!mfaEnrolled && !mfaSetup) {
          const setup = await identityRequest<{ secret: string; otpauthUri: string }>(
            '/api/v1/auth/mfa/setup',
            undefined,
            { challengeToken },
          );
          setMfaSetup(setup);
          setMessage('Add this account to your authenticator app, then enter its 6-digit code.');
        } else {
          const result = await identityRequest<{
            accessToken?: string;
            refreshToken?: string;
            user?: IdentityUser;
          }>('/api/v1/auth/mfa/verify', undefined, { challengeToken, code: mfaCode });
          if (!result.accessToken || !result.user) throw new Error('The identity service did not return an authenticated session.');
          saveIdentityTokens(result);
          onAuthenticated(result.user);
          navigate('/', { replace: true });
        }
      } else if (mode === 'change-password') {
        const accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? '';
        const result = await identityRequest<{ accessToken?: string; refreshToken?: string; user?: IdentityUser }>(
          '/api/v1/auth/change-password',
          accessToken,
          { currentPassword, newPassword: password },
        );
        if (!result.accessToken || !result.user) throw new Error('The identity service did not return a new session.');
        saveIdentityTokens(result);
        onAuthenticated(result.user);
      } else {
        const result = await identityRequest<{
          accessToken?: string;
          refreshToken?: string;
          user?: IdentityUser;
          mfaRequired?: boolean;
          mfaEnrolled?: boolean;
          challengeToken?: string;
        }>('/api/v1/auth/login', undefined, { username, password });
        if (!result.accessToken || !result.user) {
          if (result.mfaRequired && result.challengeToken) {
            setChallengeToken(result.challengeToken);
            setMfaEnrolled(Boolean(result.mfaEnrolled));
            setMfaSetup(null);
            setMfaCode('');
            setMode('mfa');
            setMessage(result.mfaEnrolled
              ? 'Enter the current 6-digit code from your authenticator app.'
              : 'Set up an authenticator app to finish signing in.');
            return;
          }
          throw new Error('The identity service did not return an authenticated session.');
        }
        saveIdentityTokens(result);
        if ((result.user as IdentityUser & { mustChangePassword?: boolean }).mustChangePassword) {
          setCurrentPassword(password);
          setPassword('');
          setConfirmation('');
          setMode('change-password');
          setMessage('Set a new password before continuing.');
        } else {
          onAuthenticated(result.user);
          navigate('/', { replace: true });
        }
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to complete the request.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="identity-entry">
      <section className="identity-entry-card">
        <Link className="identity-brand" to="/" aria-label="ClinicCare home">
          <span className="brand-mark"><span /></span>
          <span><strong>cliniccare</strong><small>CARE, CONNECTED</small></span>
        </Link>
        <p className="eyebrow">{mode === 'login' ? 'SECURE STAFF ACCESS' : mode === 'activate' ? 'ACCOUNT ACTIVATION' : mode === 'mfa' ? 'MULTI-FACTOR SIGN-IN' : 'PASSWORD UPDATE'}</p>
        <h1>{mode === 'login' ? 'Welcome back.' : mode === 'activate' ? 'Set up your account.' : mode === 'mfa' ? 'Verify your identity.' : 'Choose a new password.'}</h1>
        <p className="identity-entry-intro">
          {mode === 'login'
            ? 'Sign in to open the ClinicCare workspace assigned to your account.'
            : mode === 'activate'
              ? 'Choose a password to activate your one-time invitation.'
              : mode === 'mfa'
                ? 'Complete the second authentication step for your account.'
                : 'Your administrator requires a password update before you continue.'}
        </p>
        {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
        {message && <p className="identity-alert identity-alert-success" role="status">{message}</p>}
        <form className="identity-form" onSubmit={submit}>
          {mode === 'login' && (
            <label>
              <span>Username</span>
              <input autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} />
            </label>
          )}
          {mode === 'change-password' && <label><span>Current password</span><input autoComplete="current-password" required type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>}
          {mode !== 'mfa' && (
            <label>
              <span>{mode === 'login' ? 'Password' : mode === 'activate' ? 'Create password' : 'New password'}</span>
              <input
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'login' ? undefined : 8}
                required
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
          )}
          {mode === 'mfa' && mfaSetup && (
            <div className="mfa-setup-panel">
              <strong>Authenticator setup</strong>
              <p>Enter this secret manually, or add the following URI in your authenticator app.</p>
              <code>{mfaSetup.secret}</code>
              <code>{mfaSetup.otpauthUri}</code>
            </div>
          )}
          {mode === 'mfa' && (
            <label><span>6-digit code</span><input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} /></label>
          )}
          {(mode === 'activate' || mode === 'change-password') && (
            <label><span>Confirm password</span><input autoComplete="new-password" minLength={8} required type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
          )}
          <button className="button button-primary identity-submit" disabled={busy} type="submit">
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'activate' ? 'Activate account' : mode === 'mfa' && !mfaEnrolled && !mfaSetup ? 'Set up authenticator' : mode === 'mfa' ? 'Verify code' : 'Update password'}
          </button>
        </form>
        {mode === 'login' && invitationToken && (
          <p className="identity-link-note">Invitation detected. Finish activation using the link you received.</p>
        )}
        {mode === 'activate' && !invitationToken && (
          <p className="identity-alert identity-alert-error" role="alert">This invitation link is missing its token.</p>
        )}
        {mode === 'login' && (
          <p className="identity-footnote">Accounts and workspace access are provisioned by your ClinicCare administrator.</p>
        )}
      </section>
      <aside className="identity-entry-aside" aria-label="ClinicCare information">
        <div className="identity-aside-mark">+</div>
        <p className="eyebrow">CLINIC OPERATIONS</p>
        <h2>Connected care starts with the right access.</h2>
        <p>Your assigned profiles determine which workspaces and actions are available to you.</p>
      </aside>
    </main>
  );
}

export function AdminWorkspace({
  user,
  onLogout,
}: {
  user: IdentityUser;
  onLogout: () => void;
}) {
  const token = sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? '';
  const [users, setUsers] = useState<IdentityUser[]>([]);
  const [userPagination, setUserPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [auditRows, setAuditRows] = useState<Array<Record<string, unknown>>>([]);
  const [auditPagination, setAuditPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [selectedProfiles, setSelectedProfiles] = useState<string[]>([]);
  const [deniedPermissions, setDeniedPermissions] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'users' | 'audit'>('users');
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<IdentityUser | null>(null);
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState({ username: '', fullName: '', email: '', phone: '', deliveryChannel: 'EMAIL' });
  const [invite, setInvite] = useState<InviteResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const activeProfileIds = useMemo(() => new Set(user.profiles), [user.profiles]);
  const filteredUsers = users;

  async function loadUsers(page = 1, signal?: AbortSignal) {
    const query = new URLSearchParams({ page: String(page), pageSize: '100' });
    if (filter.trim()) query.set('q', filter.trim());
    const result = await identityRequest<{
      items?: IdentityUser[];
      pagination?: { page: number; totalPages: number; total: number };
    }>(`/api/v1/users?${query}`, token, undefined, signal);
    setUsers(result.items ?? []);
    setUserPagination(result.pagination ?? { page, totalPages: 1, total: result.items?.length ?? 0 });
  }

  async function loadAudit(page = 1, signal?: AbortSignal) {
    const result = await identityRequest<{
      items?: Array<Record<string, unknown>>;
      pagination?: { page: number; totalPages: number; total: number };
    }>(`/api/v1/audit-logs?page=${page}&pageSize=100`, token, undefined, signal);
    setAuditRows(result.items ?? []);
    setAuditPagination(result.pagination ?? { page, totalPages: 1, total: result.items?.length ?? 0 });
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      loadUsers(1, controller.signal),
      identityRequest<{ availableProfiles?: Profile[] }>('/api/v1/users/permissions', token, undefined, controller.signal)
        .then((result) => setProfiles(result.availableProfiles ?? [])),
      loadAudit(1, controller.signal),
    ]).catch((requestError: unknown) => {
      if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : 'Unable to load administration data.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [token]);

  useEffect(() => {
    if (loading) return undefined;
    const timer = window.setTimeout(() => {
      loadUsers(1).catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : 'Unable to search users.'));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [filter]);

  useEffect(() => {
    if (!selectedProfiles.length) {
      setPermissions([]);
      return;
    }
    const controller = new AbortController();
    const query = encodeURIComponent(selectedProfiles.join(','));
    identityRequest<{ items?: Permission[] }>(`/api/v1/users/permissions?profiles=${query}`, token, undefined, controller.signal)
      .then((result) => {
        const items = result.items ?? [];
        setPermissions(items);
        const codes = new Set(items.map(({ code }) => code));
        setDeniedPermissions((current) => current.filter((code) => codes.has(code)));
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : 'Unable to load profile permissions.');
      });
    return () => controller.abort();
  }, [selectedProfiles, token]);

  function startCreate() {
    setEditingUser(null);
    setForm({ username: '', fullName: '', email: '', phone: '', deliveryChannel: 'EMAIL' });
    setSelectedProfiles([]);
    setDeniedPermissions([]);
    setInvite(null);
    setError('');
    setNotice('');
    setFormOpen(true);
  }

  function startEdit(item: IdentityUser) {
    setEditingUser(item);
    setForm({ username: item.username, fullName: item.fullName, email: item.email ?? '', phone: item.phone ?? '', deliveryChannel: 'EMAIL' });
    setSelectedProfiles(item.profiles);
    setDeniedPermissions(item.deniedPermissions);
    setInvite(null);
    setError('');
    setNotice('');
    setFormOpen(true);
  }

  function toggleProfile(id: string) {
    setSelectedProfiles((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }

  function toggleDenied(code: string) {
    setDeniedPermissions((current) => current.includes(code) ? current.filter((value) => value !== code) : [...current, code]);
  }

  async function submitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (editingUser) {
        await identityRequest(`/api/v1/users/${editingUser.userId}`, token, {
          profiles: selectedProfiles,
          deniedPermissions,
          fullName: form.fullName,
          email: form.email || null,
          phone: form.phone || null,
        }, undefined, 'PUT');
        setNotice('Account access was updated.');
        setFormOpen(false);
      } else {
        const result = await identityRequest<InviteResult>('/api/v1/users', token, {
          username: form.username,
          fullName: form.fullName,
          email: form.email || undefined,
          phone: form.phone || undefined,
          profiles: selectedProfiles,
          deniedPermissions,
          deliveryChannel: form.deliveryChannel,
        });
        setInvite(result);
        setNotice(result.invitation?.deliveryStatus === 'accepted'
          ? 'The invitation was accepted by the configured delivery service.'
          : 'Account created. Copy the invitation link and share it securely.');
        if (!result.invitation?.activationUrl) setFormOpen(false);
      }
      await loadUsers(editingUser ? userPagination.page : 1);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save the account.');
    } finally {
      setBusy(false);
    }
  }

  async function resend(item: IdentityUser) {
    const channel = item.email ? 'EMAIL' : item.phone ? 'SMS' : '';
    if (!channel) {
      setError('Add an email address or phone number before resending an invitation.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await identityRequest<InviteResult>(`/api/v1/users/${item.userId}/invitation`, token, { deliveryChannel: channel });
      setInvite(result);
      setNotice(result.invitation?.deliveryStatus === 'accepted'
        ? `Invitation resent by ${channel.toLowerCase()}.`
        : 'A new invitation link was created. Copy it and share it securely.');
      await loadUsers(userPagination.page);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to resend the invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(item: IdentityUser) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await identityRequest(`/api/v1/users/${item.userId}`, token, { isActive: !item.isActive }, undefined, 'PUT');
      setNotice(item.isActive ? 'Account deactivated.' : 'Account activated.');
      await loadUsers(userPagination.page);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update account status.');
    } finally {
      setBusy(false);
    }
  }

  async function exportAudit() {
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/audit-logs/export?format=csv`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`Audit export failed (${response.status}).`);
      const file = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = file;
      link.download = `cliniccare-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(file), 1000);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to export audit history.');
    }
  }

  async function copyInvitationLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Invitation link copied. Share it through a secure channel.');
    } catch {
      setError('Clipboard access was denied. Select and copy the invitation link manually.');
    }
  }

  if (!activeProfileIds.has('ADMIN')) {
    return (
      <section className="identity-denied">
        <p className="eyebrow">ADMIN ACCESS</p>
        <h1>Administrator profile required</h1>
        <p>Your account does not have the Admin profile. Choose one of your available staff workspaces instead.</p>
        <button className="button button-secondary" onClick={onLogout} type="button">Sign out</button>
      </section>
    );
  }

  return (
    <section className="admin-workspace">
      <header className="admin-welcome">
        <div>
          <p className="eyebrow">CLINICCARE ADMINISTRATION</p>
          <h1>Good day, {user.fullName.split(' ')[0]}.</h1>
          <p>Manage staff access, review account activation and inspect the immutable audit trail.</p>
        </div>
        <div className="admin-welcome-actions">
          {(user.permissions.includes('BILLING_VIEW_TARIFFS') || user.permissions.includes('BILLING_CREATE_TARIFF')) && (
            <Link to="/billing" className="button button-secondary">Billing tariffs</Link>
          )}
          <span className="admin-user-chip">{user.fullName} · Admin</span>
          <button type="button" className="button button-secondary" onClick={onLogout}>Sign out</button>
        </div>
      </header>

      <div className="admin-summary">
        <article><span>Registered users</span><strong>{userPagination.total}</strong><small>Across all assigned profiles</small></article>
        <article><span>Active accounts</span><strong>{users.filter((item) => item.isActive).length}</strong><small>On this page</small></article>
        <article><span>Awaiting activation</span><strong>{users.filter((item) => item.activationStatus === 'PENDING').length}</strong><small>On this page</small></article>
        <article><span>Available profiles</span><strong>{profiles.length}</strong><small>Admin-controlled access bundles</small></article>
      </div>

      {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
      {notice && <p className="identity-alert identity-alert-success" role="status">{notice}</p>}

      <nav className="admin-tabs" aria-label="Administration sections">
        <button type="button" className={activeTab === 'users' ? 'active' : ''} onClick={() => setActiveTab('users')}>People & access</button>
        <button type="button" className={activeTab === 'audit' ? 'active' : ''} onClick={() => {
          setActiveTab('audit');
          loadAudit().catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : 'Unable to load audit history.'));
        }}>Audit history</button>
        {activeTab === 'users' && <button className="button button-primary admin-add-button" type="button" onClick={startCreate}>Create account</button>}
      </nav>

      {loading ? <p className="admin-loading" role="status">Loading administration data…</p> : activeTab === 'users' ? (
        <section className="admin-panel" aria-label="Registered users">
          <div className="admin-panel-heading">
            <div><h2>Registered users</h2><p>Profile permissions are restricted to the selected role bundles.</p></div>
            <label className="admin-search"><span className="sr-only">Search users</span><input placeholder="Search name or username" value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
          </div>
          <div className="admin-table-scroll">
            <table className="admin-users-table">
              <thead><tr><th>Staff member</th><th>Profiles</th><th>Activation</th><th>Account</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredUsers.map((item) => (
                  <tr key={item.userId}>
                    <td><strong>{item.fullName}</strong><small>{item.username} · {item.email || item.phone || 'No contact address'}</small></td>
                    <td><div className="admin-profile-pills">{item.profiles.map((profile) => <span key={profile}>{profile}</span>)}</div></td>
                    <td><span className={`status-pill status-${item.activationStatus.toLowerCase()}`}>{item.activationStatus}</span></td>
                    <td><span className={`status-pill ${item.isActive ? 'status-active' : 'status-inactive'}`}>{item.isActive ? 'Active' : 'Inactive'}</span></td>
                    <td><div className="admin-row-actions">
                      <button type="button" className="text-button" onClick={() => startEdit(item)}>Edit access</button>
                      {!item.isActive && <button type="button" className="text-button" disabled={busy} onClick={() => resend(item)}>Resend invite</button>}
                      {item.userId !== user.userId && <button type="button" className="text-button" disabled={busy} onClick={() => toggleActive(item)}>{item.isActive ? 'Deactivate' : 'Activate'}</button>}
                    </div></td>
                  </tr>
                ))}
                {!filteredUsers.length && <tr><td colSpan={5} className="admin-empty">No users match this search.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="admin-pagination" aria-label="User pages">
            <span>{userPagination.total} accounts · page {userPagination.page} of {userPagination.totalPages}</span>
            <button type="button" className="button button-secondary" disabled={userPagination.page <= 1} onClick={() => loadUsers(userPagination.page - 1)}>Previous</button>
            <button type="button" className="button button-secondary" disabled={userPagination.page >= userPagination.totalPages} onClick={() => loadUsers(userPagination.page + 1)}>Next</button>
          </div>
        </section>
      ) : (
        <section className="admin-panel" aria-label="Audit history">
          <div className="admin-panel-heading"><div><h2>Audit history</h2><p>{auditPagination.total} events · append-only activity records.</p></div><button type="button" className="button button-secondary" onClick={() => void exportAudit()}>Export CSV</button></div>
          <div className="admin-table-scroll">
            <table className="admin-users-table admin-audit-table">
              <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Resource</th><th>Outcome</th></tr></thead>
              <tbody>
                {auditRows.map((row, index) => (
                  <tr key={String(row.auditId ?? row.id ?? index)}>
                    <td>{String(row.createdAt ?? row.timestamp ?? '—')}</td><td>{String(row.actorUsername ?? row.actorId ?? row.userId ?? 'System')}</td>
                    <td><strong>{String(row.action ?? '—')}</strong></td><td>{String(row.resourceType ?? '—')} {String(row.resourceId ?? '')}</td>
                    <td>{String(row.outcome ?? 'SUCCESS')}</td>
                  </tr>
                ))}
                {!auditRows.length && <tr><td colSpan={5} className="admin-empty">No audit events were returned.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="admin-pagination" aria-label="Audit pages">
            <span>Page {auditPagination.page} of {auditPagination.totalPages}</span>
            <button type="button" className="button button-secondary" disabled={auditPagination.page <= 1} onClick={() => loadAudit(auditPagination.page - 1)}>Previous</button>
            <button type="button" className="button button-secondary" disabled={auditPagination.page >= auditPagination.totalPages} onClick={() => loadAudit(auditPagination.page + 1)}>Next</button>
          </div>
        </section>
      )}

      {formOpen && (
        <div className="identity-modal-backdrop">
          <section className="identity-modal" role="dialog" aria-modal="true" aria-labelledby="account-form-title">
            <div className="identity-modal-heading">
              <div><p className="eyebrow">{editingUser ? 'ACCESS CONTROL' : 'STAFF ONBOARDING'}</p><h2 id="account-form-title">{editingUser ? 'Edit staff access' : 'Create staff account'}</h2></div>
              <button type="button" className="icon-button" aria-label="Close" onClick={() => setFormOpen(false)}>×</button>
            </div>
            {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
            <form onSubmit={submitUser}>
              <div className="identity-form-grid">
                {!editingUser && <label><span>Username</span><input autoComplete="off" required value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} /></label>}
                <label><span>Full name</span><input required value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} /></label>
                <label><span>Email address</span><input type="email" required={!editingUser && form.deliveryChannel === 'EMAIL'} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
                <label><span>Phone number</span><input type="tel" required={!editingUser} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
                {!editingUser && <label><span>Invitation delivery</span><select value={form.deliveryChannel} onChange={(event) => setForm({ ...form, deliveryChannel: event.target.value })}><option value="EMAIL">Email</option><option value="SMS">SMS</option><option value="WHATSAPP" disabled>WhatsApp (setup pending)</option></select></label>}
              </div>
              {!editingUser && form.deliveryChannel === 'EMAIL' && !form.email && <p className="form-hint">Add an email address to send or prepare an email invitation.</p>}
              {!editingUser && form.deliveryChannel === 'SMS' && !form.phone && <p className="form-hint">Add a phone number to send or prepare an SMS invitation.</p>}
              <fieldset className="profile-picker">
                <legend>Assign profiles</legend>
                <p>Each profile grants its existing actions. Selecting multiple profiles combines those grants.</p>
                <div className="profile-picker-grid">
                  {profiles.map((profile) => (
                    <label className="profile-option" key={profile.id}>
                      <input type="checkbox" checked={selectedProfiles.includes(profile.id)} onChange={() => toggleProfile(profile.id)} />
                      <span><strong>{profile.name}</strong><small>{profile.roles.join(', ')} · {profile.permissions.length} actions</small></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {!!permissions.length && (
                <fieldset className="profile-picker permission-picker">
                  <legend>Optional action restrictions</legend>
                  <p>Uncheck selected actions to deny them. This cannot add actions outside the assigned profiles.</p>
                  <div className="permission-list">
                    {permissions.map((permission) => (
                      <label key={permission.code}>
                        <input type="checkbox" checked={!deniedPermissions.includes(permission.code)} onChange={() => toggleDenied(permission.code)} />
                        <span>{permission.code}</span><small>{permission.portal}</small>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {invite?.invitation?.activationUrl && (
                <div className="invitation-link-panel">
                  <strong>One-use activation link</strong>
                  <p>Expires {new Date(invite.invitation.expiresAt).toLocaleString()}. Refreshing the page will not extend its expiry.</p>
                  <input aria-label="Activation link" readOnly value={invite.invitation.activationUrl} onFocus={(event) => event.currentTarget.select()} />
                  <button type="button" className="text-button" onClick={() => void copyInvitationLink(invite.invitation!.activationUrl!)}>Copy link</button>
                </div>
              )}
              <div className="identity-modal-actions">
                <button className="button button-secondary" type="button" onClick={() => setFormOpen(false)}>Cancel</button>
                {invite?.invitation?.activationUrl ? (
                  <button className="button button-primary" type="button" onClick={() => setFormOpen(false)}>Done</button>
                ) : (
                  <button className="button button-primary" disabled={busy || (!editingUser && !selectedProfiles.length)} type="submit">{busy ? 'Saving…' : editingUser ? 'Save access' : 'Create account & invite'}</button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

export function clearIdentitySession() {
  clearTokens();
}
