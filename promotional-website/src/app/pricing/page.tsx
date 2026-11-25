import React from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Pricing } from "@/components/Pricing";

export const metadata = {
  title: "Pricing & Membership Plans – GoReflexa",
  description:
    "Explore GoReflexa's straightforward membership plans. Early access testing is free, and full Pro Membership is configured at ₹99/month.",
};

export default function PricingPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#0B0B0C] text-white">
      <Navbar />
      <main className="flex-1 py-12">
        <Pricing />
      </main>
      <Footer />
    </div>
  );
}
