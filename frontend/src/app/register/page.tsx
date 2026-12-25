'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { Lock, Mail, User, ArrowRight } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { PasswordInput } from '../../components/common/PasswordInput';

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();
  const { clearSession } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(email.trim())) {
      setError('Please enter a valid email address');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    if (!termsAccepted || !privacyAccepted) {
      setError('You must accept the Terms & Conditions and Privacy Policy');
      return;
    }

    try {
      setIsLoading(true);
      const res = await authService.register({
        name: name.trim(),
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
        termsAccepted,
        privacyAccepted,
      });

      if (res.success && res.data) {
        // Clear any prior authenticated session so newly registered accounts must verify OTP & sign in manually
        clearSession();
        if (res.data.requiresVerification) {
          router.push(
            `/verify-otp?mode=register&email=${encodeURIComponent(res.data.email || email.trim().toLowerCase())}`
          );
          return;
        }
        router.push('/login?registered=true');
      } else {
        setError(res.message || 'Registration failed');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Registration failed. Please verify your details.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F5F0E6] py-12 sm:px-6 lg:px-8 font-sans text-[#263746]">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <BrandLogo linkHref="/" size="lg" className="justify-center" />
        <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-[#263746]">
          Begin your habit practice
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-[#48565C]">
          Join GoReflexa to build grounded rituals and verified consistency.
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
              <label className="block text-xs font-semibold text-[#48565C] mb-1.5">Full Name</label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#48565C]">
                  <User className="h-4 w-4" />
                </div>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B] transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#48565C] mb-1.5">Username</label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#48565C]">
                  <span className="text-xs font-bold">@</span>
                </div>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="johndoe"
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B] transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#48565C] mb-1.5">Email Address</label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#48565C]">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="john@example.com"
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B] transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#48565C] mb-1.5">Password</label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3.5 text-[#48565C]">
                  <Lock className="h-4 w-4" />
                </div>
                <PasswordInput
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete="new-password"
                  toggleTestId="register-password-toggle"
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-10 py-2.5 text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B] transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#48565C] mb-1.5">Confirm Password</label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3.5 text-[#48565C]">
                  <Lock className="h-4 w-4" />
                </div>
                <PasswordInput
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat your password"
                  autoComplete="new-password"
                  toggleTestId="register-confirm-password-toggle"
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-10 py-2.5 text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B] transition"
                />
              </div>
            </div>

            {/* Mandatory Consent Checkboxes */}
            <div className="pt-2 space-y-2 border-t border-[#E3DDD0]">
              <label className="flex items-start space-x-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#E3DDD0] bg-[#FAF7F0] text-[#174F4B] focus:ring-[#174F4B]"
                />
                <span className="text-xs text-[#48565C] leading-tight">
                  I agree to the{' '}
                  <Link href="/terms" target="_blank" className="font-semibold text-[#174F4B] hover:underline">
                    Terms &amp; Conditions
                  </Link>
                  .
                </span>
              </label>

              <label className="flex items-start space-x-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={privacyAccepted}
                  onChange={(e) => setPrivacyAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#E3DDD0] bg-[#FAF7F0] text-[#174F4B] focus:ring-[#174F4B]"
                />
                <span className="text-xs text-[#48565C] leading-tight">
                  I have read and agree to the{' '}
                  <Link href="/privacy" target="_blank" className="font-semibold text-[#174F4B] hover:underline">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 flex items-center justify-center space-x-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] py-3 text-xs sm:text-sm font-bold text-white shadow-sm transition active:scale-98 disabled:opacity-50 cursor-pointer"
            >
              <span>{isLoading ? 'Creating Account...' : 'Complete Registration'}</span>
              <ArrowRight className="h-4 w-4 text-[#FAF7F0]" />
            </button>
          </form>

          <div className="mt-6 border-t border-[#E3DDD0] pt-4 text-center">
            <p className="text-xs text-[#48565C]">
              Already have an account?{' '}
              <Link href="/login" className="font-semibold text-[#174F4B] hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
