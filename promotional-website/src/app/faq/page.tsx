import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { faqItems } from "@/data/goreflexa";
import { PageHeader } from "@/components/ui/PageHeader";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { Container } from "@/components/ui/MotionPrimitives";
import { DownloadSection } from "@/components/sections/DownloadSection";

export const metadata: Metadata = {
  title: "FAQ",
  description:
    "Frequently asked questions about Goreflexa privacy, 8-digit User IDs, lifestyle scheduling, Honor Score verification, account activation pricing, and AI guidance.",
  alternates: { canonical: "/faq" },
};

export default function FaqPage() {
  return (
    <>
      <PageHeader
        eyebrow="Frequently Asked Questions"
        title="Everything You Need to Know About Goreflexa"
        description="Transparent answers covering friends-only privacy, 8-digit User IDs, daily lifestyle scheduling, proof verification, Honor Points, account activation, and AI guidance."
      />

      <section className="py-18 sm:py-22 bg-[#F5F0E6] border-b border-[#E7E0D5]">
        <Container>
          <FaqAccordion items={faqItems} enableSearch />

          <div className="max-w-3xl mx-auto mt-12 rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-warm-sm">
            <div>
              <h2 className="text-base font-semibold text-[#263746]">
                Still have a specific question?
              </h2>
              <p className="text-sm text-[#48565C] mt-0.5">
                Reach our team directly via our Contact Us page or support email.
              </p>
            </div>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#174F4B] text-[#FAF7F0] text-sm font-semibold hover:bg-[#1F635D] transition-colors shrink-0"
            >
              <span>Contact Support</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </Container>
      </section>

      <DownloadSection />
    </>
  );
}
