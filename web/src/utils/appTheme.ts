export type AppThemeId = 'damask' | 'emerald';

const THEME_STORAGE_KEY = 'auraparty_app_theme';
export const DEFAULT_APP_THEME: AppThemeId = 'damask';

export function getAppTheme(): AppThemeId {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'emerald' || raw === 'damask') return raw;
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
  const next: AppThemeId = getAppTheme() === 'damask' ? 'emerald' : 'damask';
  setAppTheme(next);
  return next;
}
