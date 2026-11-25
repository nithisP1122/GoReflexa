"use client";

import React, { useState } from "react";
import { Container } from "./ui/Container";
import { featureModules } from "@/config/features";
import {
  Flame,
  Clock,
  ShieldCheck,
  Sparkles,
  Users,
  MessageSquare,
  Award,
  UserCheck,
  PhoneCall,
  Video,
  Bell,
  ShieldAlert,
  Check,
  Info,
} from "lucide-react";

const iconMap: Record<string, React.ElementType> = {
  Flame,
  Clock,
  ShieldCheck,
  Sparkles,
  Users,
  MessageSquare,
  Award,
  UserCheck,
  PhoneCall,
  Video,
  Bell,
  ShieldAlert,
};

export function Features() {
  const [activeCategory, setActiveCategory] = useState<string>("All");

  const categories = [
    "All",
    "Habits & Alarms",
    "Social & Messaging",
    "Calls & Notifications",
    "Platform Operations",
  ];

  const filteredModules = featureModules.filter((m) => {
    if (activeCategory === "All") return true;
    if (activeCategory === "Habits & Alarms") {
      return ["feature-habits", "feature-proofs"].includes(m.id);
    }
    if (activeCategory === "Social & Messaging") {
      return ["feature-social", "feature-messaging", "feature-friends"].includes(m.id);
    }
    if (activeCategory === "Calls & Notifications") {
      return ["feature-calls", "feature-notifications"].includes(m.id);
    }
    if (activeCategory === "Platform Operations") {
      return ["feature-admin"].includes(m.id);
    }
    return true;
  });

  return (
    <section id="features" className="py-20 sm:py-28 bg-[#141416] border-y border-[#2C2D31]">
      <Container size="wide">
        {/* Section Heading */}
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-14">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#1A1A1D] border border-[#2C2D31] text-[#E5A3A9] text-xs font-bold uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-[#A63D46]" />
            Verified Current Features
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-extrabold text-white tracking-tight">
            Built for Real Accountability
          </h2>
          <p className="text-sm sm:text-base text-[#A5A8AE] leading-relaxed">
            Every feature below reflects the actual GoReflexa platform — from friends-only privacy and integrated habit
            alarms to Direct Messages, Huddles, and WebRTC calling.
          </p>

          {/* Category Tabs */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-6">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition border cursor-pointer ${
                  activeCategory === cat
                    ? "bg-[#A63D46] text-white border-[#A63D46]"
                    : "bg-[#0B0B0C] text-[#A5A8AE] border-[#2C2D31] hover:border-[#A63D46] hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Feature Modules Showcase */}
        <div className="space-y-16 lg:space-y-24">
          {filteredModules.map((feature, idx) => {
            const Icon = iconMap[feature.iconName] || Flame;
            const isReversed = idx % 2 === 1;

            return (
              <div
                key={feature.id}
                id={feature.id}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center pt-8 border-t border-[#2C2D31] first:border-0 first:pt-0"
              >
                {/* Content Column */}
                <div
                  className={`lg:col-span-6 space-y-5 ${
                    isReversed ? "lg:order-2" : "lg:order-1"
                  }`}
                >
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="px-3 py-1 rounded-full bg-[#1A1A1D] border border-[#2C2D31] text-[#A5A8AE] text-[11px] font-bold uppercase tracking-wider">
                      {feature.category}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                        feature.statusBadgeVariant === "cherry"
                          ? "bg-[#A63D46] text-white border-[#A63D46]"
                          : "bg-[#1A1A1D] text-[#A5A8AE] border-[#2C2D31]"
                      }`}
                    >
                      {feature.status}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-2xl sm:text-3xl font-serif font-extrabold text-white">
                      {feature.title}
                    </h3>
                    <p className="text-xs sm:text-sm font-semibold text-[#E5A3A9]">
                      {feature.tagline}
                    </p>
                  </div>

                  <p className="text-xs sm:text-sm text-[#A5A8AE] leading-relaxed">
                    {feature.description}
                  </p>

                  {/* Capabilities List */}
                  <div className="space-y-2.5 pt-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-white block">
                      Key Capabilities:
                    </span>
                    <ul className="space-y-2 text-xs text-[#D4D6DC]">
                      {feature.capabilities.map((cap, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <div className="h-4 w-4 rounded-full bg-[#A63D46] text-white flex items-center justify-center shrink-0 mt-0.5">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </div>
                          <span className="leading-snug">{cap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Honest Limitation / Transparency Notice */}
                  {feature.honestLimitation && (
                    <div className="p-3.5 rounded-2xl bg-[#0B0B0C] border border-[#2C2D31] text-xs text-[#A5A8AE] flex items-start gap-2.5">
                      <Info className="h-4 w-4 text-[#A63D46] shrink-0 mt-0.5" />
                      <span className="leading-relaxed">
                        <strong className="text-white">Platform Note: </strong>
                        {feature.honestLimitation}
                      </span>
                    </div>
                  )}
                </div>

                {/* Screenshot & Visual Column */}
                <div
                  className={`lg:col-span-6 ${
                    isReversed ? "lg:order-1" : "lg:order-2"
                  }`}
                >
                  <div className="bg-[#0B0B0C] rounded-3xl p-3 sm:p-5 border border-[#2C2D31] group">
                    <div className="flex items-center justify-between pb-3 px-2 border-b border-[#2C2D31] text-[11px] text-[#8A8D93]">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-xl bg-[#A63D46] text-white flex items-center justify-center">
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="font-semibold text-white">{feature.title}</span>
                      </div>
                      <span className="font-mono text-[10px] text-[#8A8D93]">
                        GoReflexa Preview
                      </span>
                    </div>

                    <div className="relative rounded-2xl overflow-hidden mt-3 bg-[#141416] border border-[#2C2D31]">
                      <img
                        src={feature.screenshotUrl}
                        alt={feature.screenshotAlt}
                        className="w-full h-auto object-cover object-top max-h-[460px] rounded-2xl transition duration-300 group-hover:scale-[1.01]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
