import React from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Container } from "@/components/ui/Container";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms and Conditions – GoReflexa",
  description:
    "Terms and Conditions governing the use of the GoReflexa habit accountability software.",
};

export default function TermsPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#0B0B0C] text-white">
      <Navbar />

      <main className="flex-1 py-16 sm:py-24">
        <Container size="narrow">
          <div className="bg-[#141416] rounded-3xl p-8 sm:p-12 border border-[#2C2D31] space-y-8">
            <div className="border-b border-[#2C2D31] pb-6 space-y-2">
              <span className="text-xs uppercase tracking-widest text-[#E5A3A9] font-bold">
                User Agreement
              </span>
              <h1 className="text-3xl font-serif font-extrabold text-white">
                Terms and Conditions
              </h1>
              <p className="text-xs text-[#8A8D93]">
                Last Revised: November 2026 &bull; GoReflexa Platform
              </p>
            </div>

            <div className="space-y-6 text-xs sm:text-sm text-[#A5A8AE] leading-relaxed">
              <h2 className="text-base font-serif font-bold text-white">
                1. Acceptance of Terms
              </h2>
              <p>
                By accessing or using GoReflexa, you agree to be bound by these Terms and Conditions. If you do not
                agree, please discontinue use of the platform.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                2. User Accounts &amp; 8-Digit Numeric IDs
              </h2>
              <p>
                Each verified account receives a permanent 8-digit numeric User ID. You are responsible for safeguarding
                your credentials and all activity performed under your account.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                3. Habit Proof Submissions &amp; Community Standards
              </h2>
              <p>
                You agree not to upload unlawful, abusive, or infringing content in habit proofs, Social Feed posts,
                Notes, Direct Messages, or Huddles. Moderators may reject non-compliant proofs or suspend violating
                accounts.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                4. Membership Billing
              </h2>
              <p>
                Optional paid memberships are billed transparently in Indian Rupees (INR) via Razorpay and renew every
                30 days unless canceled prior to renewal.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                5. Software Availability
              </h2>
              <p>
                Features such as Web Push notifications and WebRTC calling depend on browser capabilities, HTTPS
                configuration, and network conditions.
              </p>
            </div>
          </div>
        </Container>
      </main>

      <Footer />
    </div>
  );
}
