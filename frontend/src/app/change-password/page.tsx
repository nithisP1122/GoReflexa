'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { authService } from '../../services/authService';
import { Lock, CheckCircle2, ArrowRight, AlertCircle, Check } from 'lucide-react';
import { PasswordInput } from '../../components/common/PasswordInput';

const RESET_SESSION_KEY = 'goreflexa_pwd_reset_session';

function ChangePasswordContent() {
  const searchParams = useSearchParams();
  const queryEmail = searchParams.get('email') || '';
  const legacyOtp = searchParams.get('otp') || '';

  const [email, setEmail] = useState(queryEmail);
  const [resetToken, setResetToken] = useState('');
  const [sessionReady, setSessionReady] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(RESET_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.email) setEmail(String(parsed.email));
        if (parsed?.resetToken) setResetToken(String(parsed.resetToken));
      }
    } catch {}
    setSessionReady(true);
  }, []);

  const hasMinLength = newPassword.length >= 8;
  const hasLetterAndNumber = /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const hasValidSession = Boolean(email && (resetToken || legacyOtp));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!hasValidSession) {
      setError('Your password reset session is missing or expired. Please request a new OTP.');
      return;
    }

    if (!hasMinLength) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (!hasLetterAndNumber) {
      setError('Password must include at least one letter and one number.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await authService.resetPassword({
        email: email.trim().toLowerCase(),
        ...(resetToken ? { resetToken } : { otp: legacyOtp }),
        newPassword,
      });

      if (res.success) {
        try {
          sessionStorage.removeItem(RESET_SESSION_KEY);
        } catch {}
        setNewPassword('');
        setConfirmPassword('');
        setIsSuccess(true);
      } else {
        setError(res.message || 'Failed to update password.');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error resetting password. Please request a new OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#0B0B0C] py-12 sm:px-6 lg:px-8 font-sans text-white">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <BrandLogo linkHref="/" size="lg" className="justify-center" />
        <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-white">
          Set new password
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-[#8A8D93]">
          Create a strong new password for <span className="font-semibold text-white">{email || 'your account'}</span>.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] px-6 py-8 shadow-card sm:px-10">
          {isSuccess ? (
            <div className="text-center py-4 space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#32D296]/15 text-[#32D296] border border-[#32D296]/30 shadow-xs">
                <CheckCircle2 className="h-8 w-8 text-[#32D296]" />
              </div>
              <h3 className="text-lg font-bold text-white">Password Updated Successfully!</h3>
              <p className="text-xs text-[#8A8D93]">
                Your password has been securely updated. You can now sign in with your new password.
              </p>
              <Link
                href="/login"
                className="mt-3 inline-flex w-full items-center justify-center space-x-2 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] py-3 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer"
              >
                <span>Proceed to Sign In</span>
                <ArrowRight className="h-4 w-4 text-white" />
              </Link>
            </div>
          ) : sessionReady && !hasValidSession ? (
            <div className="text-center py-4 space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#A63D46]/15 text-[#A63D46] border border-[#A63D46]/30">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-white">Reset Session Expired</h3>
              <p className="text-xs text-[#8A8D93] leading-relaxed">
                Please verify your email with a fresh 6-digit OTP before setting a new password.
              </p>
              <Link
                href="/forgot-password"
                className="inline-flex w-full items-center justify-center space-x-2 rounded-xl bg-[#A63D46] hover:bg-[#8F333B] py-3 text-xs sm:text-sm font-bold text-white transition"
              >
                <span>Request New OTP</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-5 rounded-2xl border border-[#A63D46]/40 bg-[#A63D46]/10 p-3 text-xs font-medium text-[#E5A3A9]">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8A8D93] mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3.5 text-[#8A8D93]">
                      <Lock className="h-4 w-4" />
                    </div>
                    <PasswordInput
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters with letters & numbers"
                      autoComplete="new-password"
                      toggleTestId="change-password-new-toggle"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] pl-10 py-2.5 text-xs sm:text-sm text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:outline-none focus:ring-1 focus:ring-[#A63D46] transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8A8D93] mb-1.5">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3.5 text-[#8A8D93]">
                      <Lock className="h-4 w-4" />
                    </div>
                    <PasswordInput
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat your new password"
                      autoComplete="new-password"
                      toggleTestId="change-password-confirm-toggle"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] pl-10 py-2.5 text-xs sm:text-sm text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:outline-none focus:ring-1 focus:ring-[#A63D46] transition"
                    />
                  </div>
                </div>

                {/* Password strength rules */}
                <div className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] p-3 space-y-1.5 text-[11px]">
                  <div className={`flex items-center gap-2 ${hasMinLength ? 'text-[#32D296]' : 'text-[#8A8D93]'}`}>
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>At least 8 characters</span>
                  </div>
                  <div className={`flex items-center gap-2 ${hasLetterAndNumber ? 'text-[#32D296]' : 'text-[#8A8D93]'}`}>
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>Contains both letters and numbers</span>
                  </div>
                  <div className={`flex items-center gap-2 ${passwordsMatch ? 'text-[#32D296]' : 'text-[#8A8D93]'}`}>
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>Passwords match</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || !hasMinLength || !hasLetterAndNumber || !passwordsMatch}
                  className="w-full flex items-center justify-center space-x-2 rounded-xl bg-[#A63D46] hover:bg-[#8F333B] py-3 text-xs sm:text-sm font-bold text-white shadow-sm transition active:scale-98 disabled:opacity-50 cursor-pointer"
                >
                  <span>{isLoading ? 'Updating...' : 'Set New Password'}</span>
                  <ArrowRight className="h-4 w-4 text-white" />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ChangePasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0B0B0C]">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#A63D46] border-t-transparent" />
        </div>
      }
    >
      <ChangePasswordContent />
    </Suspense>
  );
}
