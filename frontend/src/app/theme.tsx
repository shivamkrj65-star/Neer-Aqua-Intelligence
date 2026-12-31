import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemeMode = 'dark' | 'light' | 'high-contrast' | 'system';
export type ResolvedTheme = 'dark' | 'light' | 'high-contrast';

interface AppearanceContextValue {
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setThemeMode: (mode: ThemeMode) => void;
  bgAnimation: boolean;
  setBgAnimation: (enabled: boolean) => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

function getSystemPref(): 'dark' | 'light' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readInitialMode(): ThemeMode {
  try {
    const raw = localStorage.getItem('neer_theme_mode');
    if (raw === 'dark' || raw === 'light' || raw === 'high-contrast' || raw === 'system') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

function readInitialBg(): boolean {
  try {
    const raw = localStorage.getItem('neer_bg_anim');
    if (raw === 'off') return false;
    if (raw === 'on') return true;
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  return true;
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readInitialMode);
  const [systemPref, setSystemPref] = useState<'dark' | 'light'>(getSystemPref);
  const [bgAnimation, setBgAnimationState] = useState<boolean>(readInitialBg);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPref(e.matches ? 'dark' : 'light');
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme = themeMode === 'system' ? systemPref : themeMode;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
    try {
      localStorage.setItem('neer_theme_mode', themeMode);
    } catch {
      // ignore
    }
  }, [themeMode, resolvedTheme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-bg-anim', bgAnimation ? 'on' : 'off');
    try {
      localStorage.setItem('neer_bg_anim', bgAnimation ? 'on' : 'off');
    } catch {
      // ignore
    }
  }, [bgAnimation]);

  return (
    <AppearanceContext.Provider
      value={{
        themeMode,
        resolvedTheme,
        setThemeMode: setThemeModeState,
        bgAnimation,
        setBgAnimation: setBgAnimationState,
      }}
    >
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) {
    throw new Error('useAppearance must be used inside AppearanceProvider');
  }
  return ctx;
}
