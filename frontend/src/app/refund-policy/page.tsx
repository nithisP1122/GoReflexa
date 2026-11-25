'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw, ShieldCheck } from 'lucide-react';
import { Footer } from '../../components/Footer';

export default function RefundPolicyPage() {
  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col justify-between font-sans">
      {/* Header */}
      <header className="border-b border-[#2C2D31] bg-[#0B0B0C]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <BrandLogo linkHref="/" size="md" hideTextOnMobile />

          <Link
            href="/"
            className="inline-flex items-center space-x-1.5 text-xs font-semibold text-[#A63D46] hover:text-[#1255C0] bg-[#141416] px-3.5 py-1.5 rounded-xl transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to Home</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-10">
        <div className="bg-white rounded-3xl border border-[#2C2D31] p-6 sm:p-10 shadow-xs space-y-8">
          <div className="border-b border-[#2C2D31] pb-6">
            <div className="inline-flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-[#A63D46] bg-[#141416] px-3 py-1 rounded-full mb-3">
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Billing & Subscriptions</span>
            </div>
            <h1 className="text-3xl font-extrabold font-serif text-white">Refund & Cancellation Policy</h1>
            <p className="text-xs sm:text-sm text-[#8A8D93] mt-2">
              Last updated: November 2026 • Clear, transparent rules regarding GoReflexa subscription cancellations and refunds.
            </p>
          </div>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-white">1. Overview</h2>
            <p className="text-sm text-[#8A8D93] leading-relaxed">
              At GoReflexa, we are committed to providing a transformative, reliable habit tracking experience. This Refund & Cancellation Policy outlines your rights and our obligations regarding digital subscriptions, renewals, and refund processing.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-white">2. Subscription Cancellation</h2>
            <p className="text-sm text-[#8A8D93] leading-relaxed">
              You may cancel your recurring subscription at any time through your account settings or by contacting our support team at <span className="font-semibold text-white">support@goreflexa.com</span>. Upon cancellation:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-[#8A8D93]">
              <li>Your subscription will remain active until the end of your current 30-day billing period.</li>
              <li>You will continue to have full access to your habits, proofs, and squad features until the expiration date.</li>
              <li>No further automatic renewal charges will be initiated following cancellation.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-white">3. Refund Eligibility</h2>
            <p className="text-sm text-[#8A8D93] leading-relaxed">
              Because GoReflexa provides immediate digital platform access, cloud proof storage, and habit analytics upon payment verification, refunds are handled under the following conditions:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-[#8A8D93]">
              <li><strong className="text-white">Duplicate or Incorrect Charges:</strong> If you experienced a duplicate payment or erroneous transaction due to a gateway error, you are entitled to a 100% refund of the duplicate transaction upon verification.</li>
              <li><strong className="text-white">Technical Service Failure:</strong> If a persistent technical disruption on our platform prevents you from utilizing core habit features for more than 48 consecutive hours, a pro-rata refund or validity extension may be issued.</li>
              <li><strong className="text-white">Change of Mind:</strong> We do not offer refunds once substantial habit logging, proof uploading, and streak accumulation have occurred during an active cycle.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold font-serif text-white">4. Refund Request Process</h2>
            <p className="text-sm text-[#8A8D93] leading-relaxed">
              To request a refund, please send an email to <span className="font-semibold text-white">support@goreflexa.com</span> with:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-[#8A8D93]">
              <li>Your registered account email and username.</li>
              <li>The Razorpay Payment ID or Transaction Order ID.</li>
              <li>A clear description of the reason for the refund request.</li>
            </ul>
            <p className="text-xs text-[#8A8D93] mt-2">
              Approved refunds are processed back to the original payment source within 5 to 7 business days in accordance with banking network standards.
            </p>
          </section>

          <div className="pt-6 border-t border-[#2C2D31] flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs text-[#8A8D93]">
              Need assistance with your billing? Contact <span className="font-semibold text-white">support@goreflexa.com</span>
            </p>
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl bg-[#A63D46] px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#8A3038] transition"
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
