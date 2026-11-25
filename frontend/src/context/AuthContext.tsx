'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '../types';
import { authService } from '../services/authService';
import { useRouter } from 'next/navigation';
import { initNativePush, unregisterNativePush, isNativePushSupported } from '../utils/nativeNotifications';
import { isDeveloperUser } from '../utils/roleUtils';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (token: string, user: User) => void;
  clearSession: () => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  updateUserLocal: (updatedFields: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();

  const refreshUser = async () => {
    try {
      const res = await authService.getMe();
      if (res.success && res.data?.user) {
        setUser(res.data.user);
        localStorage.setItem('user', JSON.stringify(res.data.user));
        if (res.data.user.avatarPreference) {
          localStorage.setItem('goreflexa_avatar_preference', res.data.user.avatarPreference);
        }
      }
    } catch (err) {
      console.error('Failed to sync user profile:', err);
    }
  };

  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');

    if (savedToken && savedUser) {
      try {
        setToken(savedToken);
        const parsed = JSON.parse(savedUser);
        
        // Instant Developer Testing Mode Detection
        if (isDeveloperUser(parsed) && (parsed.role !== 'developer' || parsed.subscriptionStatus !== 'active')) {
          parsed.role = 'developer';
          parsed.subscriptionStatus = 'active';
          parsed.isBypassed = true;
          localStorage.setItem('user', JSON.stringify(parsed));
        }

        setUser(parsed);
        if (parsed.avatarPreference) {
          localStorage.setItem('goreflexa_avatar_preference', parsed.avatarPreference);
        }
        refreshUser();
        if (isNativePushSupported()) {
          initNativePush(router).catch(() => {});
        }
      } catch (e) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('goreflexa_avatar_preference');
      }
    }
    setIsLoading(false);
  }, []);

  const login = (newToken: string, newUser: User) => {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));
    if (newUser.avatarPreference) {
      localStorage.setItem('goreflexa_avatar_preference', newUser.avatarPreference);
    }
    if (isNativePushSupported()) {
      initNativePush(router).catch(() => {});
    }
  };

  const clearSession = () => {
    if (isNativePushSupported()) {
      unregisterNativePush().catch(() => {});
    }
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('goreflexa_avatar_preference');
  };

  const logout = () => {
    clearSession();
    router.push('/login');
  };

  const updateUserLocal = (updatedFields: Partial<User>) => {
    if (user) {
      const updated = { ...user, ...updatedFields };
      setUser(updated);
      localStorage.setItem('user', JSON.stringify(updated));
      if (updated.avatarPreference) {
        localStorage.setItem('goreflexa_avatar_preference', updated.avatarPreference);
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token && !!user,
        login,
        clearSession,
        logout,
        refreshUser,
        updateUserLocal,
      }}
    >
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
