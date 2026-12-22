import { useEffect, useRef, useState } from 'react';
import { Camera, ChevronRight, Eye, EyeOff, Loader2, Lock, Settings2, ShieldCheck } from 'lucide-react';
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
        background:
          'radial-gradient(circle at 50% 0%, rgba(147, 51, 234, 0.34) 0%, transparent 48%), linear-gradient(180deg, #21083d 0%, #100422 52%, #070212 100%)',
        padding: 'calc(24px + env(safe-area-inset-top, 0px)) 16px calc(36px + env(safe-area-inset-bottom, 0px))',
        color: '#fff',
        position: 'relative',
      }}
    >
      <LiveStageCanvas variant="cosmic" density={22} />

      <div style={{ textAlign: 'center', marginBottom: 20, position: 'relative', zIndex: 1 }}>
        <div
          style={{
            position: 'relative',
            width: 88,
            height: 88,
            margin: '0 auto 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            className="aura-breathe-glow"
            style={{
              position: 'absolute',
              inset: -12,
              borderRadius: 28,
              background: 'radial-gradient(circle, rgba(245,194,66,0.34) 0%, rgba(168,85,247,0.18) 58%, transparent 80%)',
              pointerEvents: 'none',
            }}
          />
          <img
            src="/assets/art/app_icon.jpg"
            alt="AuraParty"
            style={{
              position: 'relative',
              zIndex: 2,
              width: 82,
              height: 82,
              borderRadius: 22,
              border: '2px solid rgba(245, 194, 66, 0.85)',
              boxShadow: '0 12px 30px rgba(0,0,0,0.65), 0 0 22px rgba(245, 194, 66, 0.35)',
              objectFit: 'cover',
            }}
          />
        </div>
        <div
          style={{
            fontSize: 27,
            fontWeight: 800,
            letterSpacing: '-0.02em',
            color: 'var(--gold-light)',
          }}
        >
          AuraParty
        </div>
        <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4, fontWeight: 500 }}>
          Live Voice Stages • Social Arena • Royal Gifts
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
          border: '1px solid rgba(245, 194, 66, 0.32)',
          boxShadow: '0 20px 44px rgba(0, 0, 0, 0.55)',
        }}
      >
        <div
          style={{
            display: 'flex',
            background: 'rgba(6, 3, 16, 0.68)',
            borderRadius: 14,
            padding: 4,
            marginBottom: 14,
            border: '1px solid rgba(255, 255, 255, 0.08)',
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
                  background: active ? 'linear-gradient(135deg, #f8e18e 0%, #e5b842 100%)' : 'transparent',
                  color: active ? '#231604' : '#cbd5e1',
                  fontWeight: active ? 800 : 600,
                  fontSize: 12.5,
                  cursor: 'pointer',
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
              background: 'rgba(245, 194, 66, 0.1)',
              borderRadius: 12,
              padding: '9px 11px',
              border: '1px solid rgba(245, 194, 66, 0.36)',
              marginBottom: 10,
              fontSize: 11.5,
              fontWeight: 600,
              color: 'var(--gold-light)',
              lineHeight: 1.4,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <ShieldCheck size={16} color="#fde047" style={{ flexShrink: 0 }} />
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
                  background: 'rgba(255,255,255,0.08)',
                  border: '1.5px solid var(--gold-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  flexShrink: 0,
                  color: '#fde047',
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
                  background: 'rgba(245, 194, 66, 0.14)',
                  border: '1px solid rgba(245, 194, 66, 0.45)',
                  borderRadius: 12,
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  color: 'var(--gold-light)',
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
                    border: gender === g ? '1px solid #f5c242' : '1px solid rgba(255,255,255,0.12)',
                    background: gender === g ? 'rgba(245,194,66,0.22)' : 'rgba(255,255,255,0.06)',
                    color: gender === g ? '#fef08a' : '#cbd5e1',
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
              color: '#94a3b8',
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
              background: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(248, 113, 113, 0.4)',
              color: '#fca5a5',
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
          className="gold-btn ap-tap"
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
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold-light)', marginBottom: 8, textAlign: 'center' }}>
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
                    background: 'rgba(245,194,66,0.1)',
                    border: '1px solid rgba(245,194,66,0.34)',
                    borderRadius: 14,
                    padding: '8px 10px',
                    color: '#fff',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <AvatarDisplay avatarUrl={acc.avatarUrl} size={34} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>{acc.name}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      UID: {acc.uid} • {acc.email}
                    </div>
                  </div>
                  <ChevronRight size={16} color="#fde047" />
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            color: '#94a3b8',
            fontSize: 11,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Lock size={12} color="#34d399" />
            <span>Encrypted Session Vault</span>
          </span>
          <button
            type="button"
            onClick={() => setShowServerConfig((v) => !v)}
            style={{
              background: 'none',
              border: 'none',
              color: '#cbd5e1',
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
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(245,194,66,0.3)',
                  borderRadius: 10,
                  padding: '5px 8px',
                  color: '#fff',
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
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(245,194,66,0.3)',
                  borderRadius: 10,
                  padding: '5px 8px',
                  color: '#fff',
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

        <div style={{ marginTop: 12, textAlign: 'center', fontSize: 10.5, color: '#94a3b8', lineHeight: 1.5 }}>
          By continuing, you confirm you are 18+ and agree to our{' '}
          <a
            href={`${getServerBaseUrl() || ''}/privacy`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#6ee7b7', fontWeight: 600, textDecoration: 'underline' }}
          >
            Privacy Policy
          </a>{' '}
          &amp;{' '}
          <a
            href={`${getServerBaseUrl() || ''}/terms`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#6ee7b7', fontWeight: 600, textDecoration: 'underline' }}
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
  color: 'var(--gold-light)',
  fontSize: 11.5,
  fontWeight: 700,
  margin: '10px 0 5px',
};
