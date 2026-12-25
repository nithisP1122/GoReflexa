import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bell, Camera, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { howItWorksSteps } from "@/data/goreflexa";
import { PageHeader } from "@/components/ui/PageHeader";
import { Container } from "@/components/ui/MotionPrimitives";
import { DownloadSection } from "@/components/sections/DownloadSection";

export const metadata: Metadata = {
  title: "How It Works",
  description:
    "See how Goreflexa works in 5 clear steps: create your 8-digit ID profile, connect with known friends, schedule habits, verify proof at 6:00 PM, and grow your Honor Score.",
  alternates: { canonical: "/how-it-works" },
};

const dailyCadence = [
  {
    icon: Clock,
    time: "Morning / Scheduled Start",
    title: "Routine Execution",
    detail:
      "Habit occurrences appear cleanly in My Habits across daily, weekly, and monthly schedules.",
  },
  {
    icon: Bell,
    time: "1 Hour Before",
    title: "Preparation & Alarm Alert",
    detail:
      "Built-in Habit Alarms and Web Push notifications prompt you before scheduled start windows.",
  },
  {
    icon: Camera,
    time: "6:00 PM – Midnight",
    title: "Daily Proof Window",
    detail:
      "Submit photo, short video, or written reflection proof directly on the scheduled routine card.",
  },
  {
    icon: ShieldCheck,
    time: "Upon Review",
    title: "Verification & +10 HP",
    detail:
      "Transparent review updates status to Approved (+10 Honor Points) or provides feedback.",
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHeader
        eyebrow="Step-by-Step Guide"
        title="How Goreflexa Works"
        description="A calm, five-step cycle connecting your daily schedule, trusted friends, and honest verification."
      />

      <section className="py-18 sm:py-22 bg-[#F5F0E6] border-b border-[#E7E0D5]">
        <Container>
          <div className="max-w-4xl mx-auto space-y-6">
            {howItWorksSteps.map((step) => (
              <div
                key={step.stepNumber}
                className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-start shadow-warm-sm"
              >
                <div className="h-12 w-12 rounded-2xl bg-[#174F4B] text-[#FAF7F0] font-mono text-sm font-bold flex items-center justify-center shrink-0">
                  {step.stepNumber}
                </div>
                <div className="space-y-2.5 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xl sm:text-2xl font-semibold text-[#263746]">
                      {step.title}
                    </h2>
                    <span className="px-3 py-1 rounded-full bg-[#DCE7DF]/80 border border-[#174F4B]/15 text-xs font-semibold text-[#174F4B]">
                      {step.platformDetail}
                    </span>
                  </div>
                  <p className="text-sm sm:text-base font-medium text-[#263746]">
                    {step.summary}
                  </p>
                  <p className="text-sm text-[#48565C] leading-relaxed">
                    {step.details}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-18 sm:py-22 bg-[#FAF7F0] border-b border-[#E7E0D5]">
        <Container>
          <div className="max-w-2xl mb-10 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#174F4B]">
              Inside a Typical Day
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#263746]">
              From Scheduled Habit to Verified Honor Points
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {dailyCadence.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 space-y-3 shadow-warm-sm"
                >
                  <span className="h-10 w-10 rounded-2xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="text-xs font-mono font-semibold text-[#174F4B]">
                    {item.time}
                  </p>
                  <h3 className="text-lg font-semibold text-[#263746]">{item.title}</h3>
                  <p className="text-sm text-[#48565C] leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 shadow-warm-sm">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-[#174F4B] shrink-0" aria-hidden="true" />
              <p className="text-sm font-medium text-[#263746]">
                Want to review privacy safeguards or how Honor Points are audited?
              </p>
            </div>
            <Link
              href="/faq"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#174F4B] hover:underline"
            >
              <span>Read FAQ</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </Container>
      </section>

      <DownloadSection />
    </>
  );
}
