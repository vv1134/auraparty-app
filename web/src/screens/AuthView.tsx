import { useEffect, useRef, useState } from 'react';
import {
  apiRequest,
  DEFAULT_CLOUD_SERVER,
  findSavedAccountVaultEntryByEmail,
  getServerBaseUrl,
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
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [inviteCode, setInviteCode] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showServerConfig, setShowServerConfig] = useState(isNativeAndroidApk());
  const [serverUrl, setServerUrlInput] = useState(getServerBaseUrl() || DEFAULT_CLOUD_SERVER);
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
        background: 'linear-gradient(160deg, #070a14 0%, #111634 55%, #071e1a 100%)',
        padding: '28px 18px 40px',
        color: '#fff',
        position: 'relative',
      }}
    >
      <LiveStageCanvas variant="gold" density={26} />
      <div style={{ textAlign: 'center', marginBottom: 20, position: 'relative', zIndex: 1 }}>
        <div style={{ position: 'relative', width: 96, height: 96, margin: '0 auto 10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div
            style={{
              position: 'absolute',
              inset: -10,
              borderRadius: 28,
              background: 'radial-gradient(circle, rgba(245,194,66,0.34) 0%, rgba(16,185,129,0.12) 60%, rgba(0,0,0,0) 80%)',
              pointerEvents: 'none',
            }}
          />
          <img
            src="/assets/art/app_icon.jpg"
            alt="AuraParty"
            style={{
              position: 'relative',
              zIndex: 2,
              width: 90,
              height: 90,
              borderRadius: 24,
              border: '2px solid #f5c242',
              boxShadow: '0 10px 28px rgba(0,0,0,0.6), 0 0 22px rgba(245, 194, 66, 0.45)',
              objectFit: 'cover',
            }}
          />
        </div>
        <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--gold-light)' }}>AuraParty</div>
        <div style={{ fontSize: 12, color: 'var(--text-emerald)', marginTop: 4 }}>
          Light Up Your Aura • Voice Parties • 9+ Games • Royal VFX
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        style={{
          background: 'rgba(11, 58, 40, 0.92)',
          borderRadius: 22,
          padding: 18,
          border: '1.5px solid var(--gold-primary)',
        }}
      >
        <div
          style={{
            display: 'flex',
            background: 'rgba(0,0,0,0.3)',
            borderRadius: 16,
            padding: 4,
            marginBottom: 14,
          }}
        >
          {[
            { key: 'login', label: 'Sign In' },
            { key: 'admin', label: 'Admin' },
            { key: 'register', label: 'Sign Up' },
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
                style={{
                  flex: 1,
                  padding: '9px 6px',
                  borderRadius: 12,
                  border: 'none',
                  background: active ? 'var(--gold-primary)' : 'transparent',
                  color: active ? 'var(--text-dark)' : 'var(--text-light)',
                  fontWeight: active ? 800 : 700,
                  fontSize: 13,
                  cursor: 'pointer',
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
              background: 'rgba(245, 194, 66, 0.14)',
              borderRadius: 12,
              padding: 10,
              border: '1px solid var(--gold-primary)',
              marginBottom: 10,
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--gold-light)',
              lineHeight: 1.45,
            }}
          >
            🛡️ Admin Portal — Sign in with your `ADMIN_EMAIL` & `ADMIN_PASSWORD` configured in server `.env`.
          </div>
        ) : null}

        {mode === 'register' ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.1)',
                  border: '2px solid var(--gold-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  flexShrink: 0,
                  fontSize: 26,
                }}
              >
                {avatarDataUrl ? (
                  <img
                    src={avatarDataUrl}
                    alt="Preview"
                    style={{ width: 56, height: 56, objectFit: 'cover' }}
                  />
                ) : (
                  '📷'
                )}
              </div>
              <label
                style={{
                  background: 'rgba(245, 194, 66, 0.2)',
                  border: '1px solid var(--gold-primary)',
                  borderRadius: 14,
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 800,
                  color: 'var(--gold-light)',
                  cursor: 'pointer',
                }}
              >
                {avatarDataUrl ? 'Change Profile Photo' : 'Upload Profile Photo (Optional)'}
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
              placeholder="Enter your name"
              required
            />

            <label style={labelStyle}>Phone Number (for UPI / Cashfree)</label>
            <input
              className="input-dark"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
              required
            />

            <label style={labelStyle}>Gender</label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
              {(['male', 'female', 'other'] as const).map((g) => (
                <button
                  type="button"
                  key={g}
                  onClick={() => setGender(g)}
                  style={{
                    flex: 1,
                    padding: '8px 4px',
                    borderRadius: 12,
                    border: '1px solid rgba(245,194,66,0.3)',
                    background: gender === g ? 'var(--gold-primary)' : 'rgba(255,255,255,0.08)',
                    color: gender === g ? 'var(--text-dark)' : 'var(--text-light)',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {g === 'male' ? '♂ Male' : g === 'female' ? '♀ Female' : '✦ Other'}
                </button>
              ))}
            </div>
          </>
        ) : null}

        <label style={labelStyle}>Email Address</label>
        <input
          className="input-dark"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={mode === 'admin' ? 'admin@auraparty.app' : 'you@example.com'}
          required
        />

        <label style={labelStyle}>Password</label>
        <input
          className="input-dark"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Minimum 6 characters"
          required
        />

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
          <div style={{ color: '#ff9494', fontSize: 12, fontWeight: 700, textAlign: 'center', marginTop: 10 }}>
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className="gold-btn"
          style={{ width: '100%', marginTop: 16, padding: '13px 16px' }}
        >
          {busy
            ? 'Please wait...'
            : mode === 'admin'
            ? 'Sign In as Admin 🛡️'
            : mode === 'login'
            ? 'Sign In to AuraParty'
            : 'Register & Join'}
        </button>

        {/* Continue with Google / Gmail OAuth */}
        {mode !== 'admin' ? (
          <div style={{ marginTop: 12, textAlign: 'center' }}>
            {googleClientId ? (
              <div ref={googleBtnRef} style={{ display: 'flex', justifyContent: 'center' }} />
            ) : (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  fontSize: 10.5,
                  color: '#94a3b8',
                  lineHeight: 1.4,
                }}
              >
                Gmail Sign-In ready: set <code style={{ color: '#fde047' }}>GOOGLE_CLIENT_ID</code> in Render Environment to activate 1-tap Google button.
              </div>
            )}
          </div>
        ) : null}

        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid rgba(255,255,255,0.1)',
            color: '#a3d9bf',
            fontSize: 11,
            textAlign: 'center',
            lineHeight: 1.45,
          }}
        >
          🔒 Encrypted Account Vault • Persists Across APK & Cloud Updates
        </div>

        {savedAccounts.length > 0 && mode === 'login' ? (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--gold-light)', marginBottom: 6, textAlign: 'center' }}>
              Saved Accounts on This Device (1-Tap Sign In)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {savedAccounts.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={busy}
                  onClick={() => restoreSavedAccount(acc)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    background: 'rgba(245,194,66,0.12)',
                    border: '1px solid rgba(245,194,66,0.45)',
                    borderRadius: 14,
                    padding: '7px 10px',
                    color: '#fff',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <AvatarDisplay avatarUrl={acc.avatarUrl} size={34} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 800 }}>{acc.name}</div>
                    <div style={{ fontSize: 10, color: '#a3d9bf', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      UID: {acc.uid} • {acc.email}
                    </div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 900, color: '#fde047' }}>Restore ›</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div style={{ marginTop: 10, textAlign: 'center' }}>
          <button
            type="button"
            onClick={() => setShowServerConfig((v) => !v)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--gold-light)',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            ⚙️ {showServerConfig ? 'Hide Backend Server URL' : 'Configure Backend Server URL'}
          </button>
          {showServerConfig ? (
            <div style={{ marginTop: 8, textAlign: 'left' }}>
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
                    background: 'rgba(255,255,255,0.1)',
                    border: '1px solid rgba(245,194,66,0.35)',
                    borderRadius: 10,
                    padding: '4px 6px',
                    color: '#fff',
                    fontSize: 10,
                    cursor: 'pointer',
                  }}
                >
                  Render Cloud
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
                    background: 'rgba(255,255,255,0.1)',
                    border: '1px solid rgba(245,194,66,0.35)',
                    borderRadius: 10,
                    padding: '4px 6px',
                    color: '#fff',
                    fontSize: 10,
                    cursor: 'pointer',
                  }}
                >
                  Localhost:4000
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div style={{ marginTop: 12, textAlign: 'center', fontSize: 10.5, color: '#94a3b8', lineHeight: 1.5 }}>
          By continuing, you confirm you are 18+ and agree to our{' '}
          <a
            href={`${getServerBaseUrl() || ''}/privacy`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#6ee7b7', fontWeight: 700, textDecoration: 'underline' }}
          >
            Privacy Policy
          </a>{' '}
          &amp;{' '}
          <a
            href={`${getServerBaseUrl() || ''}/terms`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#6ee7b7', fontWeight: 700, textDecoration: 'underline' }}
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
  fontSize: 12,
  fontWeight: 700,
  margin: '10px 0 5px',
};
