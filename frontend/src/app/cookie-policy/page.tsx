'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Cookie, ShieldCheck } from 'lucide-react';
import { Footer } from '../../components/Footer';

export default function CookiePolicyPage() {
  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#263746] flex flex-col justify-between font-sans">
      {/* Header */}
      <header className="border-b border-[#E3DDD0] bg-[#F5F0E6]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <BrandLogo linkHref="/" size="md" hideTextOnMobile />

          <Link
            href="/"
            className="inline-flex items-center space-x-1.5 text-xs font-semibold text-[#174F4B] hover:text-[#1255C0] bg-[#FAF7F0] px-3.5 py-1.5 rounded-xl transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to Home</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-10">
        <div className="bg-white rounded-3xl border border-[#E3DDD0] p-6 sm:p-10 shadow-xs space-y-8">
          <div className="border-b border-[#E3DDD0] pb-6">
            <div className="inline-flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-[#174F4B] bg-[#FAF7F0] px-3 py-1 rounded-full mb-3">
              <Cookie className="h-3.5 w-3.5" />
              <span>Browsing Preferences</span>
            </div>
            <h1 className="text-3xl font-extrabold font-serif text-[#263746]">Cookie Policy</h1>
            <p className="text-xs sm:text-sm text-[#48565C] mt-2">
              Last updated: November 2026 • How GoReflexa utilizes essential cookies and storage tokens.
            </p>
          </div>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">1. What Are Cookies?</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              Cookies and local browser storage are small text elements or key-value entries placed on your device by your web browser when visiting websites. They allow web platforms to remember your authenticated session, maintain application state, and personalize your experience.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">2. How GoReflexa Uses Storage</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              GoReflexa operates with privacy-by-design principles. We exclusively employ strictly essential technical storage:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-xs text-[#48565C]">
              <li>
                <strong className="text-[#263746]">Authentication & Session Management:</strong> We utilize secure JSON Web Tokens (stored in browser local storage or session headers) to authenticate your access to your habit workspace, profile, and progress dashboard.
              </li>
              <li>
                <strong className="text-[#263746]">Security & Verification:</strong> Local session tokens prevent unauthorized access and verify that habit requests originate from verified accounts.
              </li>
              <li>
                <strong className="text-[#263746]">User Preferences:</strong> Basic state elements such as collapsed sidebar preferences or modal dismissal states to maintain user interface continuity.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">3. Third-Party Tracking</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              We do not utilize invasive advertising trackers, data brokers, or cross-site tracking cookies. Third-party integrations (such as payment processing scripts like Razorpay) may employ temporary fraud-detection tokens during the payment flow in compliance with banking regulations.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-[#263746]">4. Managing Your Storage Settings</h2>
            <p className="text-sm text-[#48565C] leading-relaxed">
              You can control or clear cookies and local browser storage through your browser settings. Please note that disabling essential authentication storage will prevent you from staying logged into your GoReflexa habit dashboard.
            </p>
          </section>

          <div className="pt-6 border-t border-[#E3DDD0] flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs text-[#48565C]">
              Questions about our cookie usage? Reach out at <span className="font-semibold text-[#263746]">privacy@goreflexa.com</span>
            </p>
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl bg-[#174F4B] px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#1F635D] transition"
            >
              Return to GoReflexa
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
