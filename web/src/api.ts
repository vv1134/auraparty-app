const TOKEN_KEY = 'auraparty_web_jwt';
const SERVER_URL_KEY = 'auraparty_server_url';
export const DEFAULT_CLOUD_SERVER = 'https://auraparty-app.onrender.com';

declare global {
  interface Window {
    AuraNative?: {
      isNativeApp?: () => boolean;
      notify?: (title: string, body: string, category?: string) => void;
      vibrate?: (ms: number) => void;
      requestAppPermissions?: () => void;
    };
  }
}

export function isNativeAndroidApk(): boolean {
  return (
    Boolean(window.AuraNative?.isNativeApp?.()) ||
    window.location.hostname === 'app.auraparty.local' ||
    window.location.protocol === 'file:'
  );
}

export function getServerBaseUrl(): string {
  const saved = (localStorage.getItem(SERVER_URL_KEY) || '').trim().replace(/\/+$/, '');
  if (saved) return saved;
  if (isNativeAndroidApk()) return DEFAULT_CLOUD_SERVER;
  return '';
}

export function setServerBaseUrl(url: string) {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (cleaned) {
    localStorage.setItem(SERVER_URL_KEY, cleaned);
  } else {
    localStorage.removeItem(SERVER_URL_KEY);
  }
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

export function requestNativePermissions() {
  try {
    window.AuraNative?.requestAppPermissions?.();
  } catch {
    // Ignore outside Android WebView
  }
}

export function getStoredToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token: string) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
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
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const token = getStoredToken();
  const base = getServerBaseUrl();
  const targetUrl = path.startsWith('http') ? path : `${base}${path}`;
  const res = await fetch(targetUrl, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
