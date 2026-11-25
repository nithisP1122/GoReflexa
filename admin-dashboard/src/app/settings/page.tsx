'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useAdminTheme } from '../../context/ThemeContext';
import api from '../../services/api';
import { Lock, KeyRound, Server, Palette, CheckCircle2 } from 'lucide-react';

export default function AdminSettingsPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const { theme, resolvedTheme } = useAdminTheme();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters');
      return;
    }

    try {
      setIsUpdating(true);
      const res = await api.put('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      if (res.data.success) {
        setSuccessMsg('Administrator password updated successfully!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setErrorMsg(res.data.message || 'Failed to update password');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to change administrator password');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col font-sans transition-colors duration-150">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-4xl mx-auto w-full space-y-6">
          <div className="border-b border-[#2C2D31] pb-4">
            <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-white">
              Admin Preferences &amp; Settings
            </h1>
            <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
              Configure administrator theme appearance, security credentials, and system environment.
            </p>
          </div>

          {successMsg && (
            <div className="rounded-2xl border border-[#32D296]/30 bg-[#32D296]/10 p-4 text-xs font-bold text-[#32D296] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-[#A63D46]/30 bg-[#A63D46]/10 p-4 text-xs font-bold text-[#A63D46]">
              {errorMsg}
            </div>
          )}

          {/* Admin Theme Appearance Card */}
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 md:p-8 shadow-xs space-y-6 transition-colors duration-150">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2C2D31] pb-4">
              <div className="flex items-center space-x-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1A1A1D] text-[#A63D46] border border-[#2C2D31]">
                  <Palette className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-serif text-white">Admin Portal Theme</h3>
                  <p className="text-xs text-[#8A8D93]">
                    Official GoReflexa brand theme: Jet Black, Smoke Grey, and Cherry Red.
                  </p>
                </div>
              </div>

              <ThemeToggle variant="buttons" />
            </div>

            <div className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-4 flex items-center justify-between text-xs">
              <span className="font-bold text-white">Admin Active Theme:</span>
              <span className="capitalize px-3 py-1 rounded-full font-bold bg-[#141416] text-[#A63D46] border border-[#A63D46]/30">
                {theme} Mode ({resolvedTheme})
              </span>
            </div>
          </div>

          {/* System Health Info */}
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs transition-colors duration-150">
            <div className="flex items-center space-x-3 border-b border-[#2C2D31] pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1A1A1D] text-[#32D296] border border-[#2C2D31]">
                <Server className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold font-serif text-white">System Environment</h3>
                <p className="text-xs text-[#8A8D93]">Node runtime and microservices health</p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A8D93]">
                  Architecture
                </span>
                <p className="text-xs font-bold text-white mt-1">Vercel Serverless</p>
              </div>
              <div className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A8D93]">
                  Storage Mode
                </span>
                <p className="text-xs font-bold text-white mt-1">Cloud Object Storage</p>
              </div>
              <div className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A8D93]">
                  Realtime Engine
                </span>
                <p className="text-xs font-bold text-white mt-1">Pusher &amp; SSE Gateway</p>
              </div>
            </div>
          </div>

          {/* Change Password Card */}
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs transition-colors duration-150">
            <div className="flex items-center space-x-3 border-b border-[#2C2D31] pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1A1A1D] text-[#A63D46] border border-[#2C2D31]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold font-serif text-white">Change Administrator Password</h3>
                <p className="text-xs text-[#8A8D93]">Ensure account security with complex passphrases</p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="mt-5 space-y-4 max-w-md">
              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] px-4 py-2.5 text-xs text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] px-4 py-2.5 text-xs text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] px-4 py-2.5 text-xs text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="flex items-center space-x-2 rounded-xl bg-[#A63D46] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#B64B54] transition disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  <span>{isUpdating ? 'Updating...' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}
