import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { HeroSection } from "@/components/sections/HeroSection";
import { AboutSection } from "@/components/sections/AboutSection";
import { FeaturesSection } from "@/components/sections/FeaturesSection";
import { LifestyleSchedulingSection } from "@/components/sections/LifestyleSchedulingSection";
import { HonorScoreSection } from "@/components/sections/HonorScoreSection";
import { SocialNetworkingSection } from "@/components/sections/SocialNetworkingSection";
import { AiPersonalizationSection } from "@/components/sections/AiPersonalizationSection";
import { HowItWorksSection } from "@/components/sections/HowItWorksSection";
import { PricingSection } from "@/components/sections/PricingSection";
import { DownloadSection } from "@/components/sections/DownloadSection";
import { FaqSection } from "@/components/sections/FaqSection";

export const metadata: Metadata = {
  title: `${siteConfig.brandName} — ${siteConfig.tagline}`,
  description: siteConfig.description,
  alternates: {
    canonical: "/",
  },
};

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <AboutSection />
      <FeaturesSection />
      <LifestyleSchedulingSection />
      <HonorScoreSection />
      <SocialNetworkingSection />
      <AiPersonalizationSection />
      <HowItWorksSection />
      <PricingSection />
      <DownloadSection />
      <FaqSection />
    </>
  );
}
