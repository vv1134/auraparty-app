const TOKEN_KEY = 'auraparty_web_jwt';
const RECOVERY_KEY = 'auraparty_recovery_blob';
const SERVER_URL_KEY = 'auraparty_server_url';
const BAKED_CLOUD_SERVER =
  typeof __AURAPARTY_CLOUD_SERVER__ !== 'undefined' ? __AURAPARTY_CLOUD_SERVER__.trim().replace(/\/+$/, '') : '';
export const DEFAULT_CLOUD_SERVER = BAKED_CLOUD_SERVER || 'https://auraparty-app.onrender.com';

declare global {
  interface Window {
    AuraNative?: {
      isNativeApp?: () => boolean;
      appReady?: () => void;
      notify?: (title: string, body: string, category?: string) => void;
      vibrate?: (ms: number) => void;
      requestAppPermissions?: () => void;
      saveVault?: (key: string, value: string) => void;
      loadVault?: (key: string) => string;
      removeVault?: (key: string) => void;
    };
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

function readPersistent(key: string): string {
  let fromLocal = '';
  try {
    fromLocal = window.localStorage?.getItem?.(key) || '';
  } catch {
    fromLocal = '';
  }
  if (fromLocal) return fromLocal;
  try {
    const fromVault = window.AuraNative?.loadVault?.(key) || '';
    if (fromVault) {
      try { window.localStorage?.setItem?.(key, fromVault); } catch {}
      return fromVault;
    }
  } catch {
    // Ignore outside Android WebView
  }
  return '';
}

function writePersistent(key: string, value: string) {
  if (value) {
    try { window.localStorage?.setItem?.(key, value); } catch {}
    try {
      window.AuraNative?.saveVault?.(key, value);
    } catch {
      // Ignore
    }
  } else {
    try { window.localStorage?.removeItem?.(key); } catch {}
    try {
      window.AuraNative?.removeVault?.(key);
    } catch {
      // Ignore
    }
  }
}

export function isNativeAndroidApk(): boolean {
  return (
    Boolean(window.AuraNative?.isNativeApp?.()) ||
    window.location.hostname === 'app.auraparty.local' ||
    window.location.hostname === 'appassets.auraparty.local' ||
    window.location.protocol === 'file:'
  );
}

export function isExternalStaticHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  return (
    host.endsWith('.netlify.app') ||
    host.endsWith('.netlify.live') ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.github.io')
  );
}

export function getServerBaseUrl(): string {
  const saved = readPersistent(SERVER_URL_KEY).trim().replace(/\/+$/, '');
  if (saved) return saved;
  if (isNativeAndroidApk()) return DEFAULT_CLOUD_SERVER;
  if (BAKED_CLOUD_SERVER || isExternalStaticHost()) return DEFAULT_CLOUD_SERVER;
  return '';
}

export function setServerBaseUrl(url: string) {
  const cleaned = url.trim().replace(/\/+$/, '');
  writePersistent(SERVER_URL_KEY, cleaned);
}

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('/uploads/')) {
    const base = getServerBaseUrl();
    return base ? `${base}${url}` : url;
  }
  return url;
}

export function nativeNotify(title: string, body: string, category = 'general') {
  try {
    window.AuraNative?.notify?.(title, body, category);
  } catch {
    // Ignore outside Android WebView
  }
}

export function nativeVibrate(ms = 40) {
  try {
    window.AuraNative?.vibrate?.(ms);
  } catch {
    // Ignore outside Android WebView
  }
}

export function nativeHapticTap() {
  nativeVibrate(14);
}

export function notifyNativeAppReady() {
  try {
    window.AuraNative?.appReady?.();
  } catch {
    // Ignore outside Android WebView
  }
}

export function requestNativePermissions() {
  try {
    window.AuraNative?.requestAppPermissions?.();
  } catch {
    // Ignore outside Android WebView
  }
}

export function getStoredToken(): string {
  return readPersistent(TOKEN_KEY);
}

export function setStoredToken(token: string) {
  writePersistent(TOKEN_KEY, token);
}

export function getRecoveryBlob(): string {
  return readPersistent(RECOVERY_KEY);
}

export function setRecoveryBlob(blob: string) {
  writePersistent(RECOVERY_KEY, blob);
}

export interface SavedAccountEntry {
  email: string;
  name: string;
  uid: string;
  avatarUrl?: string;
  recoveryBlob: string;
  savedAt: string;
}

const ACCOUNTS_VAULT_KEY = 'auraparty_saved_accounts_v1';

export function listSavedAccountVaultEntries(): SavedAccountEntry[] {
  try {
    const raw = readPersistent(ACCOUNTS_VAULT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => x?.email && x?.recoveryBlob) : [];
  } catch {
    return [];
  }
}

export function saveAccountVaultEntry(user: {
  email?: string;
  name: string;
  uid: string;
  avatarUrl?: string;
}, recoveryBlob: string) {
  if (!recoveryBlob || !user.email) return;
  const normalized = user.email.trim().toLowerCase();
  const existing = listSavedAccountVaultEntries().filter(
    (entry) => entry.email.toLowerCase() !== normalized
  );
  const updated: SavedAccountEntry[] = [
    {
      email: normalized,
      name: user.name,
      uid: user.uid,
      avatarUrl: user.avatarUrl || '👑',
      recoveryBlob,
      savedAt: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, 6);
  writePersistent(ACCOUNTS_VAULT_KEY, JSON.stringify(updated));
}

export function findSavedAccountVaultEntryByEmail(email: string): SavedAccountEntry | undefined {
  const normalized = email.trim().toLowerCase();
  return listSavedAccountVaultEntries().find((e) => e.email.toLowerCase() === normalized);
}

export function removeAccountVaultEntry(email: string) {
  const normalized = email.trim().toLowerCase();
  const filtered = listSavedAccountVaultEntries().filter(
    (entry) => entry.email.toLowerCase() !== normalized
  );
  writePersistent(ACCOUNTS_VAULT_KEY, filtered.length > 0 ? JSON.stringify(filtered) : '');
}

export function getWsUrl(): string {
  const base = getServerBaseUrl();
  if (base) {
    const parsed = new URL(base);
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${parsed.host}/ws?token=${encodeURIComponent(getStoredToken())}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?token=${encodeURIComponent(getStoredToken())}`;
}

export async function apiRequest<T = any>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<T> {
  const token = getStoredToken();
  const base = getServerBaseUrl();
  const targetUrl = path.startsWith('http') ? path : `${base}${path}`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 20000);

  let res: Response;
  try {
    res = await fetch(targetUrl, {
      method: options.method || 'GET',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch (err: any) {
    window.clearTimeout(timer);
    throw new ApiError(err?.name === 'AbortError' ? 'Server waking up, retrying...' : 'Network unreachable', 0);
  }
  window.clearTimeout(timer);

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}
