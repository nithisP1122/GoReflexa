import React from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Container } from "@/components/ui/Container";

export const metadata = {
  title: "Refund & Cancellation Policy – GoReflexa",
  description: "Read GoReflexa's clear, transparent refund and cancellation policy.",
};

export default function RefundPolicyPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#0B0B0C] text-white">
      <Navbar />

      <main className="flex-1 py-16 sm:py-24">
        <Container size="narrow">
          <div className="bg-[#141416] rounded-3xl p-8 sm:p-12 border border-[#2C2D31] space-y-8">
            <div className="border-b border-[#2C2D31] pb-6 space-y-2">
              <span className="text-xs uppercase tracking-widest text-[#E5A3A9] font-bold">
                Consumer Protection
              </span>
              <h1 className="text-3xl font-serif font-extrabold text-white">
                Refund &amp; Cancellation Policy
              </h1>
              <p className="text-xs text-[#8A8D93]">Last updated: November 2026</p>
            </div>

            <div className="space-y-6 text-xs sm:text-sm text-[#A5A8AE] leading-relaxed">
              <h2 className="text-base font-serif font-bold text-white">
                1. Early Access &amp; Free Downloads
              </h2>
              <p>
                Downloading the GoReflexa Android APK and using Early Access is free of charge with no payment details
                required.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                2. Pro Membership Subscriptions (₹99/month)
              </h2>
              <p>
                Optional Pro Memberships are billed at ₹99 INR per month via Razorpay and provision 30 days of membership
                status.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                3. Cancellation Anytime
              </h2>
              <p>
                Cancel at any time through support@goreflexa.com. Your membership remains active until the end of the
                current 30-day cycle.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                4. Refund Eligibility (7-Day Window)
              </h2>
              <p>
                If unresolved technical issues prevent normal use within the first 7 days of an initial paid cycle,
                contact support@goreflexa.com with your 8-digit User ID and payment details for a full refund.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                5. Processing Timelines
              </h2>
              <p>
                Approved refunds are processed through Razorpay to your original payment method within 5 to 7 business
                days.
              </p>
            </div>
          </div>
        </Container>
      </main>

      <Footer />
    </div>
  );
}
