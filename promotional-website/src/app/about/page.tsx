import React from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Container } from "@/components/ui/Container";
import { ShieldCheck, Sparkles, Target, Users, ArrowRight } from "lucide-react";

export const metadata = {
  title: "About GoReflexa – Mindful Habits & Friends-Only Accountability",
  description:
    "Learn about GoReflexa's mission to bridge fleeting motivation and lasting consistency through verified habit proof and private friends-only accountability.",
};

export default function AboutPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#0B0B0C] text-white">
      <Navbar />

      <main className="flex-1 py-16 sm:py-24">
        <Container size="narrow">
          <div className="space-y-12 bg-[#141416] rounded-3xl p-8 sm:p-12 border border-[#2C2D31]">
            <div className="space-y-3 pb-8 border-b border-[#2C2D31] text-center">
              <span className="text-xs uppercase tracking-widest text-[#E5A3A9] font-bold">
                Our Story &amp; Philosophy
              </span>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-extrabold text-white">
                Why We Built GoReflexa
              </h1>
              <p className="text-sm text-[#A5A8AE] max-w-lg mx-auto leading-relaxed">
                Transforming habit cultivation from isolated willpower into private, friends-only daily accountability.
              </p>
            </div>

            <div className="space-y-6 text-xs sm:text-sm text-[#A5A8AE] leading-relaxed">
              <h2 className="text-xl font-serif font-bold text-white">
                The Problem with Traditional Habit Apps
              </h2>
              <p>
                Almost every productivity app relies on self-reported checkboxes or noisy public social feeds. When
                fatigue strikes in the evening and real consistency is tested, isolated checkboxes fail and public feeds
                distract.
              </p>

              <h2 className="text-xl font-serif font-bold text-white pt-4">
                The GoReflexa Pillar: Proof &amp; Trusted Friends
              </h2>
              <p>
                GoReflexa was built on a clear principle: <strong className="text-white">action requires evidence</strong>.
                With integrated habit alarms inside My Habits, a daily 6:00 PM Proof Window, Honor Points (HP), and
                strictly friends-only Social Feed, 24-hour Notes, Direct Messages, and Huddles, your growth stays genuine
                and distraction-free.
              </p>

              <div className="my-8 p-6 rounded-2xl bg-[#0B0B0C] border border-[#2C2D31] space-y-4">
                <h3 className="font-serif font-bold text-base text-white">
                  Our Four Guiding Principles
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-start gap-2.5">
                    <div className="h-6 w-6 rounded-lg bg-[#A63D46] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Target className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <strong className="text-white block text-xs">Clarity Over Chaos</strong>
                      <span className="text-[11px] text-[#8A8D93]">
                        Scheduled habits and integrated alarms in one unified view.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <div className="h-6 w-6 rounded-lg bg-[#A63D46] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <ShieldCheck className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <strong className="text-white block text-xs">Integrity &amp; Proof</strong>
                      <span className="text-[11px] text-[#8A8D93]">
                        Verified photo, video, and reflection proof earn +10 Honor Points.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <div className="h-6 w-6 rounded-lg bg-[#A63D46] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Users className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <strong className="text-white block text-xs">Friends-Only Privacy</strong>
                      <span className="text-[11px] text-[#8A8D93]">
                        Exact 8-digit User IDs and 8-digit Huddle codes keep your circle intentional.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <div className="h-6 w-6 rounded-lg bg-[#A63D46] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Sparkles className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <strong className="text-white block text-xs">Encouraging Companions</strong>
                      <span className="text-[11px] text-[#8A8D93]">
                        Rosie &amp; Leo celebrate your milestones and keep daily habits welcoming.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-[#2C2D31] flex flex-col sm:flex-row items-center justify-between gap-4">
              <span className="text-xs text-[#A5A8AE]">
                Ready to build lasting habits with trusted friends?
              </span>
              <Link
                href="/download"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#A63D46] text-white text-xs font-bold hover:bg-[#8F333B] transition"
              >
                Download GoReflexa
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </Container>
      </main>

      <Footer />
    </div>
  );
}
