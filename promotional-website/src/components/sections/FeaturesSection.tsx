import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { featureCategories } from "@/data/goreflexa";
import { FeatureCard } from "@/components/ui/FeatureCard";
import { Container, Reveal } from "@/components/ui/MotionPrimitives";
import { SectionHeading } from "@/components/ui/SectionHeading";

export function FeaturesSection() {
  return (
    <section
      id="features"
      className="py-22 sm:py-28 bg-[#F5F0E6] border-b border-[#E7E0D5]"
    >
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Six Core Pillars"
            title="Thoughtfully Engineered for Privacy, Structure and Progress"
            description="Every module inside Goreflexa prioritizes calm execution and verified accountability—with clear distinction between live capabilities and our active roadmap."
          />
        </Reveal>

        <div className="mt-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featureCategories.map((feature, index) => (
            <Reveal key={feature.id} delay={index * 0.05}>
              <FeatureCard feature={feature} index={index} />
            </Reveal>
          ))}
        </div>

        <div className="mt-14 text-center">
          <Link
            href="/features"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#DCE7DF] text-[#174F4B] border border-[#174F4B]/15 text-sm font-semibold hover:bg-[#174F4B] hover:text-[#FAF7F0] transition-colors shadow-warm-sm"
          >
            <span>Explore Detailed Feature Breakdown</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </Container>
    </section>
  );
}
