"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Camera, CheckCircle2, Clock, FileText, ShieldCheck, Video } from "lucide-react";
import { Container, Reveal } from "@/components/ui/MotionPrimitives";
import { SectionHeading } from "@/components/ui/SectionHeading";

const verificationStages = [
  {
    step: "01",
    title: "Complete Scheduled Habit",
    status: "Open",
    description:
      "Execute your scheduled activity within the planned window with integrated habit alarms and 1-hour prep notifications.",
    meta: "Tracked in My Habits",
  },
  {
    step: "02",
    title: "6:00 PM Proof Window Opens",
    status: "Ready for Proof",
    description:
      "Proof submission unlocks at 6:00 PM local time and stays open until midnight so every reflection happens intentionally.",
    meta: "6:00 PM – 12:00 AM Local",
  },
  {
    step: "03",
    title: "Submit Photo, Video, or Reflection",
    status: "Pending Review",
    description:
      "Upload authentic photo evidence, a short video clip, or a written reflection note directly from the habit card.",
    meta: "Photo • Video • Reflection",
  },
  {
    step: "04",
    title: "Transparent Verification & +10 HP",
    status: "Approved (+10 HP)",
    description:
      "Backend verification reviews your submission fairly—crediting +10 Honor Points (HP) on approval or returning constructive feedback.",
    meta: "Fair, Transparent Scoring",
  },
] as const;

export function HonorScoreSection() {
  const [selectedStage, setSelectedStage] = useState(3);
  const current = verificationStages[selectedStage];

  return (
    <section
      id="honor-score"
      className="py-22 sm:py-28 bg-[#F5F0E6] border-b border-[#E7E0D5]"
    >
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Honor Score & Verification"
            title="Accountability Backed by Real Proof—Not Empty Taps"
            description="Every Honor Point (HP) is earned through verified task completion during the daily proof window, giving your discipline record genuine weight."
          />
        </Reveal>

        <div className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: 3D Habits & Equilibrium Visual + Stage Selector */}
          <Reveal className="lg:col-span-6 space-y-4">
            <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-5 sm:p-6 shadow-warm-sm grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-5 relative aspect-square rounded-2xl overflow-hidden bg-[#F5F0E6] border border-[#E7E0D5]">
                <Image
                  src="/images/habits-3d-sculpture.jpg"
                  alt="Minimalist 3D sculpture representing daily balance and verified habit consistency"
                  fill
                  sizes="(max-width: 640px) 100vw, 240px"
                  className="object-cover"
                />
              </div>
              <div className="sm:col-span-7 space-y-2.5">
                <span className="inline-flex px-3 py-1 rounded-full bg-[#DCE7DF] text-[#174F4B] text-[11px] font-semibold uppercase tracking-wider">
                  Daily Verification Standard
                </span>
                <h3 className="text-xl font-semibold text-[#263746]">
                  Consistent rhythm built through honest reflection
                </h3>
                <p className="text-xs sm:text-sm text-[#48565C] leading-relaxed">
                  Select a verification stage below to inspect how scheduled tasks
                  turn into verified Honor Points.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {verificationStages.map((stage, index) => {
                const active = selectedStage === index;
                return (
                  <button
                    key={stage.step}
                    type="button"
                    onClick={() => setSelectedStage(index)}
                    className={`w-full text-left rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer ${
                      active
                        ? "bg-[#FFFDF8] border-[#174F4B] shadow-warm-sm"
                        : "bg-[#FAF7F0] border-[#E7E0D5] hover:border-[#174F4B]/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <span
                          className={`h-8 w-8 rounded-xl text-xs font-mono font-bold flex items-center justify-center shrink-0 ${
                            active
                              ? "bg-[#174F4B] text-[#FAF7F0]"
                              : "bg-[#FFFDF8] border border-[#E7E0D5] text-[#263746]"
                          }`}
                        >
                          {stage.step}
                        </span>
                        <div>
                          <h4 className="text-sm sm:text-base font-bold text-[#263746]">
                            {stage.title}
                          </h4>
                          <p className="text-xs text-[#48565C] mt-0.5 leading-relaxed">
                            {stage.description}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 border ${
                          active
                            ? "bg-[#DCE7DF] text-[#174F4B] border-[#174F4B]/20"
                            : "bg-[#FFFDF8] text-[#48565C] border-[#E7E0D5]"
                        }`}
                      >
                        {stage.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </Reveal>

          {/* Right: Illustrative Honor Score Ledger */}
          <Reveal className="lg:col-span-6" delay={0.08}>
            <div className="h-full rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-7 sm:p-9 shadow-warm-md flex flex-col justify-between space-y-6">
              <div className="flex items-center justify-between gap-3 pb-5 border-b border-[#E7E0D5]">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-[#174F4B] text-[#FAF7F0] flex items-center justify-center">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#48565C]">
                      Illustrative Honor Dashboard
                    </p>
                    <h3 className="text-xl font-semibold text-[#263746]">
                      Verification &amp; Score Ledger
                    </h3>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#FAF7F0] border border-[#E7E0D5] text-xs font-mono font-semibold text-[#174F4B]">
                  Stage {current.step}
                </span>
              </div>

              <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#174F4B] uppercase tracking-wider">
                    Selected Journey State
                  </span>
                  <span className="text-xs font-mono text-[#48565C]">
                    {current.meta}
                  </span>
                </div>
                <p className="text-xl font-semibold font-display text-[#263746]">
                  {current.title}
                </p>
                <p className="text-sm text-[#48565C] leading-relaxed">
                  {current.description}
                </p>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#48565C]">
                  Supported Proof Formats
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 text-center space-y-1.5">
                    <Camera className="h-4 w-4 text-[#174F4B] mx-auto" aria-hidden="true" />
                    <p className="text-xs font-semibold text-[#263746]">Photo</p>
                  </div>
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 text-center space-y-1.5">
                    <Video className="h-4 w-4 text-[#174F4B] mx-auto" aria-hidden="true" />
                    <p className="text-xs font-semibold text-[#263746]">Video Clip</p>
                  </div>
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 text-center space-y-1.5">
                    <FileText className="h-4 w-4 text-[#174F4B] mx-auto" aria-hidden="true" />
                    <p className="text-xs font-semibold text-[#263746]">Reflection</p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#DCE7DF]/65 border border-[#174F4B]/15 p-5 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#174F4B]">
                  Transparent Verification Rules
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm text-[#263746]">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#174F4B] shrink-0" aria-hidden="true" />
                    <span>Approved proof credits +10 HP</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#174F4B] shrink-0" aria-hidden="true" />
                    <span>Daily window: 6:00 PM – Midnight</span>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
