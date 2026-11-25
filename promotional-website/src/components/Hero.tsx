"use client";

import React, { useState } from "react";
import { Container } from "./ui/Container";
import {
  ArrowRight,
  Award,
  ChevronDown,
  CheckCircle2,
} from "lucide-react";

export function Hero() {
  const [activeCompanion, setActiveCompanion] = useState<"rosie" | "leo">("rosie");

  return (
    <section
      id="hero"
      className="relative pt-10 sm:pt-14 lg:pt-18 pb-16 sm:pb-24 lg:pb-28 overflow-hidden bg-[#0B0B0C]"
    >
      <Container size="wide">
        <div className="flex flex-col items-center text-center max-w-4xl mx-auto space-y-6">
          {/* Top Pill Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#141416] border border-[#2C2D31] text-white text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-[#A63D46]" />
            <span>GoReflexa — Friends-Only Habit &amp; Accountability Platform</span>
            <span className="bg-[#A63D46] text-white px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase">
              Live
            </span>
          </div>

          {/* Main Headline */}
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-serif font-extrabold text-white leading-[1.15] tracking-tight">
            Build Better Habits. Stay Connected.{" "}
            <span className="italic font-normal block sm:inline text-[#A63D46]">
              Become Your Best Self.
            </span>
          </h1>

          {/* Supporting Description */}
          <p className="text-base sm:text-lg lg:text-xl text-[#A5A8AE] leading-relaxed max-w-3xl font-medium">
            Track daily, weekly, and monthly habits with built-in alarms, share 24-hour Notes and updates strictly with
            accepted friends, coordinate in Huddles, and connect via Direct Messages and Audio &amp; Video calls.
          </p>

          {/* Action CTAs */}
          <div className="flex flex-col sm:flex-row items-center gap-4 pt-2 w-full sm:w-auto">
            <a
              href="/download"
              data-testid="promo-hero-primary-cta"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-2xl bg-[#A63D46] text-white text-sm font-bold hover:bg-[#8F333B] transition group"
            >
              Download GoReflexa
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </a>
            <a
              href="#features"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-2xl bg-[#141416] border border-[#2C2D31] text-sm font-bold text-white hover:border-[#A63D46] hover:bg-[#1A1A1D] transition"
            >
              Explore Features
              <ChevronDown className="h-4 w-4 text-[#8A8D93]" />
            </a>
          </div>

          {/* Feature Highlights Pills */}
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-4 text-xs font-semibold text-[#A5A8AE]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#A63D46]" />
              My Habits &amp; Integrated Alarms
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#A63D46]" />
              Friends-Only Feed &amp; 24h Notes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#A63D46]" />
              DMs, Huddles &amp; Audio/Video Calls
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#A63D46]" />
              Exact 8-Digit User &amp; Huddle IDs
            </span>
          </div>
        </div>

        {/* Authentic Product Preview Container */}
        <div className="mt-12 sm:mt-16 relative max-w-6xl mx-auto">
          <div className="bg-[#141416] rounded-3xl p-3 sm:p-5 border border-[#2C2D31] overflow-hidden relative">
            {/* Browser Top Chrome */}
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#2C2D31] px-2 text-xs text-[#8A8D93]">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-[#A63D46]" />
                <span className="w-3 h-3 rounded-full bg-[#2C2D31]" />
                <span className="w-3 h-3 rounded-full bg-[#2C2D31]" />
                <span className="ml-3 font-mono text-[11px] text-[#A5A8AE] hidden sm:inline">
                  https://app.goreflexa.com/habits
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#1A1A1D] text-white text-[10px] font-bold border border-[#2C2D31]">
                  GoReflexa Workspace
                </span>
              </div>
            </div>

            {/* Real Application Screenshot */}
            <div className="relative rounded-2xl overflow-hidden bg-[#0B0B0C] border border-[#2C2D31]">
              <img
                src="/images/screenshots/daily_habits_compact_desktop.png"
                alt="GoReflexa Habit Tracking Dashboard"
                className="w-full h-auto object-cover object-top max-h-[580px] rounded-2xl"
              />
            </div>
          </div>

          {/* Floating Companion Callout Card */}
          <div className="absolute -bottom-6 -left-4 sm:left-6 bg-[#141416] rounded-3xl p-4 sm:p-5 border border-[#2C2D31] max-w-xs sm:max-w-sm hidden md:flex items-center gap-4 z-20">
            <div className="h-16 w-16 rounded-2xl bg-[#1A1A1D] p-1.5 shrink-0 flex items-center justify-center border border-[#2C2D31]">
              <img
                src={
                  activeCompanion === "rosie"
                    ? "/images/avatars/girl-companion.png"
                    : "/images/avatars/boy-companion.png"
                }
                alt="GoReflexa Companion"
                className="max-h-full object-contain"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-serif font-black text-white">
                  {activeCompanion === "rosie" ? "Rosie" : "Leo"}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setActiveCompanion(activeCompanion === "rosie" ? "leo" : "rosie")
                  }
                  className="text-[10px] font-bold text-[#E5A3A9] hover:text-white transition cursor-pointer"
                >
                  Switch &rarr;
                </button>
              </div>
              <p className="text-[11px] text-[#A5A8AE] leading-snug">
                {activeCompanion === "rosie"
                  ? "“Hi! I'm Rosie — let's stay consistent with your daily routines today.”"
                  : "“Hey there! Leo here — ready to lock in your habits and proof check-ins.”"}
              </p>
            </div>
          </div>

          {/* Floating Achievement Card */}
          <div className="absolute -top-6 -right-4 sm:right-6 bg-[#141416] rounded-2xl px-4 py-3 border border-[#2C2D31] hidden md:flex items-center gap-3 z-20">
            <div className="h-10 w-10 rounded-xl bg-[#A63D46] text-white flex items-center justify-center shrink-0">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-white block">
                Proof Approved: +10 Honor Points
              </span>
              <span className="text-[10px] text-[#8A8D93] block">
                Verified by GoReflexa Review
              </span>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
