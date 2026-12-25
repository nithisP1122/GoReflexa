'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { isSubscriptionBypassedUser } from '../../utils/roleUtils';
import { Lock, Mail, ArrowRight, CheckCircle2 } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { PasswordInput } from '../../components/common/PasswordInput';

function LoginForm() {
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

  const { login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isJustRegistered = searchParams.get('registered') === 'true';
  const isEmailVerified = searchParams.get('verified') === 'true';
  const returnUrl = searchParams.get('returnUrl');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUnverifiedEmail(null);

    if (!emailOrUsername || !password) {
      setError('Please enter both email/username and password');
      return;
    }

    try {
      setIsLoading(true);
      const res = await authService.login({ emailOrUsername, password });
      if (res.success && res.data) {
        login(res.data.token, res.data.user);
        const safeTarget =
          returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//')
            ? returnUrl
            : '/dashboard';
        router.push(safeTarget);
      } else {
        setError(res.message || 'Login failed');
      }
    } catch (err: any) {
      const data = err.response?.data;
      if (err.response?.status === 403 && data?.code === 'EMAIL_NOT_VERIFIED') {
        const targetEmail = data?.email || data?.data?.email || (emailOrUsername.includes('@') ? emailOrUsername : '');
        setUnverifiedEmail(targetEmail);
      }
      setError(data?.message || 'Invalid credentials. Please verify your details.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F5F0E6] py-12 sm:px-6 lg:px-8 font-sans text-[#263746]">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <BrandLogo linkHref="/" size="lg" className="justify-center" />
        <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-[#263746]">
          Sign in to your account
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-[#48565C]">
          Welcome back. Enter your credentials to access your habit practice.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] px-6 py-8 shadow-card sm:px-10">
          {isEmailVerified && !error && (
            <div
              data-testid="email-verified-banner"
              className="mb-5 flex items-start space-x-2.5 rounded-2xl border border-[#174F4B]/30 bg-[#174F4B]/15 p-3.5 text-xs font-semibold text-[#174F4B]"
            >
              <CheckCircle2 className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5" />
              <span>Email verified successfully! Please sign in to continue.</span>
            </div>
          )}

          {isJustRegistered && !isEmailVerified && !error && (
            <div className="mb-5 flex items-start space-x-2.5 rounded-2xl border border-[#174F4B]/30 bg-[#174F4B]/15 p-3.5 text-xs font-semibold text-[#174F4B]">
              <CheckCircle2 className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5" />
              <span>Registration completed! Please sign in with your credentials to access your dashboard.</span>
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-2xl border border-[#174F4B]/40 bg-[#174F4B]/10 p-3.5 text-xs font-medium text-[#174F4B] space-y-2">
              <p>{error}</p>
              {unverifiedEmail && (
                <Link
                  href={`/verify-otp?mode=register&email=${encodeURIComponent(unverifiedEmail)}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#174F4B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1F635D] transition"
                >
                  <span>Verify Email with OTP</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#48565C] mb-1.5">
                Email or Username
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#48565C]">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="text"
                  required
                  value={emailOrUsername}
                  onChange={(e) => setEmailOrUsername(e.target.value)}
                  placeholder="e.g. user@goreflexa.com or username"
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B] transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#48565C]">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-[#174F4B] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3.5 text-[#48565C]">
                  <Lock className="h-4 w-4" />
                </div>
                <PasswordInput
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  toggleTestId="login-password-toggle"
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-10 py-2.5 text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B] transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 flex items-center justify-center space-x-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] py-3 text-xs sm:text-sm font-bold text-white shadow-sm transition active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              <span>{isLoading ? 'Signing In...' : 'Sign In'}</span>
              <ArrowRight className="h-4 w-4 text-[#FAF7F0]" />
            </button>
          </form>

          <div className="mt-6 border-t border-[#E3DDD0] pt-4 text-center">
            <p className="text-xs text-[#48565C]">
              Don&apos;t have an account yet?{' '}
              <Link href="/register" className="font-semibold text-[#174F4B] hover:underline">
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F5F0E6]">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#174F4B] border-t-transparent" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
