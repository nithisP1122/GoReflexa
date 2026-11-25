import React from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Container } from "@/components/ui/Container";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy – GoReflexa",
  description:
    "Learn how GoReflexa protects your personal habit data, proof media, and friends-only communication.",
};

export default function PrivacyPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#0B0B0C] text-white">
      <Navbar />

      <main className="flex-1 py-16 sm:py-24">
        <Container size="narrow">
          <div className="bg-[#141416] rounded-3xl p-8 sm:p-12 border border-[#2C2D31] space-y-8">
            <div className="border-b border-[#2C2D31] pb-6 space-y-2">
              <span className="text-xs uppercase tracking-widest text-[#E5A3A9] font-bold">
                Data Protection &amp; Confidentiality
              </span>
              <h1 className="text-3xl font-serif font-extrabold text-white">
                Privacy Policy
              </h1>
              <p className="text-xs text-[#8A8D93]">
                Last Revised: November 2026 &bull; GoReflexa Platform
              </p>
            </div>

            <div className="space-y-6 text-xs sm:text-sm text-[#A5A8AE] leading-relaxed">
              <h2 className="text-base font-serif font-bold text-white">
                1. Information We Collect
              </h2>
              <p>
                When you create an account, we collect your name, username, email address, and optional profile details.
                When you use GoReflexa, we store your habit schedules, alarms, proof uploads, Notes, Direct Messages,
                and Huddle activity securely.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                2. Habit Proof Media &amp; Cloud Storage
              </h2>
              <p>
                Proof media uploaded during the daily 6:00 PM window is stored securely in cloud storage and is
                accessible only to you and authorized platform moderators for habit verification. We never sell or
                monetize your personal media.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                3. Friends-Only Privacy by Default
              </h2>
              <p>
                GoReflexa enforces friends-only visibility across Social Feed posts, 24-hour Notes, Direct Messages,
                Huddles, and audio/video calling. Friends connect strictly using exact 8-digit numeric User IDs.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                4. Messaging &amp; Communications
              </h2>
              <p>
                Direct Messages and Huddles between accepted friends are stored securely and are never scanned for
                third-party advertising. Clear Chat and Delete Chat controls manage your personal conversation view.
              </p>

              <h2 className="text-base font-serif font-bold text-white">
                5. Data Retention &amp; Account Deletion
              </h2>
              <p>
                You may request export or deletion of your account and associated data at any time by emailing
                privacy@goreflexa.com.
              </p>
            </div>
          </div>
        </Container>
      </main>

      <Footer />
    </div>
  );
}
