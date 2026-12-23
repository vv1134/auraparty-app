export type AppThemeId = 'pearl' | 'nocturne' | 'emerald' | 'damask' | 'cosmic';

const THEME_STORAGE_KEY = 'auraparty_app_theme_v3';
export const DEFAULT_APP_THEME: AppThemeId = 'pearl';

export function normalizeAppTheme(raw?: string | null): 'pearl' | 'nocturne' | 'emerald' | 'damask' {
  if (raw === 'pearl') return 'pearl';
  if (raw === 'nocturne' || raw === 'cosmic') return 'nocturne';
  if (raw === 'emerald') return 'emerald';
  if (raw === 'damask') return 'damask';
  return 'pearl';
}

export function isDarkAppTheme(theme?: AppThemeId | string | null): boolean {
  return normalizeAppTheme(theme) !== 'pearl';
}

export function getAppTheme(): 'pearl' | 'nocturne' | 'emerald' | 'damask' {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw) return normalizeAppTheme(raw);
  } catch {
    // ignore storage errors
  }
  return 'pearl';
}

export function setAppTheme(theme: AppThemeId): void {
  const normalized = normalizeAppTheme(theme);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('auraparty_theme_change', { detail: { theme: normalized } }));
}

export function toggleAppTheme(): 'pearl' | 'nocturne' | 'emerald' | 'damask' {
  const cur = getAppTheme();
  const next: 'pearl' | 'nocturne' | 'emerald' | 'damask' =
    cur === 'pearl' ? 'nocturne' : cur === 'nocturne' ? 'emerald' : cur === 'emerald' ? 'damask' : 'pearl';
  setAppTheme(next);
  return next;
}
