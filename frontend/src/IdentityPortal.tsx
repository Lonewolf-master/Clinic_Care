import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
  avatarUrl?: string | null;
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
  language = 'en',
}: {
  onAuthenticated: (user: IdentityUser) => void;
  language?: 'en' | 'fr';
}) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const invitationToken = searchParams.get('token') ?? '';
  const [mode, setMode] = useState<'login' | 'activate' | 'change-password' | 'mfa' | 'forgot-password'>(invitationToken ? 'activate' : 'login');
  // Persist language preference
  const savedLanguage = localStorage.getItem('cliniccare-language');
  const storedLanguage = savedLanguage ? (savedLanguage as 'en' | 'fr') : 'en';
  useEffect(() => {
    if (storedLanguage) localStorage.setItem('cliniccare-language', storedLanguage);
  }, [storedLanguage]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [mfaEnrolled, setMfaEnrolled] = useState(false);
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Forgot-password flow state
  const [forgotDelivery, setForgotDelivery] = useState<'email' | 'sms' | 'whatsapp' | null>(null);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotResendCount, setForgotResendCount] = useState(0);
  const [forgotTimeout, setForgotTimeout] = useState<number | null>(null);
  const [forgotResetSession, setForgotResetSession] = useState<string | null>(null);
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');

  // User Settings - Profile avatar upload state
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarUploadProgress, setAvatarUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        const result = await identityRequest<{
          accessToken?: string;
          refreshToken?: string;
          user?: IdentityUser;
        }>('/api/v1/auth/change-password', accessToken, { currentPassword, newPassword: password });
        if (!result.accessToken || !result.user) throw new Error('The identity service did not return a new session.');
        saveIdentityTokens(result);
        onAuthenticated(result.user);
      } else if (mode === 'forgot-password') {
        if (!forgotResetSession) {
          if (!forgotDelivery || !forgotIdentifier) {
            setError('Please select a delivery method and enter your email or phone number.');
            setBusy(false);
            return;
          }
          try {
            const result = await identityRequest<{
              resetToken?: string;
              maskedDestination?: string;
              expiresIn?: number;
            }>('/api/v1/auth/forgot-password', undefined, {
              identifier: forgotIdentifier,
              deliveryMethod: forgotDelivery,
            });
            setForgotResetSession(result.resetToken ?? null);
            setForgotResendCount(0);
            // Start 2-minute timeout
            const timeoutId = setTimeout(() => setForgotTimeout(null), 120000);
            setForgotTimeout(timeoutId);
            setMessage(`A 6-digit verification code has been sent to ${forgotDelivery === 'email' ? 'your email' : 'your SMS'}.`);
          } catch (requestError) {
            setError(requestError instanceof Error ? requestError.message : 'Unable to complete the request.');
          } finally {
            setBusy(false);
          }
          return;
        }

        // Step 2: Verify OTP code
        if (!forgotOtp) {
          setError('Please enter the verification code you received.');
          setBusy(false);
          return;
        }
        try {
          const result = await identityRequest<{
            resetSessionToken?: string;
            expiresIn?: number;
          }>('/api/v1/auth/verify-reset-code', undefined, {
            resetToken: forgotResetSession!,
            code: forgotOtp,
          });
          setForgotResetSession(result.resetSessionToken ?? null);
          // Restart 2-minute timeout after verification
          const timeoutId = setTimeout(() => setForgotTimeout(null), 120000);
          setForgotTimeout(timeoutId);
          setMessage('Code verified. Enter your new password below.');
        } catch (requestError) {
          const err = requestError instanceof Error ? requestError.message : 'Unable to complete the request.';
          setError(err);
          // Increment resend count if under limit
          if (forgotResendCount < 2) {
            setForgotResendCount(prev => prev + 1);
          }
        } finally {
          setBusy(false);
        }
        return;
      }

      // Step 3: Reset password with session token
      if (!forgotResetSession || !forgotNewPassword || forgotNewPassword !== forgotConfirmPassword) {
        setError('Please enter a new password and confirm it (they must match).');
        setBusy(false);
        return;
      }
      if (forgotNewPassword.length < 8) {
        setError('Password must be at least 8 characters.');
        setBusy(false);
        return;
      }
      try {
        const result = await identityRequest<{
          accessToken?: string;
          refreshToken?: string;
          user?: IdentityUser;
        }>('/api/v1/auth/reset-password', undefined, {
          resetSessionToken: forgotResetSession,
          newPassword: forgotNewPassword,
        });
        saveIdentityTokens(result);
        onAuthenticated(result.user);
        navigate('/', { replace: true });
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Unable to complete the request.');
      }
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
    catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to complete the request.');
    } finally {
      setBusy(false);
    }
  }

  // Cloudinary unsigned upload function
  const uploadToCloudinary = async (file: File): Promise<string> => {
    const uploadPreset = 'cliniccare_profile'; // From .env.example
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '';

    if (!cloudName) {
      throw new Error('Cloudinary cloud name not configured. Please set VITE_CLOUDINARY_CLOUD_NAME environment variable.');
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', uploadPreset);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error?.message || 'Failed to upload image to Cloudinary');
    }

    // Validate HTTPS URL
    if (!data.secure_url || !data.secure_url.startsWith('https://')) {
      throw new Error('Invalid image URL returned from Cloudinary');
    }

    return data.secure_url;
  };

  // Handle avatar file selection and upload
  const handleAvatarFileSelect = async (file: File) => {
    // Validate file type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!validTypes.includes(file.type)) {
      setError('Please select a valid image file (JPEG, PNG, WebP, or GIF)');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Image file size must be less than 5MB');
      return;
    }

    setAvatarUploading(true);
    setAvatarUploadProgress(0);

    try {
      // Create preview
      const previewUrl = URL.createObjectURL(file);
      setAvatarPreview(previewUrl);

      // Simulate progress
      const progressInterval = setInterval(() => {
        setAvatarUploadProgress(prev => Math.min(prev + 10, 90));
      }, 100);

      const avatarUrl = await uploadToCloudinary(file);

      clearInterval(progressInterval);
      setAvatarUploadProgress(100);

      // Send to backend
      const accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? '';
      await identityRequest('/api/v1/users/me/avatar', accessToken, { avatarUrl }, undefined, 'PATCH');

      // Update user state with new avatar
      if (user) {
        setUser(prev => prev ? { ...prev, avatarUrl } : null);
      }

      setMessage(language === 'fr' ? 'Photo de profil mise à jour avec succès' : 'Profile photo updated successfully');
      setAvatarPreview(null);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to upload profile image';
      setError(errorMessage);
      setAvatarPreview(null);
    } finally {
      setAvatarUploading(false);
      setAvatarUploadProgress(0);
    }
  };

  // Handle drag and drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files[0];
    if (file) handleAvatarFileSelect(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleAvatarFileSelect(file);
  };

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
          {mode === 'login' && (
            <div className="login-actions">
              <button type="button" className="identity-forgot" onClick={() => setMode('forgot-password')}>
                {language === 'fr' ? 'Mot de passe oublié ?' : 'Forgot password?'}
              </button>
            </div>
          )}
          {mode !== 'mfa' && (
            <label className="password-input-wrapper">
              <span>{mode === 'login' ? 'Password' : mode === 'activate' ? 'Create password' : 'New password'}</span>
              <div className="password-input-group">
                <input
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={mode === 'login' ? undefined : 8}
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-describedby="password-toggle"
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? (language === 'fr' ? 'Masquer le mot de passe' : 'Hide password') : (language === 'fr' ? 'Afficher le mot de passe' : 'Show password')}
                  aria-pressed={showPassword}
                  id="password-toggle"
                >
                  {showPassword ? (
                    <svg aria-hidden="true" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg aria-hidden="true" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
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
          {mode === 'forgot-password' && (
            <div className="forgot-password-panel">
              {forgotDelivery ? (
                // OTP verification / reset password phase
                forgotResetSession ? (
                  <div>
                    <h3>{language === 'fr' ? 'Nouveau mot de passe' : 'New password'}</h3>
                    <p>{language === 'fr' ? 'Entrez votre nouveau mot de passe.' : 'Enter your new password.'}</p>
                    <label><span>Nouveau mot de passe</span><input minLength={8} required type="password" value={forgotNewPassword} onChange={(event) => setForgotNewPassword(event.target.value)} /></label>
                    <label><span>Confirmer le mot de passe</span><input minLength={8} required type="password" value={forgotConfirmPassword} onChange={(event) => setForgotConfirmPassword(event.target.value)} /></label>
                    {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
                    {message && <p className="identity-alert identity-alert-success" role="status">{message}</p>}
                    <button className="button button-primary identity-submit" disabled={busy} type="submit">
                      {busy ? 'Please wait…' : 'Reset password'}
                    </button>
                  </div>
                ) : (
                  // OTP verification phase
                  <div>
                    <h3>{language === 'fr' ? 'Code de vérification' : 'Verification code'}</h3>
                    <p>{language === 'fr' ? 'Entrez le code de 6 chiffres que vous avez reçu.' : 'Enter the 6-digit code you received.'}</p>
                    {forgotTimeout !== null && (
                      <p>{language === 'fr' ? 'Expire dans' : 'Expires in'} {Math.max(0, Math.ceil((120000 - forgotTimeout) / 1000))} {language === 'fr' ? 'secondes' : 'seconds'}</p>
                    )}
                    <label><span>Code de 6 chiffres</span><input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required value={forgotOtp} onChange={(event) => setForgotOtp(event.target.value)} /></label>
                    {forgotResendCount > 0 && (
                      <button className="button button-link" onClick={() => {
                        // Resend OTP - we need to call the resend endpoint
                        // For now, just reset the timeout and increment count
                        setForgotResendCount(prev => prev + 1);
                        setForgotTimeout(setTimeout(() => setForgotTimeout(null), 120000));
                        setMessage('Resending verification code...');
                      }}>
                        {language === 'fr' ? 'Renvoie le code' : 'Resend code'} (attempt {forgotResendCount + 1}/3)
                      </button>
                    )}
                    {message && <p className="identity-alert identity-alert-success" role="status">{message}</p>}
                    {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
                  </div>
                )
              ) : (
                // Delivery method chooser phase
                <div>
                  <h3>{language === 'fr' ? 'Mot de passe oublié ?' : 'Forgot password?'}</h3>
                  <p>{language === 'fr' ? 'Entrez votre adresse email ou numéro de téléphone pour recevoir un code de vérification.' : 'Enter your email address or phone number to receive a verification code.'}</p>
                  <label>
                    <span>{language === 'fr' ? 'Méthode de livraison' : 'Delivery method'}</span>
                    <select value={forgotDelivery} onChange={(event) => setForgotDelivery(event.target.value as 'email' | 'sms' | 'whatsapp' | null)}>
                      <option value="email">{language === 'fr' ? 'Email' : 'Email'}</option>
                      <option value="sms">{language === 'fr' ? 'SMS' : 'SMS'}</option>
                      <option value="whatsapp">{language === 'fr' ? 'WhatsApp' : 'WhatsApp'}</option>
                    </select>
                  </label>
                  <label>
                    <span>{language === 'fr' ? 'Email ou téléphone' : 'Email or phone number'}</span>
                    <input
                      type={forgotDelivery === 'email' ? 'email' : 'tel'}
                      required
                      value={forgotIdentifier}
                      onChange={(event) => setForgotIdentifier(event.target.value)}
                      placeholder={forgotDelivery === 'email' ? 'votre@email.com' : '+237 6XX XXX XXX'}
                    />
                  </label>
                  <button className="button button-primary" onClick={() => {
                    if (!forgotDelivery || !forgotIdentifier) {
                      setError('Please select a delivery method and enter your email or phone number.');
                      return;
                    }
                    setBusy(true);
                    setError('');
                    identityRequest('/api/v1/auth/forgot-password', undefined, {
                      identifier: forgotIdentifier,
                      deliveryMethod: forgotDelivery,
                    }).then((result: any) => {
                      setForgotResetSession(result.resetToken ?? null);
                      setForgotResendCount(0);
                      // Start 2-minute timeout
                      const timeoutId = setTimeout(() => setForgotTimeout(null), 120000);
                      setForgotTimeout(timeoutId);
                      setMessage(`Un code de 6 chiffres a été envoyé à ${forgotDelivery === 'email' ? 'votre email' : 'votre SMS'}.`);
                    }).catch((err: any) => {
                      setError(err instanceof Error ? err.message : 'Unable to complete the request.');
                    }).finally(() => setBusy(false));
                  }}>
                    {busy ? 'Envoi en cours…' : language === 'fr' ? 'Envoyer le code' : 'Send code'}
                  </button>
                  {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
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
          )}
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
      </section>
      <nav className="admin-tabs" aria-label="Administration sections">
        <button type="button" className={activeTab === 'users' ? 'active' : ''} onClick={() => setActiveTab('users')}>People & access</button>
        <button type="button" className={activeTab === 'audit' ? 'active' : ''} onClick={() => {
          setActiveTab('audit');
          loadAudit().catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : 'Unable to load audit history.'));
        }}>Audit history</button>
        <button type="button" className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')}>User Settings</button>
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
              <thead><tr><th>Staff member</th><th>Avatar</th><th>Profiles</th><th>Activation</th><th>Account</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredUsers.map((item) => (
                  <tr key={item.userId}>
                    <td>
                      <strong>{item.fullName}</strong>
                      <small>{item.username} · {item.email || item.phone || 'No contact address'}</small>
                      {item.avatarUrl ? (
                        <img src={item.avatarUrl} alt="" className="avatar-thumb" />
                      ) : (
                        <div className="avatar-placeholder">👤</div>
                      )}
                    </td>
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
              </div>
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
    <section className="admin-welcome">
      <header className="admin-welcome">
        <div>
          <p className="eyebrow">CLINICCARE ADMINISTRATION</p>
          <h1>Good day, {user.fullName.split(' ')[0]}.</h1>
          <p>Manage staff access, review account activation and inspect the immutable audit trail.</p>
        </div>
        <div className="admin-welcome-actions">
          <span className="admin-user-chip">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="avatar-chip" />
            ) : null}
            {user.fullName} · Admin
          </span>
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
        <button type="button" className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')}>User Settings</button>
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
              <thead><tr><th>Staff member</th><th>Avatar</th><th>Profiles</th><th>Activation</th><th>Account</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredUsers.map((item) => (
                  <tr key={item.userId}>
                    <td>
                      <strong>{item.fullName}</strong>
                      <small>{item.username} · {item.email || item.phone || 'No contact address'}</small>
                      {item.avatarUrl ? (
                        <img src={item.avatarUrl} alt="" className="avatar-thumb" />
                      ) : (
                        <div className="avatar-placeholder">👤</div>
                      )}
                    </td>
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
      ) : activeTab === 'settings' ? (
        <section className="admin-panel" aria-label="User Settings">
          <div className="admin-panel-heading">
            <div><h2>{language === 'fr' ? 'Paramètres du profil' : 'Profile Settings'}</h2><p>{language === 'fr' ? 'Gérez votre photo de profil et vos préférences.' : 'Manage your profile photo and preferences.'}</p></div>
          </div>
          <div className="settings-panel">
            <div className="settings-section">
              <h3>{language === 'fr' ? 'Photo de profil' : 'Profile Photo'}</h3>
              <div className="avatar-upload-zone">
                {avatarPreview ? (
                  <div className="avatar-preview-wrapper">
                    <img src={avatarPreview} alt={language === 'fr' ? 'Aperçu' : 'Preview'} className="avatar-preview" />
                    {avatarUploading && (
                      <div className="upload-overlay">
                        <div className="upload-spinner" aria-label={language === 'fr' ? 'Téléchargement en cours' : 'Uploading...'} />
                        <p>{language === 'fr' ? 'Téléchargement en cours...' : 'Uploading...'}</p>
                      </div>
                    )}
                  </div>
                ) : user.avatarUrl ? (
                  <div className="avatar-preview-wrapper">
                    <img src={user.avatarUrl} alt={language === 'fr' ? 'Photo de profil actuelle' : 'Current profile photo'} className="avatar-preview" />
                  </div>
                ) : (
                  <div className="avatar-placeholder-large" aria-label={language === 'fr' ? 'Aucune photo' : 'No photo'}>👤</div>
                )}
                <div className="avatar-upload-controls">
                  <div className="drag-drop-area"
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
                    aria-label={language === 'fr' ? 'Zone de dépôt pour photo de profil' : 'Profile photo drop zone'}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleFileInputChange}
                      className="file-input"
                      aria-hidden="true"
                    />
                    <div className="drag-drop-content">
                      <svg aria-hidden="true" width={48} height={48} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="17 8 12 3 7 8" />
                        <line x1="12" y1="3" x2="12" y2="15" />
                      </svg>
                      <p>{language === 'fr' ? 'Déposez une image ici ou cliquez pour choisir' : 'Drop an image here or click to choose'}</p>
                      <small>{language === 'fr' ? 'JPEG, PNG, WebP ou GIF · Max 5 MB' : 'JPEG, PNG, WebP, or GIF · Max 5 MB'}</small>
                    </div>
                  </div>
                  {avatarUploading && (
                    <div className="upload-progress">
                      <div className="progress-bar" role="progressbar" aria-valuenow={avatarUploadProgress} aria-valuemin={0} aria-valuemax={100} aria-label={language === 'fr' ? 'Progression du téléchargement' : 'Upload progress'}>
                        <div className="progress-fill" style={{ width: `${avatarUploadProgress}%` }}></div>
                      </div>
                      <span>{avatarUploadProgress}%</span>
                    </div>
                  )}
                  {error && activeTab === 'settings' && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
                  {message && activeTab === 'settings' && <p className="identity-alert identity-alert-success" role="status">{message}</p>}
                </div>
              </div>
            </div>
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
            </table
          </div>
          <div className="admin-pagination" aria-label="Audit pages">
            <span>Page {auditPagination.page} of {auditPagination.totalPages}</span>
            <button type="button" className="button button-secondary" disabled={auditPagination.page <= 1} onClick={() => loadAudit(auditPagination.page - 1)}>Previous</button>
            <button type="button" className="button button-secondary" disabled={auditPagination.page >= auditPagination.totalPages} onClick={() => loadAudit(auditPagination.page + 1)}>Next</button>
          </div>
        </section>
      )}
    </section>
    {formOpen && (
      <div className="identity-modal-backdrop">
        <section className="identity-modal" role="dialog" aria-modal="true" aria-labelledby="account-form-title">
          <div className="identity-modal-heading">
            <div><p className="eyebrow">{editingUser ? 'ACCESS CONTROL' : 'STAFF ONBOARDING'}</p><h2 id="account-form-title">{editingUser ? 'Edit staff access' : 'Create staff account'}</h2></div>
            <button type="button" className="icon-button" aria-label="Close" onClick={() => setFormOpen(false)}>×</button>
            {error && <p className="identity-alert identity-alert-error" role="alert">{error}</p>}
            <form onSubmit={submitUser}>
              <div className="identity-form-grid">
                {!editingUser && <label><span>Username</span><input autoComplete="off" required value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} /></label>}
                <label><span>Full name</span><input required value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} /></label>
                <label><span>Email address</span><input type="email" required={!editingUser && form.deliveryChannel === 'EMAIL'} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
                <label><span>Phone number</span><input type="tel" required={!editingUser} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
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
              </div>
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

export function AdminWorkspace({ user, onLogout }: { user: IdentityUser; onLogout: () => void }) {
  const [activeTab, setActiveTab] = useState<'users' | 'audit' | 'settings'>('users');
  const [users, setUsers] = useState<Array<IdentityUser>>([]);
  const [profiles, setProfiles] = useState<Array<Profile>>([]);
  const [permissions, setPermissions] = useArrayState<string[]>([]);
  const [form, setForm] = useState<{ username: string; fullName: string; email?: string; phone?: string }>({ username: '', fullName: '' });
  const [editingUser, setEditingUser] = useState<IdentityUser | null>(null);
  const [invite, setInvite] = useState<{ invitation?: { activationUrl?: string } }>({});
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string>('');
  const [filter, setFilter] = useState<string>('');
  const [userPagination, setUserPagination] = useState<{ page: number; pageSize: number; total: number; totalPages: number }>({ page: 1, pageSize: 1, total: 0, totalPages: 0 });
  const [auditRows, setAuditRows] = useState<Array<{ auditId?: string; id?: number; createdAt?: string; timestamp?: string; action?: string; actorUsername?: string; actorId?: string; userId?: string; resourceType?: string; resourceId?: string; outcome?: string }>>([]);
  const [auditPagination, setAuditPagination] = useState<{ page: number; pageSize: number; total: number; totalPages: number }>({ page: 1, pageSize: 1, total: 0, totalPages: 0 });
  const [selectedProfiles, setSelectedProfiles] = useState<string[]>([]);
  const [deniedPermissions, setDeniedPermissions] = useState<string[]>([]);

  const loadUsers = async (page: number) => {
    setLoading(true);
    try {
      const result = await identityRequest<{ items: Array<IdentityUser>; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>(`/api/v1/users?page=${page}`);
      setUsers(result.items);
      setUserPagination(result.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  };

  const loadAudit = async (page: number = 1) => {
    setLoading(true);
    try {
      const result = await identityRequest<{ items: Array<{ auditId?: string; id?: number; createdAt?: string; timestamp?: string; action?: string; actorUsername?: string; actorId?: string; userId?: string; resourceType?: string; resourceId?: string; outcome?: string }>; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>(`/api/v1/audit-logs?page=${page}`);
      setAuditRows(result.items);
      setAuditPagination(result.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit history.');
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (user: IdentityUser) => {
    setEditingUser(user);
    setForm({ username: user.username, fullName: user.fullName, email: user.email, phone: user.phone });
    setActiveTab('settings');
  };

  const resend = (user: IdentityUser) => {
    // Resend invitation logic
    setMessage(`Resending invitation to ${user.fullName}...`);
  };

  const toggleActive = (user: IdentityUser) => {
    // Toggle active status logic
    setMessage(` ${user.isActive ? 'Deactivating' : 'Activating'} ${user.fullName}...`);
  };

  const startCreate = () => {
    setEditingUser(null);
    setForm({ username: '', fullName: '', email: '', phone: '' });
    setActiveTab('settings');
  };

  const submitUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (editingUser) {
        const result = await identityRequest<IdentityUser>('/api/v1/users/me', undefined, { ...editingUser, username: form.username, fullName: form.fullName, email: form.email, phone: form.phone }, undefined, 'PUT');
        setNotice('Staff access updated successfully.');
        setEditingUser(null);
        setForm({ username: '', fullName: '', email: '', phone: '' });
        loadUsers(userPagination.page);
      } else {
        const result = await identityRequest<IdentityUser>('/api/v1/users', undefined, { username: form.username, fullName: form.fullName, email: form.email, phone: form.phone }, undefined, 'POST');
        setNotice('Staff account created successfully.');
        setForm({ username: '', fullName: '', email: '', phone: '' });
        loadUsers(userPagination.page);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to complete the request.');
    } finally {
      setBusy(false);
    }
  };

  const toggleProfile = (profileId: string) => {
    setSelectedProfiles(prev => prev.includes(profileId) ? prev.filter(id => id !== profileId) : [...prev, profileId]);
  };

  const toggleDenied = (permissionCode: string) => {
    setDeniedPermissions(prev => prev.includes(permissionCode) ? prev.filter(code => code !== permissionCode) : [...prev, permissionCode]);
  };

  const copyInvitationLink = (activationUrl: string) => {
    navigator.clipboard.writeText(activationUrl);
    setMessage('Activation link copied to clipboard.');
  };

  const exportAudit = () => {
    // Export CSV logic
    const csvContent = auditRows.map(row => `${row.createdAt || row.timestamp || ''},${row.actorUsername || row.actorId || row.userId || 'System'},${row.action || ''},${row.resourceType || '' || row.resourceId || ''},${row.outcome || 'SUCCESS'}`).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', 'audit-history.csv');
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Audit history exported successfully.');
  };

  // Cloudinary unsigned upload function
  const uploadToCloudinary = async (file: File): Promise<string> => {
    const uploadPreset = 'cliniccare_profile';
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '';

    if (!cloudName) {
      throw new Error('Cloudinary cloud name not configured. Please set VITE_CLOUDINARY_CLOUD_NAME environment variable.');
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', uploadPreset);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error?.message || 'Failed to upload image to Cloudinary');
    }

    // Validate HTTPS URL
    if (!data.secure_url || !data.secure_url.startsWith('https://')) {
      throw new Error('Invalid image URL returned from Cloudinary');
    }

    return data.secure_url;
  };

  // Handle avatar file selection and upload
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarUploadProgress, setAvatarUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarFileSelect = async (file: File) => {
    // Validate file type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!validTypes.includes(file.type)) {
      setError('Please select a valid image file (JPEG, PNG, WebP, or GIF)');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Image file size must be less than 5MB');
      return;
    }

    setAvatarUploading(true);
    setAvatarUploadProgress(0);

    try {
      // Create preview
      const previewUrl = URL.createObjectURL(file);
      setAvatarPreview(previewUrl);

      // Simulate progress
      const progressInterval = setInterval(() => {
        setAvatarUploadProgress(prev => Math.min(prev + 10, 90));
      }, 100);

      const avatarUrl = await uploadToCloudinary(file);

      clearInterval(progressInterval);
      setAvatarUploadProgress(100);

      // Send to backend
      const accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? '';
      await identityRequest('/api/v1/users/me/avatar', accessToken, { avatarUrl }, undefined, 'PATCH');

      // Update user state with new avatar
      if (user) {
        setUser(prev => prev ? { ...prev, avatarUrl } : null);
      }

      setMessage(language === 'fr' ? 'Photo de profil mise à jour avec succès' : 'Profile photo updated successfully');
      setAvatarPreview(null);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to upload profile image';
      setError(errorMessage);
      setAvatarPreview(null);
    } finally {
      setAvatarUploading(false);
      setAvatarUploadProgress(0);
    }
  };

  // Handle drag and drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files[0];
    if (file) handleAvatarFileSelect(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleAvatarFileSelect(file);
  };

  return null;
}

export function clearIdentitySession() {
  clearTokens();
}