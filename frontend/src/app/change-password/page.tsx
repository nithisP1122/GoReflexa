'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authService } from '../../services/authService';
import { Lock, CheckCircle2, ArrowRight } from 'lucide-react';

function ChangePasswordContent() {
  const searchParams = useSearchParams();
  const email = searchParams.get('email') || '';
  const otp = searchParams.get('otp') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!newPassword || !confirmPassword) {
      setError('Please provide and confirm your new password');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters');
      return;
    }

    try {
      setIsLoading(true);
      const res = await authService.resetPassword({
        email,
        otp,
        newPassword,
      });

      if (res.success) {
        setIsSuccess(true);
      } else {
        setError(res.message || 'Failed to update password');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error resetting password');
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
          Ensure your account is protected with a secure, confidential passphrase.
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
                Your security credentials have been successfully updated. You can now sign in with your new password.
              </p>
              <Link
                href="/login"
                className="mt-3 inline-flex w-full items-center justify-center space-x-2 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] py-3 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer"
              >
                <span>Proceed to Sign In</span>
                <ArrowRight className="h-4 w-4 text-white" />
              </Link>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-5 rounded-2xl border border-red-900 bg-red-950/40 p-3 text-xs font-medium text-red-400">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#8A8D93] mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#8A8D93]">
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:outline-none focus:ring-1 focus:ring-[#A63D46] transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#8A8D93] mb-1.5">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#8A8D93]">
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat your new password"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:outline-none focus:ring-1 focus:ring-[#A63D46] transition"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full flex items-center justify-center space-x-2 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] py-3 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition active:scale-98 disabled:opacity-50 cursor-pointer"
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
