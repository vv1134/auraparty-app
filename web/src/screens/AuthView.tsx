import { useEffect, useRef, useState } from 'react';
import { Camera, ChevronRight, Eye, EyeOff, Loader2, Lock, Moon, Settings2, ShieldCheck, Sun } from 'lucide-react';
import {
  apiRequest,
  DEFAULT_CLOUD_SERVER,
  findSavedAccountVaultEntryByEmail,
  getServerBaseUrl,
  isExternalStaticHost,
  isNativeAndroidApk,
  listSavedAccountVaultEntries,
  saveAccountVaultEntry,
  SavedAccountEntry,
  setRecoveryBlob,
  setServerBaseUrl,
  setStoredToken,
} from '../api';
import { UserProfile } from '../types';
import { resizeImageToDataUrl } from '../utils/imageResize';
import { getAppTheme, isDarkAppTheme, setAppTheme } from '../utils/appTheme';
import { LiveStageCanvas } from '../components/LiveStageCanvas';
import { AvatarDisplay } from '../components/AvatarDisplay';

interface AuthViewProps {
  onAuthenticated: (user: UserProfile) => void;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'admin' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [inviteCode, setInviteCode] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrl, setServerUrlInput] = useState(() => {
    const configured = getServerBaseUrl();
    if (configured) return configured;
    if (typeof window !== 'undefined' && !isNativeAndroidApk() && !isExternalStaticHost()) {
      return window.location.origin;
    }
    return DEFAULT_CLOUD_SERVER;
  });
  const [googleClientId, setGoogleClientId] = useState('');
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const savedAccounts = listSavedAccountVaultEntries();
  const [themeId, setThemeId] = useState(() => getAppTheme());

  const toggleAuthTheme = () => {
    const next = isDarkAppTheme(themeId) ? 'pearl' : 'nocturne';
    setAppTheme(next);
    setThemeId(next);
  };

  useEffect(() => {
    const base = getServerBaseUrl() || '';
    fetch(`${base}/api/version`)
      .then((r) => (r.ok ? r.json() : null))
      .then((meta) => {
        if (meta?.googleClientId) setGoogleClientId(String(meta.googleClientId));
      })
      .catch(() => {});
  }, [serverUrl]);

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;
    const gsi = (window as any)?.google?.accounts?.id;
    if (!gsi) return;
    try {
      gsi.initialize({
        client_id: googleClientId,
        callback: async (response: { credential?: string }) => {
          if (!response?.credential) return;
          setError('');
          setBusy(true);
          try {
            const res = await apiRequest<{ token: string; user: UserProfile; recoveryBlob?: string }>('/api/auth/google', {
              method: 'POST',
              body: { credential: response.credential },
            });
            setStoredToken(res.token);
            if (res.recoveryBlob) {
              setRecoveryBlob(res.recoveryBlob);
              saveAccountVaultEntry(res.user, res.recoveryBlob);
            }
            onAuthenticated(res.user);
          } catch (err: any) {
            setError(err.message || 'Google Sign-In failed');
          } finally {
            setBusy(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      gsi.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 280,
      });
    } catch {
      // Ignore outside browser context
    }
  }, [googleClientId, mode, onAuthenticated]);

  const restoreSavedAccount = async (entry: SavedAccountEntry) => {
    setError('');
    setBusy(true);
    try {
      if (showServerConfig && serverUrl.trim()) {
        setServerBaseUrl(serverUrl.trim());
      }
      const res = await apiRequest<{ token: string; user: UserProfile; recoveryBlob?: string }>('/api/auth/restore-account', {
        method: 'POST',
        body: { recoveryBlob: entry.recoveryBlob },
        timeoutMs: 30000,
      });
      setStoredToken(res.token);
      if (res.recoveryBlob) {
        setRecoveryBlob(res.recoveryBlob);
        saveAccountVaultEntry(res.user, res.recoveryBlob);
      }
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err.message || 'Could not restore account');
    } finally {
      setBusy(false);
    }
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeImageToDataUrl(file);
      setAvatarDataUrl(resized);
    } catch (err: any) {
      setError(err.message || 'Could not process image');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (showServerConfig && serverUrl.trim()) {
        setServerBaseUrl(serverUrl.trim());
      }
      if (mode === 'login' || mode === 'admin') {
        const savedMatch = findSavedAccountVaultEntryByEmail(email.trim());
        const res = await apiRequest<{ token: string; user: UserProfile; recoveryBlob?: string }>('/api/auth/login', {
          method: 'POST',
          body: {
            email: email.trim(),
            password,
            asAdmin: mode === 'admin',
            ...(savedMatch?.recoveryBlob ? { recoveryBlob: savedMatch.recoveryBlob } : {}),
          },
        });
        setStoredToken(res.token);
        if (res.recoveryBlob) {
          setRecoveryBlob(res.recoveryBlob);
          saveAccountVaultEntry(res.user, res.recoveryBlob);
        }
        onAuthenticated(res.user);
      } else {
        const res = await apiRequest<{ token: string; user: UserProfile; recoveryBlob?: string }>('/api/auth/register', {
          method: 'POST',
          body: {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            password,
            gender,
            age: 22,
            inviteCode: inviteCode.trim(),
            avatarDataUrl,
          },
        });
        setStoredToken(res.token);
        if (res.recoveryBlob) {
          setRecoveryBlob(res.recoveryBlob);
          saveAccountVaultEntry(res.user, res.recoveryBlob);
        }
        onAuthenticated(res.user);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="scroll-area"
      style={{
        background: 'var(--app-bg, var(--bg-light))',
        padding: 'calc(20px + env(safe-area-inset-top, 0px)) 16px calc(36px + env(safe-area-inset-bottom, 0px))',
        color: 'var(--text-ink)',
        position: 'relative',
      }}
    >
      <LiveStageCanvas variant="cosmic" density={18} />

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4, position: 'relative', zIndex: 2 }}>
        <button
          type="button"
          onClick={toggleAuthTheme}
          className="ap-tap"
          aria-label={isDarkAppTheme(themeId) ? 'Switch to Daylight Pearl' : 'Switch to Nocturne Dark'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 12px',
            borderRadius: 999,
            background: 'var(--surface-card)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-ink)',
            fontSize: 11.5,
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          {isDarkAppTheme(themeId) ? <Sun size={14} color="#f59e0b" /> : <Moon size={14} color="#2563eb" />}
          <span>{isDarkAppTheme(themeId) ? 'Light' : 'Dark'}</span>
        </button>
      </div>

      <div style={{ textAlign: 'center', marginBottom: 18, position: 'relative', zIndex: 1 }}>
        <div
          style={{
            position: 'relative',
            width: 84,
            height: 84,
            margin: '0 auto 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            className="aura-breathe-glow"
            style={{
              position: 'absolute',
              inset: -10,
              borderRadius: 26,
              background:
                'radial-gradient(circle, rgba(37, 99, 235, 0.22) 0%, rgba(217, 155, 24, 0.14) 55%, transparent 80%)',
              pointerEvents: 'none',
            }}
          />
          <img
            src="/assets/art/app_icon.jpg"
            alt="AuraParty"
            style={{
              position: 'relative',
              zIndex: 2,
              width: 78,
              height: 78,
              borderRadius: 22,
              border: '2px solid var(--gold-border)',
              boxShadow: '0 14px 30px rgba(15, 23, 42, 0.18)',
              objectFit: 'cover',
            }}
          />
        </div>
        <div
          style={{
            fontSize: 27,
            fontWeight: 800,
            letterSpacing: '-0.025em',
            color: 'var(--text-ink)',
          }}
        >
          AuraParty
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 3, fontWeight: 500 }}>
          Live Voice Stages • Social Arena • Royal Gifts
        </div>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            marginTop: 8,
            padding: '4px 10px',
            borderRadius: 999,
            background: 'var(--accent-royal-soft)',
            border: '1px solid var(--accent-royal-border)',
            color: 'var(--accent-royal)',
            fontSize: 11,
            fontWeight: 700,
          }}
        >
          v1.0.1 • Stable Edition
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="card-white"
        style={{
          position: 'relative',
          zIndex: 1,
          padding: 18,
          borderRadius: 22,
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div
          style={{
            display: 'flex',
            background: 'var(--surface-muted)',
            borderRadius: 14,
            padding: 4,
            marginBottom: 14,
            border: '1px solid var(--border-subtle)',
          }}
        >
          {[
            { key: 'login', label: 'Sign In' },
            { key: 'register', label: 'Create Account' },
            { key: 'admin', label: 'Admin' },
          ].map((t) => {
            const active = mode === t.key;
            return (
              <button
                type="button"
                key={t.key}
                onClick={() => {
                  setMode(t.key as any);
                  setError('');
                }}
                className="ap-tap"
                style={{
                  flex: 1,
                  padding: '9px 6px',
                  borderRadius: 11,
                  border: 'none',
                  background: active
                    ? 'linear-gradient(135deg, var(--accent-royal) 0%, var(--accent-royal-deep) 100%)'
                    : 'transparent',
                  color: active ? '#ffffff' : 'var(--text-muted)',
                  fontWeight: active ? 700 : 600,
                  fontSize: 12.5,
                  cursor: 'pointer',
                  boxShadow: active ? '0 4px 12px rgba(37, 99, 235, 0.25)' : 'none',
                  transition: 'all 0.18s ease',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {mode === 'admin' ? (
          <div
            style={{
              background: 'var(--accent-gold-bg)',
              borderRadius: 12,
              padding: '9px 11px',
              border: '1px solid var(--gold-border)',
              marginBottom: 10,
              fontSize: 11.5,
              fontWeight: 600,
              color: 'var(--accent-gold)',
              lineHeight: 1.4,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <ShieldCheck size={16} style={{ flexShrink: 0 }} />
            <span>Authorized Admin Portal sign-in</span>
          </div>
        ) : null}

        {mode === 'register' ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: '50%',
                  background: 'var(--surface-muted)',
                  border: '1.5px solid var(--accent-royal-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  flexShrink: 0,
                  color: 'var(--accent-royal)',
                }}
              >
                {avatarDataUrl ? (
                  <img
                    src={avatarDataUrl}
                    alt="Preview"
                    style={{ width: 54, height: 54, objectFit: 'cover' }}
                  />
                ) : (
                  <Camera size={22} />
                )}
              </div>
              <label
                className="ap-tap"
                style={{
                  background: 'var(--accent-royal-soft)',
                  border: '1px solid var(--accent-royal-border)',
                  borderRadius: 12,
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  color: 'var(--accent-royal)',
                  cursor: 'pointer',
                }}
              >
                {avatarDataUrl ? 'Change Profile Photo' : 'Add Profile Photo (Optional)'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePickPhoto}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            <label style={labelStyle}>Display Name</label>
            <input
              className="input-dark"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your display name"
              required
            />

            <label style={labelStyle}>Phone Number</label>
            <input
              className="input-dark"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
              required
            />

            <label style={labelStyle}>Gender</label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
              {(['male', 'female', 'other'] as const).map((g) => (
                <button
                  type="button"
                  key={g}
                  onClick={() => setGender(g)}
                  className="ap-tap"
                  style={{
                    flex: 1,
                    padding: '8px 4px',
                    borderRadius: 11,
                    border: gender === g ? '1.5px solid var(--accent-royal)' : '1px solid var(--border-subtle)',
                    background: gender === g ? 'var(--accent-royal-soft)' : 'var(--surface-muted)',
                    color: gender === g ? 'var(--accent-royal)' : 'var(--text-secondary)',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {g === 'male' ? 'Male' : g === 'female' ? 'Female' : 'Other'}
                </button>
              ))}
            </div>
          </>
        ) : null}

        <label style={labelStyle}>Email Address</label>
        <input
          className="input-dark"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={mode === 'admin' ? 'admin@auraparty.app' : 'you@example.com'}
          required
        />

        <label style={labelStyle}>Password</label>
        <div style={{ position: 'relative' }}>
          <input
            className="input-dark"
            type={showPassword ? 'text' : 'password'}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            style={{ paddingRight: 40 }}
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            style={{
              position: 'absolute',
              right: 8,
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: 4,
              display: 'inline-flex',
            }}
          >
            {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>

        {mode === 'register' ? (
          <>
            <label style={labelStyle}>Invite Code (Optional)</label>
            <input
              className="input-dark"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="e.g. AARAV01"
            />
          </>
        ) : null}

        {error ? (
          <div
            role="alert"
            style={{
              marginTop: 12,
              padding: '8px 10px',
              borderRadius: 10,
              background: 'var(--danger-soft)',
              border: '1px solid var(--danger)',
              color: 'var(--danger)',
              fontSize: 12,
              fontWeight: 600,
              textAlign: 'center',
            }}
          >
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className="royal-btn ap-tap"
          style={{
            width: '100%',
            marginTop: 16,
            padding: '13px 16px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          {busy ? (
            <>
              <Loader2 size={16} className="spin-slow" />
              <span>{mode === 'register' ? 'Creating Account...' : 'Signing In...'}</span>
            </>
          ) : mode === 'admin' ? (
            'Sign In as Admin'
          ) : mode === 'login' ? (
            'Sign In to AuraParty'
          ) : (
            'Create Account & Enter'
          )}
        </button>

        {mode !== 'admin' && googleClientId ? (
          <div style={{ marginTop: 12, textAlign: 'center' }}>
            <div ref={googleBtnRef} style={{ display: 'flex', justifyContent: 'center' }} />
          </div>
        ) : null}

        {savedAccounts.length > 0 && mode === 'login' ? (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--divider)' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8, textAlign: 'center' }}>
              Quick Sign In on This Device
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {savedAccounts.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={busy}
                  onClick={() => restoreSavedAccount(acc)}
                  className="ap-tap"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    background: 'var(--surface-muted)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 14,
                    padding: '8px 10px',
                    color: 'var(--text-ink)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <AvatarDisplay avatarUrl={acc.avatarUrl} size={34} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>{acc.name}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      UID: {acc.uid} • {acc.email}
                    </div>
                  </div>
                  <ChevronRight size={16} color="var(--accent-royal)" />
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid var(--divider)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            color: 'var(--text-muted)',
            fontSize: 11,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Lock size={12} color="#10b981" />
            <span>Encrypted Session Vault</span>
          </span>
          <button
            type="button"
            onClick={() => setShowServerConfig((v) => !v)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-secondary)',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: 0,
            }}
          >
            <Settings2 size={12} />
            <span>Server</span>
          </button>
        </div>

        {showServerConfig ? (
          <div className="ap-page-enter" style={{ marginTop: 10, textAlign: 'left' }}>
            <input
              className="input-dark"
              value={serverUrl}
              onChange={(e) => {
                setServerUrlInput(e.target.value);
                setServerBaseUrl(e.target.value);
              }}
              placeholder={DEFAULT_CLOUD_SERVER}
              style={{ fontSize: 12, padding: '8px 10px' }}
            />
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <button
                type="button"
                onClick={() => {
                  setServerUrlInput(DEFAULT_CLOUD_SERVER);
                  setServerBaseUrl(DEFAULT_CLOUD_SERVER);
                }}
                style={{
                  flex: 1,
                  background: 'var(--surface-muted)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 10,
                  padding: '5px 8px',
                  color: 'var(--text-ink)',
                  fontSize: 10.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cloud Default
              </button>
              <button
                type="button"
                onClick={() => {
                  const localUrl = 'http://localhost:4000';
                  setServerUrlInput(localUrl);
                  setServerBaseUrl(localUrl);
                }}
                style={{
                  flex: 1,
                  background: 'var(--surface-muted)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 10,
                  padding: '5px 8px',
                  color: 'var(--text-ink)',
                  fontSize: 10.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Localhost:4000
              </button>
            </div>
          </div>
        ) : null}

        <div style={{ marginTop: 12, textAlign: 'center', fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          By continuing, you confirm you are 18+ and agree to our{' '}
          <a
            href={`${getServerBaseUrl() || ''}/privacy`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--accent-royal)', fontWeight: 600, textDecoration: 'underline' }}
          >
            Privacy Policy
          </a>{' '}
          &amp;{' '}
          <a
            href={`${getServerBaseUrl() || ''}/terms`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--accent-royal)', fontWeight: 600, textDecoration: 'underline' }}
          >
            Terms of Service
          </a>
          .
        </div>
      </form>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  color: 'var(--text-secondary)',
  fontSize: 12,
  fontWeight: 700,
  margin: '10px 0 5px',
};
