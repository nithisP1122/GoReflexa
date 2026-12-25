import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  PauseCircle,
  ShieldCheck,
} from "lucide-react";
import {
  accountStatuses,
  activationExplanation,
  activationSummaryStatement,
  paymentConfig,
} from "@/config/payment";
import { PageHeader } from "@/components/ui/PageHeader";
import { PricingCard } from "@/components/ui/PricingCard";
import { Container } from "@/components/ui/MotionPrimitives";
import { DownloadSection } from "@/components/sections/DownloadSection";

export const metadata: Metadata = {
  title: "Pricing & Account Activation",
  description:
    "Goreflexa follows a single account activation model: ₹99 per month for the first two months, then ₹199 per month. Simple ACTIVE and PAUSED account statuses with full feature access.",
  alternates: { canonical: "/pricing" },
};

const activationLifecycle = [
  {
    step: "01",
    title: "Create Your Account",
    detail:
      "Register with email OTP verification and receive your permanent 8-digit numeric User ID.",
  },
  {
    step: "02",
    title: "Complete Activation Payment",
    detail: `Activate at ${paymentConfig.currencySymbol}${paymentConfig.introductoryMonthlyAmount}/month for the first ${paymentConfig.introductoryDurationMonths} months, then ${paymentConfig.currencySymbol}${paymentConfig.standardMonthlyAmount}/month.`,
  },
  {
    step: "03",
    title: "Backend Verification",
    detail:
      "Account status transitions from PAUSED to ACTIVE strictly upon verified backend payment confirmation.",
  },
  {
    step: "04",
    title: "Pause or Reactivate Anytime",
    detail:
      "If payment is not active, your account enters PAUSED status until you complete payment to reactivate.",
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHeader
        eyebrow="Pricing & Account Activation"
        title="One Account. One Price. Full Access."
        description={activationExplanation}
      />

      <section className="py-18 sm:py-22 bg-[#F5F0E6] border-b border-[#E7E0D5]">
        <Container>
          <div className="max-w-4xl mx-auto space-y-10">
            <PricingCard />

            <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 text-center shadow-warm-sm">
              <p className="text-sm sm:text-base font-semibold text-[#263746]">
                {activationSummaryStatement}
              </p>
            </div>
          </div>
        </Container>
      </section>

      {/* Account Status System Breakdown */}
      <section className="py-18 sm:py-22 bg-[#FAF7F0] border-b border-[#E7E0D5]">
        <Container>
          <div className="max-w-4xl mx-auto space-y-10">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#174F4B]">
                Account Status System
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#263746]">
                ACTIVE and PAUSED — Clear, Predictable Access
              </h2>
              <p className="text-sm sm:text-base text-[#48565C] leading-relaxed">
                Goreflexa does not split features across confusing packages. Every
                account operates under one straightforward status system.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {accountStatuses.map((statusObj) => {
                const isActive = statusObj.status === "ACTIVE";
                return (
                  <article
                    key={statusObj.status}
                    className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-7 space-y-4 shadow-warm-sm"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`h-10 w-10 rounded-2xl flex items-center justify-center border ${
                            isActive
                              ? "bg-[#DCE7DF] border-[#174F4B]/15 text-[#174F4B]"
                              : "bg-[#FAF7F0] border-[#E7E0D5] text-[#48565C]"
                          }`}
                        >
                          {isActive ? (
                            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                          ) : (
                            <PauseCircle className="h-5 w-5" aria-hidden="true" />
                          )}
                        </span>
                        <div>
                          <h3 className="text-lg font-bold font-mono text-[#263746]">
                            {statusObj.label}
                          </h3>
                          <p className="text-xs text-[#48565C]">Account Status</p>
                        </div>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                          isActive
                            ? "bg-[#DCE7DF] text-[#174F4B] border-[#174F4B]/15"
                            : "bg-[#FAF7F0] text-[#48565C] border-[#E7E0D5]"
                        }`}
                      >
                        {isActive ? "Access Enabled" : "Access Suspended"}
                      </span>
                    </div>

                    <p className="text-sm text-[#48565C]">{statusObj.summary}</p>

                    <ul className="space-y-2.5 pt-3 border-t border-[#E7E0D5] text-sm text-[#263746]">
                      {statusObj.rules.map((rule) => (
                        <li key={rule} className="flex items-start gap-2.5">
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-[#174F4B] shrink-0 mt-2"
                            aria-hidden="true"
                          />
                          <span>{rule}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          </div>
        </Container>
      </section>

      {/* Activation Payment Flow Preparation */}
      <section className="py-18 sm:py-22 bg-[#F5F0E6] border-b border-[#E7E0D5]">
        <Container>
          <div className="max-w-4xl mx-auto space-y-8">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#174F4B]">
                Payment Verification Flow
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#263746]">
                How Account Activation Works
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {activationLifecycle.map((item) => (
                <div
                  key={item.step}
                  className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-5 space-y-2.5 shadow-warm-sm"
                >
                  <span className="inline-flex h-8 w-8 rounded-xl bg-[#174F4B] text-[#FAF7F0] font-mono text-xs font-bold items-center justify-center">
                    {item.step}
                  </span>
                  <h3 className="text-base font-semibold text-[#263746]">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#48565C] leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-3xl bg-[#DCE7DF]/70 border border-[#174F4B]/15 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldCheck
                  className="h-5 w-5 text-[#174F4B] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="text-sm text-[#263746]">
                  <p className="font-semibold">Backend-Verified Activation Integrity</p>
                  <p className="text-[#263746]/80 mt-0.5">
                    Account status changes only after verified server-side payment
                    confirmation. Questions before activating?
                  </p>
                </div>
              </div>
              <Link
                href="/contact?subject=activation"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#174F4B] hover:underline shrink-0"
              >
                <span>Contact Support</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Container>
      </section>

      <DownloadSection />
    </>
  );
}
