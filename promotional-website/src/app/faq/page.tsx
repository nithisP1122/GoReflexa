import React from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FAQ } from "@/components/FAQ";

export const metadata = {
  title: "Frequently Asked Questions – GoReflexa",
  description:
    "Get detailed answers regarding GoReflexa habits, alarms, friends-only Social Feed Notes, Huddles, notifications, and downloads.",
};

export default function FAQPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#0B0B0C] text-white">
      <Navbar />
      <main className="flex-1 py-12">
        <FAQ />
      </main>
      <Footer />
    </div>
  );
}
