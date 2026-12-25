'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from 'react';
import { User } from '../types';
import { authService } from '../services/authService';
import { useRouter } from 'next/navigation';
import { initNativePush, unregisterNativePush, isNativePushSupported } from '../utils/nativeNotifications';
import { getShellBootstrap, invalidateShellBootstrap } from '../utils/shellBootstrap';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (token: string, user: User) => void;
  clearSession: () => void;
  logout: () => void;
  refreshUser: (force?: boolean) => Promise<void>;
  updateUserLocal: (updatedFields: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const refreshInFlightRef = useRef<Promise<void> | null>(null);
  const lastUserJsonRef = useRef<string>('');

  const commitUserIfChanged = useCallback((nextUser: User) => {
    const serialized = JSON.stringify(nextUser);
    if (serialized !== lastUserJsonRef.current) {
      lastUserJsonRef.current = serialized;
      setUser(nextUser);
      localStorage.setItem('user', serialized);
      if (nextUser.avatarPreference) {
        localStorage.setItem('goreflexa_avatar_preference', nextUser.avatarPreference);
      }
      if ((nextUser as any).appearanceSettings && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('goreflexa_sync_appearance', {
            detail: (nextUser as any).appearanceSettings,
          })
        );
      }
    }
  }, []);

  const refreshUser = useCallback(async (force = false) => {
    if (!force && refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }
    const p = (async () => {
      try {
        const boot = await getShellBootstrap(force);
        if (boot?.user) {
          commitUserIfChanged(boot.user);
          return;
        }
        const res = await authService.getMe();
        if (res.success && res.data?.user) {
          commitUserIfChanged(res.data.user);
        }
      } catch (err) {
        console.error('Failed to sync user profile:', err);
      } finally {
        refreshInFlightRef.current = null;
      }
    })();
    refreshInFlightRef.current = p;
    return p;
  }, [commitUserIfChanged]);

  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');

    if (savedToken && savedUser) {
      try {
        setToken(savedToken);
        const parsed = JSON.parse(savedUser);
        lastUserJsonRef.current = savedUser;
        setUser(parsed);
        if (parsed.avatarPreference) {
          localStorage.setItem('goreflexa_avatar_preference', parsed.avatarPreference);
        }
        void refreshUser(false);
        if (isNativePushSupported()) {
          initNativePush(router).catch(() => {});
        }
      } catch {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('goreflexa_avatar_preference');
      }
    }
    setIsLoading(false);
  }, [refreshUser, router]);

  const login = useCallback((newToken: string, newUser: User) => {
    invalidateShellBootstrap();
    setToken(newToken);
    const serialized = JSON.stringify(newUser);
    lastUserJsonRef.current = serialized;
    setUser(newUser);
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', serialized);
    if (newUser.avatarPreference) {
      localStorage.setItem('goreflexa_avatar_preference', newUser.avatarPreference);
    }
    if (isNativePushSupported()) {
      initNativePush(router).catch(() => {});
    }
  }, [router]);

  const clearSession = useCallback(() => {
    invalidateShellBootstrap();
    if (isNativePushSupported()) {
      unregisterNativePush().catch(() => {});
    }
    lastUserJsonRef.current = '';
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('goreflexa_avatar_preference');
  }, []);

  const logout = useCallback(() => {
    clearSession();
    router.push('/login');
  }, [clearSession, router]);

  const updateUserLocal = useCallback((updatedFields: Partial<User>) => {
    const current = userRef.current;
    if (current) {
      const updated = { ...current, ...updatedFields };
      commitUserIfChanged(updated);
    }
  }, [commitUserIfChanged]);

  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      token,
      isLoading,
      isAuthenticated: !!token && !!user,
      login,
      clearSession,
      logout,
      refreshUser,
      updateUserLocal,
    }),
    [user, token, isLoading, login, clearSession, logout, refreshUser, updateUserLocal]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
