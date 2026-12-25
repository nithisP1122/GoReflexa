import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { Container } from "@/components/ui/MotionPrimitives";
import { FeaturesExplorer } from "@/components/sections/FeaturesExplorer";
import { LifestyleSchedulingSection } from "@/components/sections/LifestyleSchedulingSection";
import { HonorScoreSection } from "@/components/sections/HonorScoreSection";
import { DownloadSection } from "@/components/sections/DownloadSection";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Explore Goreflexa's verified features: Private Social Networking, Daily Lifestyle Scheduling, Habit Tracking, Honor Score and Accountability, AI Personalization, and Meaningful Connections.",
  alternates: { canonical: "/features" },
};

export default function FeaturesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Platform Capabilities"
        title="Built for Private Accountability and Daily Execution"
        description="Inspect every core module inside Goreflexa—clearly separated between capabilities live in the application today and thoughtful AI guidance on our roadmap."
      />

      <section className="py-18 sm:py-22 bg-[#F5F0E6] border-b border-[#E7E0D5]">
        <Container>
          <FeaturesExplorer />
        </Container>
      </section>

      <LifestyleSchedulingSection />
      <HonorScoreSection />
      <DownloadSection />
    </>
  );
}
