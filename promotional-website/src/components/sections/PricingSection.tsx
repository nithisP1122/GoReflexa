import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, PauseCircle } from "lucide-react";
import {
  accountStatuses,
  activationExplanation,
  activationSummaryStatement,
} from "@/config/payment";
import { PricingCard } from "@/components/ui/PricingCard";
import { Container, Reveal } from "@/components/ui/MotionPrimitives";
import { SectionHeading } from "@/components/ui/SectionHeading";

export function PricingSection() {
  return (
    <section
      id="pricing"
      className="py-22 sm:py-28 bg-[#F5F0E6] border-b border-[#E7E0D5]"
    >
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Account Activation"
            title="One Account. One Price. Full Access."
            description={activationExplanation}
          />
        </Reveal>

        {/* Single Prominent Pricing Card */}
        <Reveal delay={0.05} className="mt-12 max-w-4xl mx-auto">
          <PricingCard />
        </Reveal>

        {/* Account Status System: ACTIVE vs PAUSED */}
        <Reveal delay={0.1} className="mt-10 max-w-4xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#263746]">
              Account Status System
            </h3>
            <span className="text-xs text-[#48565C]">
              Simple two-state activation model
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {accountStatuses.map((item) => {
              const isActive = item.status === "ACTIVE";
              return (
                <div
                  key={item.status}
                  className="rounded-3xl p-6 border bg-[#FFFDF8] border-[#E7E0D5] shadow-warm-sm"
                >
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2.5">
                      {isActive ? (
                        <CheckCircle2
                          className="h-5 w-5 text-[#174F4B]"
                          aria-hidden="true"
                        />
                      ) : (
                        <PauseCircle
                          className="h-5 w-5 text-[#48565C]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="text-base font-bold text-[#263746] font-mono">
                        {item.label}
                      </span>
                    </div>
                    <span
                      className={`px-3 py-0.5 rounded-full text-[11px] font-semibold border ${
                        isActive
                          ? "bg-[#DCE7DF] text-[#174F4B] border-[#174F4B]/15"
                          : "bg-[#FAF7F0] text-[#48565C] border-[#E7E0D5]"
                      }`}
                    >
                      {isActive ? "Payment Verified" : "Activation Suspended"}
                    </span>
                  </div>

                  <p className="text-xs font-medium text-[#48565C] mb-3">
                    {item.summary}
                  </p>

                  <ul className="space-y-2 text-xs sm:text-sm text-[#263746]">
                    {item.rules.map((rule) => (
                      <li key={rule} className="flex items-start gap-2">
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-[#174F4B] shrink-0 mt-2"
                          aria-hidden="true"
                        />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </Reveal>

        <div className="mt-10 max-w-4xl mx-auto text-center space-y-3">
          <p className="text-sm font-medium text-[#263746]">
            {activationSummaryStatement}
          </p>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#174F4B] hover:underline"
          >
            <span>Review activation details &amp; payment readiness</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </Container>
    </section>
  );
}
