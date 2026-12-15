export type AppThemeId = 'cosmic' | 'emerald' | 'damask';

const THEME_STORAGE_KEY = 'auraparty_app_theme_v2';
export const DEFAULT_APP_THEME: AppThemeId = 'cosmic';

export function getAppTheme(): AppThemeId {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'cosmic' || raw === 'emerald' || raw === 'damask') return raw;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_APP_THEME;
}

export function setAppTheme(theme: AppThemeId): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('auraparty_theme_change', { detail: { theme } }));
}

export function toggleAppTheme(): AppThemeId {
  const cur = getAppTheme();
  const next: AppThemeId = cur === 'cosmic' ? 'emerald' : cur === 'emerald' ? 'damask' : 'cosmic';
  setAppTheme(next);
  return next;
}
