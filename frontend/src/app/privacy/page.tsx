'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck, Lock } from 'lucide-react';
import { Footer } from '../../components/Footer';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#263746] flex flex-col justify-between font-sans">
      {/* Header */}
      <header className="border-b border-[#E3DDD0] bg-[#F5F0E6]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <BrandLogo linkHref="/" size="md" hideTextOnMobile />

          <Link
            href="/register"
            className="inline-flex items-center space-x-1.5 text-xs font-semibold text-[#174F4B] hover:text-[#1255C0] bg-[#FAF7F0] px-3.5 py-1.5 rounded-xl transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Registration</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-10">
        <div className="bg-white rounded-3xl border border-[#E3DDD0] p-6 sm:p-10 shadow-xs space-y-8">
          <div className="border-b border-[#E3DDD0] pb-6">
            <div className="inline-flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-[#174F4B] bg-[#FAF7F0] px-3 py-1 rounded-full mb-3">
              <Lock className="h-3.5 w-3.5" />
              <span>Data Protection</span>
            </div>
            <h1 className="text-3xl font-extrabold font-serif text-[#263746]">Privacy Policy</h1>
            <p className="text-xs sm:text-sm text-[#48565C] mt-2">
              Last updated: November 2026 • Your personal habits, proofs, and privacy are protected.
            </p>
          </div>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">1. Information We Collect</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              We collect information you provide directly to us when creating an account: your name, username, email address, and encrypted credentials. In addition, we store your habit schedules, streak statistics, and proof evidence (photos, notes, videos) uploaded to verify your daily goals.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">2. How We Use Your Information</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              We use your data solely to provide, maintain, and enhance the GoReflexa experience, including calculating XP streaks, displaying habit schedules, verifying proof submissions, and delivering account security notifications.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">3. Data Security & Encryption</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              All passwords are encrypted with bcrypt salt hashing before storage in our database. Sensitive authentication tokens are signed with cryptographic JSON Web Tokens (JWT). We implement industry-standard encryption protocols to protect your personal reflections and records.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">4. Sharing and Disclosure</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              We do not sell, rent, or trade your personal information to third parties. Habit proofs and journal notes remain private to your account and authorized platform administrators for moderation purposes only.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">5. Your Privacy Rights</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              You have the right to access, update, or delete your account information at any time from your profile settings or by contacting our data protection officer at <span className="font-semibold text-[#263746]">privacy@goreflexa.com</span>.
            </p>
          </section>

          <div className="pt-6 border-t border-[#E3DDD0] flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs text-[#48565C]">
              GoReflexa is committed to user confidentiality and GDPR-compliant practices.
            </p>
            <Link
              href="/register"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl bg-[#174F4B] px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#1F635D] transition"
            >
              Acknowledge & Continue
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
