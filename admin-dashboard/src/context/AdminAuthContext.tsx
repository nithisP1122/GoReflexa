'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { AdminUser } from '../types';
import { useRouter } from 'next/navigation';
import api from '../services/api';

export const ADMIN_PRIVILEGED_ROLES = ['admin', 'super_admin', 'developer'] as const;

export const isPrivilegedAdminRole = (role?: string | null): boolean => {
  if (!role) return false;
  return (ADMIN_PRIVILEGED_ROLES as readonly string[]).includes(String(role).toLowerCase());
};

interface AdminAuthContextType {
  admin: AdminUser | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (token: string, user: AdminUser) => void;
  logout: () => void;
  updateAdminLocal: (updatedFields: Partial<AdminUser>) => void;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

export const AdminAuthProvider = ({ children }: { children: ReactNode }) => {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const hydrateSession = async () => {
      const savedToken = localStorage.getItem('admin_token');
      const savedAdmin = localStorage.getItem('admin_user');

      if (!savedToken || !savedAdmin) {
        if (active) setIsLoading(false);
        return;
      }

      try {
        const parsed = JSON.parse(savedAdmin);
        if (!isPrivilegedAdminRole(parsed?.role)) {
          localStorage.removeItem('admin_token');
          localStorage.removeItem('admin_user');
          if (active) setIsLoading(false);
          return;
        }

        if (active) {
          setToken(savedToken);
          setAdmin(parsed);
          setIsLoading(false);
        }

        // Background verification against /api/auth/me to keep role/session synchronized
        try {
          const res = await api.get('/auth/me');
          const verifiedUser = res?.data?.data?.user;
          if (active && verifiedUser) {
            if (isPrivilegedAdminRole(verifiedUser.role)) {
              setAdmin(verifiedUser);
              localStorage.setItem('admin_user', JSON.stringify(verifiedUser));
            } else {
              setToken(null);
              setAdmin(null);
              localStorage.removeItem('admin_token');
              localStorage.removeItem('admin_user');
            }
          }
        } catch (verifyErr: any) {
          const status = verifyErr?.response?.status;
          if (active && (status === 401 || status === 403)) {
            setToken(null);
            setAdmin(null);
            localStorage.removeItem('admin_token');
            localStorage.removeItem('admin_user');
          }
        }
      } catch {
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
        if (active) setIsLoading(false);
      }
    };

    hydrateSession();
    return () => {
      active = false;
    };
  }, []);

  const login = (newToken: string, newAdmin: AdminUser) => {
    setToken(newToken);
    setAdmin(newAdmin);
    localStorage.setItem('admin_token', newToken);
    localStorage.setItem('admin_user', JSON.stringify(newAdmin));
  };

  const logout = () => {
    setToken(null);
    setAdmin(null);
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
    router.push('/login');
  };

  const updateAdminLocal = (updatedFields: Partial<AdminUser>) => {
    if (admin) {
      const updated = { ...admin, ...updatedFields };
      setAdmin(updated);
      localStorage.setItem('admin_user', JSON.stringify(updated));
    }
  };

  return (
    <AdminAuthContext.Provider
      value={{
        admin,
        token,
        isLoading,
        isAuthenticated: !!token && !!admin && isPrivilegedAdminRole(admin.role),
        login,
        logout,
        updateAdminLocal,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = () => {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
};
