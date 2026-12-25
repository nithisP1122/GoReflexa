'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authService } from '../../services/authService';
import { Mail, ArrowRight, ArrowLeft } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Please enter a valid registered email address.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await authService.forgotPassword(cleanEmail);
      if (!res?.success) {
        setError(res?.message || 'Unable to send verification code right now. Please try again.');
        return;
      }
      const cooldownSec = Number(res?.data?.resendCooldownSeconds || 60);
      router.push(
        `/verify-otp?email=${encodeURIComponent(cleanEmail)}&cooldown=${encodeURIComponent(String(cooldownSec))}`
      );
    } catch (err: any) {
      const serverMsg = err.response?.data?.message;
      const retrySec = err.response?.data?.retryAfterSeconds;
      if (err.response?.status === 429 && retrySec) {
        setError(serverMsg || `Please wait ${retrySec} seconds before requesting another OTP.`);
      } else {
        setError(serverMsg || 'Unable to send verification code right now. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F5F0E6] py-12 sm:px-6 lg:px-8 font-sans text-[#263746]">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <BrandLogo linkHref="/" size="lg" className="justify-center" />
        <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-[#263746]">
          Reset your password
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-[#48565C]">
          Enter your registered email address. We will send you a 6-digit verification code.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] px-6 py-8 shadow-card sm:px-10">
          {error && (
            <div className="mb-5 rounded-2xl border border-red-900 bg-red-950/40 p-3 text-xs font-medium text-red-400">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#48565C] mb-1.5">
                Registered Email Address
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#48565C]">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. user@goreflexa.com"
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B] transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center space-x-2 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] py-3 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              <span>{isLoading ? 'Dispatching OTP...' : 'Send Verification OTP'}</span>
              <ArrowRight className="h-4 w-4 text-[#263746]" />
            </button>
          </form>

          <div className="mt-6 border-t border-[#E3DDD0] pt-4 text-center">
            <Link
              href="/login"
              className="inline-flex items-center space-x-1.5 text-xs font-semibold text-[#48565C] hover:text-[#174F4B]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
