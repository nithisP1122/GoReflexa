import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { howItWorksSteps } from "@/data/goreflexa";
import { Container, Reveal } from "@/components/ui/MotionPrimitives";
import { SectionHeading } from "@/components/ui/SectionHeading";

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="py-22 sm:py-28 bg-[#FAF7F0] border-b border-[#E7E0D5]"
    >
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="How It Works"
            title="Five Clear Steps From Setup to Verified Consistency"
            description="No complicated setup rituals. Create your private identity, connect with real friends, organize daily routines, prove follow-through, and grow your Honor Score."
          />
        </Reveal>

        <div className="relative mt-14">
          {/* Subtle Warm Stone horizontal connector on desktop */}
          <div
            className="hidden lg:block absolute top-11 left-12 right-12 h-px bg-[#E7E0D5]"
            aria-hidden="true"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5 relative">
            {howItWorksSteps.map((step, index) => (
              <Reveal key={step.stepNumber} delay={index * 0.05}>
                <div className="h-full rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 flex flex-col justify-between space-y-5 hover:border-[#174F4B]/35 hover:-translate-y-1 transition-all duration-300 shadow-warm-sm">
                  <div className="space-y-3.5">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#174F4B] text-[#FAF7F0] font-mono text-xs font-bold shadow-warm-sm">
                      {step.stepNumber}
                    </span>
                    <h3 className="text-lg font-semibold text-[#263746] leading-snug">
                      {step.title}
                    </h3>
                    <p className="text-sm text-[#48565C] leading-relaxed">
                      {step.summary}
                    </p>
                  </div>

                  <p className="pt-3.5 border-t border-[#E7E0D5] text-[11px] font-semibold text-[#174F4B]">
                    {step.platformDetail}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>

        <div className="mt-14 text-center">
          <Link
            href="/how-it-works"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#174F4B] text-[#FAF7F0] text-sm font-semibold hover:bg-[#1F635D] transition-colors shadow-warm-sm"
          >
            <span>See the Full Walkthrough</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </Container>
    </section>
  );
}
