'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

export type AdminThemeMode = 'light' | 'dark' | 'system';
export type AdminResolvedTheme = 'light' | 'dark';

interface AdminThemeContextType {
  theme: AdminThemeMode;
  resolvedTheme: AdminResolvedTheme;
  setTheme: (theme: AdminThemeMode) => void;
  toggleTheme: () => void;
}

const AdminThemeContext = createContext<AdminThemeContextType>({
  theme: 'light',
  resolvedTheme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
});

export const useAdminTheme = () => useContext(AdminThemeContext);

const ADMIN_STORAGE_KEY = 'goreflexa-admin-theme';

export const AdminThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<AdminThemeMode>('light');
  const [resolvedTheme, setResolvedTheme] = useState<AdminResolvedTheme>('light');
  const [mounted, setMounted] = useState(false);

  // Initialize from storage or default
  useEffect(() => {
    try {
      const saved = localStorage.getItem(ADMIN_STORAGE_KEY) as AdminThemeMode | null;
      if (saved && (saved === 'light' || saved === 'dark' || saved === 'system')) {
        setThemeState(saved);
      } else {
        setThemeState('light');
      }
    } catch {
      setThemeState('light');
    }
    setMounted(true);
  }, []);

  // Update resolved theme whenever theme changes
  useEffect(() => {
    if (!mounted) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const computeResolved = (mode: AdminThemeMode): AdminResolvedTheme => {
      if (mode === 'system') {
        return mediaQuery.matches ? 'dark' : 'light';
      }
      return mode;
    };

    const newResolved = computeResolved(theme);
    setResolvedTheme(newResolved);

    // Apply class and data-attribute to root html element
    const root = document.documentElement;
    if (newResolved === 'dark') {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
      root.style.colorScheme = 'light';
    }

    const handleChange = () => {
      if (theme === 'system') {
        const sysResolved = mediaQuery.matches ? 'dark' : 'light';
        setResolvedTheme(sysResolved);
        if (sysResolved === 'dark') {
          root.classList.add('dark');
          root.setAttribute('data-theme', 'dark');
          root.style.colorScheme = 'dark';
        } else {
          root.classList.remove('dark');
          root.setAttribute('data-theme', 'light');
          root.style.colorScheme = 'light';
        }
      }
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [theme, mounted]);

  const setTheme = (newTheme: AdminThemeMode) => {
    setThemeState(newTheme);
    try {
      localStorage.setItem(ADMIN_STORAGE_KEY, newTheme);
    } catch {
      // storage unavailable
    }
  };

  const toggleTheme = () => {
    const next: AdminThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  };

  return (
    <AdminThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </AdminThemeContext.Provider>
  );
};
