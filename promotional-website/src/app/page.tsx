import React from "react";
import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { Features } from "@/components/Features";
import { HowItWorks } from "@/components/HowItWorks";
import { Pricing } from "@/components/Pricing";
import { EarlyAccessForm } from "@/components/EarlyAccessForm";
import { FAQ } from "@/components/FAQ";
import { Footer } from "@/components/Footer";
import { siteConfig } from "@/config/site";

export default function Home() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": siteConfig.name,
        "applicationCategory": "ProductivityApplication",
        "operatingSystem": "Web, Android",
        "offers": {
          "@type": "Offer",
          "price": "99",
          "priceCurrency": "INR",
          "availability": "https://schema.org/InStock",
        },
        "description": siteConfig.description,
        "url": siteConfig.url,
      },
      {
        "@type": "Organization",
        "name": siteConfig.name,
        "url": siteConfig.url,
        "logo": `${siteConfig.url}/favicon.ico`,
        "sameAs": [
          siteConfig.socials.twitter,
          siteConfig.socials.linkedin,
          siteConfig.socials.instagram,
          siteConfig.socials.youtube,
        ],
      },
    ],
  };

  return (
    <>
      {/* Structured Data for SEO */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="flex flex-col min-h-screen bg-[#0B0B0C] text-white">
        <Navbar />
        <main className="flex-1">
          <Hero />
          <Features />
          <HowItWorks />
          <Pricing />
          <EarlyAccessForm />
          <FAQ />
        </main>
        <Footer />
      </div>
    </>
  );
}
