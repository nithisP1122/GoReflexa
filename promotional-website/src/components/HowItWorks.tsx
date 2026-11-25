"use client";

import React from "react";
import { Container } from "./ui/Container";
import {
  UserPlus,
  CalendarCheck,
  MessageSquare,
  Award,
  CheckCircle2,
} from "lucide-react";

export function HowItWorks() {
  const steps = [
    {
      number: "01",
      icon: UserPlus,
      title: "Verify & Get Your 8-Digit ID",
      description:
        "Register with email OTP verification, sign in securely, customize your profile avatar and cover with built-in cropping, and receive your permanent 8-digit numeric User ID.",
      highlight: "Exact 8-digit User ID keeps connections strictly intentional.",
    },
    {
      number: "02",
      icon: CalendarCheck,
      title: "Build Habits & Set Alarms",
      description:
        "Create daily, weekly, or monthly routines inside My Habits and manage custom habit alarms right next to Create Habit — without switching pages.",
      highlight: "Integrated Alarm panel directly inside My Habits.",
    },
    {
      number: "03",
      icon: MessageSquare,
      title: "Connect in Feed, DMs & Huddles",
      description:
        "Share friends-only photos, videos, and 24-hour Notes on Social Feed. Chat in Direct Messages with Clear/Delete Chat controls, join Friends’ Huddles by 8-digit code, or start Audio & Video calls.",
      highlight: "100% friends-only — zero public noise or random strangers.",
    },
    {
      number: "04",
      icon: Award,
      title: "Submit Proof & Earn Honor Points",
      description:
        "Upload photo, video, or reflection proof during the daily 6:00 PM window. Verified completions award +10 Honor Points (HP) and protect your streaks.",
      highlight: "+10 HP Points awarded upon verified habit proof.",
    },
  ];

  return (
    <section id="how-it-works" className="py-20 sm:py-28 bg-[#0B0B0C]">
      <Container size="wide">
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#141416] border border-[#2C2D31] text-[#E5A3A9] text-xs font-bold uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-[#A63D46]" />
            Simple 4-Step Flow
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-extrabold text-white tracking-tight">
            How GoReflexa Works
          </h2>
          <p className="text-sm sm:text-base text-[#A5A8AE] leading-relaxed">
            From your first habit and alarm setup to friends-only Huddles and verified proof check-ins, GoReflexa keeps
            your daily consistency focused and private.
          </p>
        </div>

        {/* 4 Steps Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.number}
                className="bg-[#141416] rounded-3xl p-6 sm:p-7 border border-[#2C2D31] hover:border-[#A63D46] transition flex flex-col justify-between relative group"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="h-12 w-12 rounded-2xl bg-[#1A1A1D] text-[#A63D46] flex items-center justify-center border border-[#2C2D31] group-hover:bg-[#A63D46] group-hover:text-white group-hover:border-[#A63D46] transition">
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="text-2xl font-serif font-black text-[#2C2D31] group-hover:text-[#A63D46] transition">
                      {step.number}
                    </span>
                  </div>

                  <h3 className="text-lg font-serif font-bold text-white mb-2 leading-snug">
                    {step.title}
                  </h3>

                  <p className="text-xs text-[#A5A8AE] leading-relaxed mb-4">
                    {step.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#2C2D31] text-[11px] font-semibold text-[#E5A3A9] flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#A63D46]" />
                  <span>{step.highlight}</span>
                </div>
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
