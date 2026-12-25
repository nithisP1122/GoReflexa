import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { faqItems } from "@/data/goreflexa";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { Container, Reveal } from "@/components/ui/MotionPrimitives";
import { SectionHeading } from "@/components/ui/SectionHeading";

export function FaqSection() {
  return (
    <section id="faq" className="py-22 sm:py-28 bg-[#F5F0E6]">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Frequently Asked Questions"
            title="Clear Answers About Privacy, Habits & Account Activation"
            description="Everything you need to know about 8-digit User ID connections, daily lifestyle scheduling, proof verification, activation pricing, and AI guidance."
          />
        </Reveal>

        <div className="mt-12">
          <FaqAccordion items={faqItems} />
        </div>

        <div className="mt-12 text-center">
          <Link
            href="/faq"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#174F4B] hover:underline"
          >
            <span>Browse all questions with instant search</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </Container>
    </section>
  );
}
