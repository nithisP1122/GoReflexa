'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Footer } from '../../components/Footer';

export default function TermsPage() {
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
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Legal Agreement</span>
            </div>
            <h1 className="text-3xl font-extrabold font-serif text-[#263746]">Terms & Conditions</h1>
            <p className="text-xs sm:text-sm text-[#48565C] mt-2">
              Last updated: November 2026 • Please read these terms carefully before using GoReflexa.
            </p>
          </div>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">1. Acceptance of Terms</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              By registering an account, accessing, or using the GoReflexa web application, services, or gamified habit verification systems, you agree to be bound by these Terms & Conditions. If you do not agree, please do not use the platform.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">2. User Account & Security</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              You are responsible for maintaining the confidentiality of your login credentials and for all activities that occur under your account. You agree to notify GoReflexa immediately of any unauthorized use of your account.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">3. Habit Proofs & Content Guidelines</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              GoReflexa allows users to upload photo, note, or video proof submissions to verify habits. You agree not to upload any unlawful, defamatory, infringing, or harmful material. GoReflexa moderators reserve the right to review and reject proof submissions that violate community guidelines.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">4. Subscriptions & Billing</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              When subscription billing is active, plans renew on a recurring cycle unless cancelled. You may access features per your selected tier. GoReflexa reserves the right to modify subscription features and terms with prior notification.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">5. Limitation of Liability</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              GoReflexa is provided on an &quot;as is&quot; and &quot;as available&quot; basis. We do not guarantee that the service will be uninterrupted or error-free. In no event shall GoReflexa be liable for indirect, incidental, or consequential damages.
            </p>
          </section>

          <div className="pt-6 border-t border-[#E3DDD0] flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs text-[#48565C]">
              Questions regarding our terms? Contact support at <span className="font-semibold text-[#263746]">support@goreflexa.com</span>
            </p>
            <Link
              href="/register"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl bg-[#174F4B] px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#1F635D] transition"
            >
              Accept & Continue to Register
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
