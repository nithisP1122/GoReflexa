'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { KeyRound, ArrowRight, ArrowLeft, ShieldCheck } from 'lucide-react';

function VerifyOtpContent() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') || '';
  const initialCooldown = Math.max(0, Math.min(300, Number(searchParams.get('cooldown') || 60) || 60));
  const mode = searchParams.get('mode') === 'register' ? 'register' : 'reset';

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(initialCooldown);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const router = useRouter();
  const { clearSession } = useAuth();

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
  }, [initialEmail]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!email || otp.length !== 6) {
      setError('Please enter your email and the 6-digit OTP code');
      return;
    }

    try {
      setIsLoading(true);
      if (mode === 'register') {
        const res = await authService.verifyEmail(email.trim().toLowerCase(), otp);
        if (res.success) {
          // Clear any existing/stale session and temporary OTP state — never auto-login after verification
          clearSession();
          setOtp('');
          setInfoMessage('Email verified successfully! Please sign in to continue.');
          router.replace('/login?verified=true');
        } else {
          setError(res.message || 'Verification failed');
        }
      } else {
        const cleanEmail = email.trim().toLowerCase();
        const res = await authService.verifyOtp(cleanEmail, otp);
        if (res.success) {
          const resetToken = res.data?.resetToken || '';
          try {
            sessionStorage.setItem(
              'goreflexa_pwd_reset_session',
              JSON.stringify({
                email: cleanEmail,
                resetToken,
                verifiedAt: Date.now(),
              })
            );
          } catch {}
          setOtp('');
          router.push(`/change-password?email=${encodeURIComponent(cleanEmail)}`);
        } else {
          setError(res.message || 'Verification failed');
        }
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid or expired OTP code');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email || cooldown > 0) return;
    try {
      setResending(true);
      setError(null);
      setInfoMessage(null);
      let res: any;
      if (mode === 'register') {
        res = await authService.resendVerificationOtp(email.trim().toLowerCase());
      } else {
        res = await authService.forgotPassword(email.trim().toLowerCase());
      }
      setInfoMessage('A fresh 6-digit verification OTP has been sent to your email.');
      setCooldown(Number(res?.data?.resendCooldownSeconds || 60));
    } catch (err: any) {
      const retrySec = Number(err.response?.data?.retryAfterSeconds || 0);
      if (retrySec > 0) {
        setCooldown(retrySec);
      }
      setError(err.response?.data?.message || 'Failed to resend code. Please wait and try again.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#0B0B0C] py-12 sm:px-6 lg:px-8 font-sans text-white">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <BrandLogo linkHref="/" size="lg" className="justify-center" />
        <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-white">
          {mode === 'register' ? 'Verify your email' : 'Verify 6-digit code'}
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-[#8A8D93]">
          Enter the 6-digit verification OTP sent to{' '}
          <span className="font-semibold text-white">{email || 'your email'}</span>. Codes expire in 10 minutes.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] px-6 py-8 shadow-card sm:px-10">
          {error && (
            <div className="mb-5 rounded-2xl border border-[#A63D46]/40 bg-[#A63D46]/10 p-3 text-xs font-medium text-[#E5A3A9]">
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="mb-5 rounded-2xl border border-[#32D296]/30 bg-[#32D296]/15 p-3 text-xs font-semibold text-[#32D296] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{infoMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {!initialEmail && (
              <div>
                <label className="block text-xs font-semibold text-[#8A8D93] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2.5 text-sm text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:outline-none focus:ring-1 focus:ring-[#A63D46]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#8A8D93] mb-1.5">
                6-Digit Security OTP
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#8A8D93]">
                  <KeyRound className="h-4 w-4" />
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  data-testid="otp-input"
                  className="w-full text-center tracking-widest text-lg font-mono rounded-xl border border-[#2C2D31] bg-[#141416] pl-10 pr-3.5 py-2.5 text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:outline-none focus:ring-1 focus:ring-[#A63D46] transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading || otp.length < 6}
              data-testid="otp-submit-btn"
              className="w-full flex items-center justify-center space-x-2 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] py-3 text-xs sm:text-sm font-bold text-white transition active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              <span>
                {isLoading
                  ? 'Verifying OTP...'
                  : mode === 'register'
                  ? 'Verify & Activate Account'
                  : 'Verify & Continue'}
              </span>
              <ArrowRight className="h-4 w-4 text-white" />
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between border-t border-[#2C2D31] pt-4 text-xs">
            <button
              type="button"
              onClick={handleResend}
              disabled={resending || cooldown > 0}
              className="font-semibold text-[#C77D84] hover:underline disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {resending
                ? 'Sending...'
                : cooldown > 0
                ? `Resend Code (${cooldown}s)`
                : 'Resend Code'}
            </button>
            <Link
              href="/login"
              className="inline-flex items-center space-x-1 font-semibold text-[#8A8D93] hover:text-white"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0B0B0C]">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#A63D46] border-t-transparent" />
        </div>
      }
    >
      <VerifyOtpContent />
    </Suspense>
  );
}
