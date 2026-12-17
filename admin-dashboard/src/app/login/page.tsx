'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth, isPrivilegedAdminRole } from '../../context/AdminAuthContext';
import { adminService } from '../../services/adminService';
import { Lock, Mail, KeyRound, AlertCircle, ArrowRight, ShieldCheck, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';

export default function AdminLoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading: authLoading } = useAdminAuth();

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.replace('/dashboard');
    }
  }, [authLoading, isAuthenticated, router]);

  // Mode: 'signin' | 'register'
  const [mode, setMode] = useState<'signin' | 'register'>('signin');

  // Sign In state
  const [signInIdentifier, setSignInIdentifier] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);

  // Register state (Exactly 4 fields)
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regInvitationCode, setRegInvitationCode] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);

  // Form states
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Handle Existing Admin Login
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!signInIdentifier.trim() || !signInPassword) {
      setError('Please provide your admin email or username and password.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await adminService.login({
        emailOrUsername: signInIdentifier.trim(),
        password: signInPassword,
      });

      if (res.success && res.data) {
        if (!isPrivilegedAdminRole(res.data.user?.role)) {
          setError('Access denied. Administrator, Super Admin, or Developer privileges required.');
          return;
        }
        login(res.data.token, res.data.user);
        router.push('/dashboard');
      } else {
        setError(res.message || 'Authentication failed. Please verify your credentials.');
      }
    } catch (err: any) {
      if (!err?.response) {
        setError(
          'Unable to reach the GoReflexa authentication server. Please verify the backend API URL and network connection.'
        );
      } else {
        setError(
          err.response?.data?.message || 'Invalid administrator credentials. Please check your inputs.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Create Admin Account with Invitation Code
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const cleanEmail = regEmail.trim();
    const cleanCode = regInvitationCode.trim();

    if (!cleanEmail || !regPassword || !regConfirmPassword || !cleanCode) {
      setError('Please complete all 4 required fields.');
      return;
    }

    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setError('Passwords do not match. Please verify.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await adminService.adminRegister({
        email: cleanEmail,
        password: regPassword,
        confirmPassword: regConfirmPassword,
        invitationCode: cleanCode,
      });

      if (res.success && res.data) {
        setSuccessMessage('Administrator account created successfully! Redirecting to dashboard...');
        login(res.data.token, res.data.user);
        setTimeout(() => {
          router.push('/dashboard');
        }, 600);
      } else {
        setError(res.message || 'Registration failed. Please check your invitation code.');
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          'Failed to create admin account. Please verify your invitation code and email.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#0B0B0C] text-white font-sans antialiased">
      {/* Top Header */}
      <header className="border-b border-[#2C2D31] bg-[#0B0B0C]/90 px-6 py-4 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <BrandLogo size="md" subtitle="Admin Portal" />

          <a
            href="https://goreflexa.com"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold text-[#8A8D93] hover:text-[#A63D46] transition hidden sm:inline-block"
          >
            GoReflexa Main &rarr;
          </a>
        </div>
      </header>

      {/* Main Card Container */}
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          {/* Mode Switcher Tabs */}
          <div className="mb-6 flex rounded-2xl bg-[#141416] p-1 border border-[#2C2D31]">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setSuccessMessage(null);
                setShowRegPassword(false);
                setShowRegConfirmPassword(false);
              }}
              className={`flex-1 rounded-xl py-2.5 text-xs font-bold transition-all ${
                mode === 'signin'
                  ? 'bg-[#A63D46] text-white shadow-sm'
                  : 'text-[#8A8D93] hover:text-white'
              }`}
            >
              Admin Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setSuccessMessage(null);
                setShowSignInPassword(false);
              }}
              className={`flex-1 rounded-xl py-2.5 text-xs font-bold transition-all ${
                mode === 'register'
                  ? 'bg-[#A63D46] text-white shadow-sm'
                  : 'text-[#8A8D93] hover:text-white'
              }`}
            >
              Create Admin Account
            </button>
          </div>

          {/* Form Card */}
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-8 shadow-2xl shadow-black/60 sm:p-10">
            <div className="mb-7 text-center">
              <div className="inline-flex items-center justify-center h-13 w-13 rounded-2xl bg-[#1A1A1D] text-[#A63D46] border border-[#2C2D31] mb-3 p-3">
                {mode === 'signin' ? (
                  <ShieldCheck className="h-7 w-7 text-[#A63D46]" />
                ) : (
                  <KeyRound className="h-7 w-7 text-[#A63D46]" />
                )}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                {mode === 'signin' ? 'Admin Sign In' : 'Create Admin Account'}
              </h1>
              <p className="mt-2 text-xs text-[#8A8D93] leading-relaxed">
                {mode === 'signin'
                  ? 'Sign in with your authorized admin credentials to access the dashboard.'
                  : 'Register a new administrator account using a valid invitation code.'}
              </p>
            </div>

            {/* Error Notification */}
            {error && (
              <div className="mb-5 flex items-start space-x-2.5 rounded-2xl border border-[#A63D46]/40 bg-[#A63D46]/10 p-3.5 text-xs text-rose-200">
                <AlertCircle className="h-4 w-4 text-[#A63D46] shrink-0 mt-0.5" />
                <span className="font-medium">{error}</span>
              </div>
            )}

            {/* Success Notification */}
            {successMessage && (
              <div className="mb-5 flex items-start space-x-2.5 rounded-2xl border border-[#32D296]/40 bg-[#32D296]/10 p-3.5 text-xs text-[#32D296]">
                <CheckCircle2 className="h-4 w-4 text-[#32D296] shrink-0 mt-0.5" />
                <span className="font-semibold">{successMessage}</span>
              </div>
            )}

            {/* Sign In Form */}
            {mode === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">
                    Email or Username
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#8A8D93]">
                      <Mail className="h-4 w-4" />
                    </div>
                    <input
                      type="text"
                      required
                      value={signInIdentifier}
                      onChange={(e) => setSignInIdentifier(e.target.value)}
                      placeholder="admin@goreflexa.com"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#1A1A1D] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/20 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#8A8D93]">
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      type={showSignInPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={signInPassword}
                      onChange={(e) => setSignInPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#1A1A1D] pl-10 pr-11 py-2.5 text-sm text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/20 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignInPassword((prev) => !prev)}
                      aria-label={showSignInPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showSignInPassword}
                      data-testid="toggle-signin-password"
                      className="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#8A8D93] hover:text-white focus:outline-none transition cursor-pointer"
                    >
                      {showSignInPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="mt-6 flex w-full items-center justify-center space-x-2 rounded-xl bg-[#A63D46] py-3 text-sm font-bold text-white shadow-md shadow-[#A63D46]/20 hover:bg-[#B64B54] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/30 disabled:opacity-50 transition"
                >
                  {isLoading ? (
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <>
                      <span>Sign In to Dashboard</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <div className="pt-4 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className="text-xs font-semibold text-[#8A8D93] hover:text-[#A63D46] transition"
                  >
                    Have an invitation code? Create Admin Account &rarr;
                  </button>
                </div>
              </form>
            ) : (
              /* Create Admin Account Form (Exactly 4 Fields) */
              <form onSubmit={handleRegister} className="space-y-4">
                {/* 1. Email Address */}
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">
                    1. Email Address
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#8A8D93]">
                      <Mail className="h-4 w-4" />
                    </div>
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="admin@goreflexa.com"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#1A1A1D] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/20 transition"
                    />
                  </div>
                </div>

                {/* 2. Password */}
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">
                    2. Password
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#8A8D93]">
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#1A1A1D] pl-10 pr-11 py-2.5 text-sm text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/20 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showRegPassword}
                      data-testid="toggle-register-password"
                      className="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#8A8D93] hover:text-white focus:outline-none transition cursor-pointer"
                    >
                      {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* 3. Confirm Password */}
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">
                    3. Confirm Password
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#8A8D93]">
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      type={showRegConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#1A1A1D] pl-10 pr-11 py-2.5 text-sm text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/20 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                      aria-label={showRegConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      aria-pressed={showRegConfirmPassword}
                      data-testid="toggle-register-confirm-password"
                      className="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#8A8D93] hover:text-white focus:outline-none transition cursor-pointer"
                    >
                      {showRegConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* 4. Invitation Code */}
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">
                    4. Invitation Code
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#8A8D93]">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <input
                      type="text"
                      required
                      value={regInvitationCode}
                      onChange={(e) => setRegInvitationCode(e.target.value)}
                      placeholder="Enter administrator invitation code"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#1A1A1D] pl-10 pr-3.5 py-2.5 text-sm font-mono text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/20 transition"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#8A8D93]">
                    The valid code is configured by the platform administrator via backend environment variables.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="mt-6 flex w-full items-center justify-center space-x-2 rounded-xl bg-[#A63D46] py-3 text-sm font-bold text-white shadow-md shadow-[#A63D46]/20 hover:bg-[#B64B54] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/30 disabled:opacity-50 transition"
                >
                  {isLoading ? (
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <>
                      <span>Create Admin Account</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <div className="pt-4 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError(null);
                    }}
                    className="text-xs font-semibold text-[#8A8D93] hover:text-[#A63D46] transition"
                  >
                    Already have an account? Sign In &rarr;
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#2C2D31] bg-[#0B0B0C] py-4 text-center text-xs text-[#8A8D93]">
        <p>GoReflexa &copy; {new Date().getFullYear()} &bull; Authorized Administrative Access Only</p>
      </footer>
    </div>
  );
}
