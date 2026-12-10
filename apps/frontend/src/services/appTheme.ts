import { useEffect, useState } from 'react';

export type AppThemeMode = 'dark' | 'light' | 'amoled';

const THEME_STORAGE_KEY = 'greedstreet_app_theme';
const THEME_EVENT = 'greedstreet-theme-change';

export function getStoredAppTheme(): AppThemeMode {
  if (typeof window === 'undefined') return 'amoled';
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'amoled' || raw === 'dark') return raw;
  } catch {
    // ignore storage errors
  }
  return 'amoled';
}

if (typeof document !== 'undefined') {
  document.documentElement.dataset.appTheme = getStoredAppTheme();
}

export function applyAppTheme(mode: AppThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.appTheme = mode;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: mode }));
  }
}

export function useAppTheme(): [AppThemeMode, (mode: AppThemeMode) => void] {
  const [mode, setModeState] = useState<AppThemeMode>(() => getStoredAppTheme());

  useEffect(() => {
    applyAppTheme(mode);
  }, [mode]);

  useEffect(() => {
    const onChange = (ev: Event) => {
      const next = (ev as CustomEvent<AppThemeMode>).detail;
      if (next === 'light' || next === 'amoled' || next === 'dark') {
        setModeState(next);
      }
    };
    window.addEventListener(THEME_EVENT, onChange);
    return () => window.removeEventListener(THEME_EVENT, onChange);
  }, []);

  const setMode = (next: AppThemeMode) => {
    setModeState(next);
    applyAppTheme(next);
  };

  return [mode, setMode];
}
