'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type FontSizeScale = 'small' | 'medium' | 'large';

export interface AppearancePreferences {
  theme: ThemeMode;
  accentColor: string;
  appIcon: string;
  fontSize: FontSizeScale;
  animationsEnabled: boolean;
  reduceMotion: boolean;
}

interface ThemeContextType {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  accentColor: string;
  appIcon: string;
  fontSize: FontSizeScale;
  animationsEnabled: boolean;
  reduceMotion: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  updateAppearance: (patch: Partial<AppearancePreferences>) => void;
}

const DEFAULT_PREFS: AppearancePreferences = {
  theme: 'light',
  accentColor: '#174F4B',
  appIcon: 'classic',
  fontSize: 'medium',
  animationsEnabled: true,
  reduceMotion: false,
};

const ThemeContext = createContext<ThemeContextType>({
  ...DEFAULT_PREFS,
  resolvedTheme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
  updateAppearance: () => {},
});

export const useTheme = () => useContext(ThemeContext);

const STORAGE_KEY = 'goreflexa-appearance-v1';

function resolvePreferredTheme(mode: ThemeMode): ResolvedTheme {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<AppearancePreferences>(() => {
    if (typeof window === 'undefined') return DEFAULT_PREFS;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          theme: ['light', 'dark', 'system'].includes(parsed.theme) ? parsed.theme : 'light',
          accentColor:
            typeof parsed.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(parsed.accentColor)
              ? parsed.accentColor
              : '#174F4B',
          appIcon: typeof parsed.appIcon === 'string' ? parsed.appIcon : 'classic',
          fontSize: ['small', 'medium', 'large'].includes(parsed.fontSize) ? parsed.fontSize : 'medium',
          animationsEnabled: parsed.animationsEnabled !== false,
          reduceMotion: Boolean(parsed.reduceMotion),
        };
      }
    } catch {}
    return DEFAULT_PREFS;
  });

  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    resolvePreferredTheme(prefs.theme)
  );

  const applyToDocument = useCallback((next: AppearancePreferences) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const resolved = resolvePreferredTheme(next.theme);
    setResolvedTheme(resolved);

    if (resolved === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-theme', resolved);
    root.style.colorScheme = resolved;
    root.style.setProperty('--gr-accent', next.accentColor || '#174F4B');
    root.setAttribute('data-animations', next.animationsEnabled ? 'on' : 'off');
    root.setAttribute('data-reduce-motion', next.reduceMotion ? 'true' : 'false');

    const sizePx =
      next.fontSize === 'small' ? '15px' : next.fontSize === 'large' ? '17.5px' : '16px';
    root.style.fontSize = sizePx;

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  useEffect(() => {
    applyToDocument(prefs);

    if (prefs.theme === 'system' && typeof window !== 'undefined' && window.matchMedia) {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => applyToDocument(prefs);
      media.addEventListener?.('change', onChange);
      return () => media.removeEventListener?.('change', onChange);
    }
  }, [prefs, applyToDocument]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onRemoteSync = (evt: Event) => {
      const detail = (evt as CustomEvent<Partial<AppearancePreferences>>)?.detail;
      if (!detail || typeof detail !== 'object') return;
      setPrefs((prev) => ({
        theme: ['light', 'dark', 'system'].includes(String(detail.theme))
          ? (detail.theme as ThemeMode)
          : prev.theme,
        accentColor:
          typeof detail.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(detail.accentColor)
            ? detail.accentColor
            : prev.accentColor,
        appIcon: typeof detail.appIcon === 'string' && detail.appIcon ? detail.appIcon : prev.appIcon,
        fontSize: ['small', 'medium', 'large'].includes(String(detail.fontSize))
          ? (detail.fontSize as FontSizeScale)
          : prev.fontSize,
        animationsEnabled:
          typeof detail.animationsEnabled === 'boolean'
            ? detail.animationsEnabled
            : prev.animationsEnabled,
        reduceMotion:
          typeof detail.reduceMotion === 'boolean' ? detail.reduceMotion : prev.reduceMotion,
      }));
    };
    window.addEventListener('goreflexa_sync_appearance', onRemoteSync);
    return () => window.removeEventListener('goreflexa_sync_appearance', onRemoteSync);
  }, []);

  const setTheme = useCallback((theme: ThemeMode) => {
    setPrefs((prev) => ({ ...prev, theme }));
  }, []);

  const toggleTheme = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      theme: resolvePreferredTheme(prev.theme) === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const updateAppearance = useCallback((patch: Partial<AppearancePreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const contextValue = useMemo<ThemeContextType>(
    () => ({
      ...prefs,
      resolvedTheme,
      setTheme,
      toggleTheme,
      updateAppearance,
    }),
    [prefs, resolvedTheme, setTheme, toggleTheme, updateAppearance]
  );

  return <ThemeContext.Provider value={contextValue}>{children}</ThemeContext.Provider>;
};
