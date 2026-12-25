"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Bell,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { siteConfig } from "@/config/site";
import { Container } from "@/components/ui/MotionPrimitives";

type MockupTab = "habits" | "honor" | "social";

export function HeroSection() {
  const [activeTab, setActiveTab] = useState<MockupTab>("habits");
  const prefersReducedMotion = useReducedMotion();

  return (
    <section className="relative overflow-hidden bg-[#F5F0E6] border-b border-[#E7E0D5]">
      {/* Subtle architectural Warm Ivory plaster backdrop */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <Image
          src="/images/hero-architecture-bg.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#F5F0E6]/80 via-[#F5F0E6]/65 to-[#F5F0E6]/95" />
      </div>

      <Container className="relative py-16 sm:py-22 lg:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-14 lg:gap-10 items-center">
          {/* Left Column: Editorial Headline & Positioning */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#DCE7DF]/85 border border-[#174F4B]/15 text-[#174F4B] text-xs font-semibold tracking-wide">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{siteConfig.aboutTagline}</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[3.55rem] font-semibold tracking-tight text-[#263746] leading-[1.06]">
              BREAK YOUR LIMITS.{" "}
              <span className="text-[#174F4B] block sm:inline">
                BUILD YOUR LIFE.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#263746]/80 leading-relaxed max-w-xl">
              Goreflexa is a calm, invite-only social and productivity environment
              combining private friends-only sharing, Daily Lifestyle Scheduling,
              habit tracking, and proof-verified Honor Scores—so digital tools serve
              your life instead of consuming it.
            </p>

            {/* Primary Deep Teal & Secondary Cream White CTAs */}
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2.5 px-7 py-4 rounded-full bg-[#174F4B] text-[#FAF7F0] text-sm font-semibold hover:bg-[#1F635D] transition-colors shadow-warm-md"
              >
                <span>Activate Your Account</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/features"
                className="inline-flex items-center gap-2 px-6 py-4 rounded-full bg-[#FFFDF8] text-[#263746] text-sm font-semibold border border-[#E7E0D5] hover:border-[#174F4B]/40 hover:bg-[#FAF7F0] transition-colors shadow-warm-sm"
              >
                <span>Discover Features</span>
              </Link>
            </div>

            {/* Verified Architecture Pillars */}
            <div className="pt-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5 border-t border-[#E7E0D5]">
              <div className="flex items-center gap-2.5 text-xs font-medium text-[#263746]">
                <span className="h-8 w-8 rounded-xl bg-[#DCE7DF]/80 border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>Invite-Only 8-Digit IDs</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs font-medium text-[#263746]">
                <span className="h-8 w-8 rounded-xl bg-[#DCE7DF]/80 border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>6:00 PM Proof Window</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs font-medium text-[#263746]">
                <span className="h-8 w-8 rounded-xl bg-[#DCE7DF]/80 border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>+10 HP Verified Reviews</span>
              </div>
            </div>
          </motion.div>

          {/* Right Column: 3D-Angled Interactive Smartphone & Floating 3D Elements */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 flex justify-center lg:justify-end"
          >
            <div className="relative w-full max-w-[390px] py-4">
              {/* Soft layered sage & warm stone 3D planes behind phone */}
              <div
                className="hidden sm:block absolute -inset-3 rounded-[2.8rem] bg-[#DCE7DF]/70 border border-[#174F4B]/10 -rotate-3 -z-10"
                aria-hidden="true"
              />
              <div
                className="hidden sm:block absolute inset-1 rounded-[2.6rem] bg-[#FAF7F0] border border-[#E7E0D5] rotate-2 -z-10"
                aria-hidden="true"
              />

              {/* Floating 3D Pill — Top Left */}
              <motion.div
                animate={
                  prefersReducedMotion ? undefined : { y: [0, -6, 0] }
                }
                transition={{
                  duration: 5.5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="hidden sm:flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#FFFDF8]/95 backdrop-blur-sm border border-[#E7E0D5] shadow-warm-md absolute -left-8 top-12 z-20"
              >
                <span className="h-7 w-7 rounded-xl bg-[#174F4B] text-[#FAF7F0] flex items-center justify-center">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="leading-tight">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#48565C]">
                    Private Network
                  </p>
                  <p className="text-xs font-mono font-semibold text-[#263746]">
                    ID: 88471029
                  </p>
                </div>
              </motion.div>

              {/* Floating 3D Pill — Bottom Right */}
              <motion.div
                animate={
                  prefersReducedMotion ? undefined : { y: [0, 6, 0] }
                }
                transition={{
                  duration: 6,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: 0.5,
                }}
                className="hidden sm:flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#174F4B] text-[#FAF7F0] border border-[#FAF7F0]/15 shadow-warm-lg absolute -right-6 bottom-12 z-20"
              >
                <ShieldCheck className="h-4 w-4 text-[#DCE7DF]" aria-hidden="true" />
                <div className="leading-tight">
                  <p className="text-[10px] uppercase tracking-wider text-[#DCE7DF]">
                    Honor Verification
                  </p>
                  <p className="text-xs font-semibold">+10 HP Approved</p>
                </div>
              </motion.div>

              {/* 3D Perspective Smartphone Chassis */}
              <div className="rounded-[2.4rem] bg-[#263746] p-3 shadow-warm-lg border border-[#174F4B]/30 lg:[transform:perspective(1200px)_rotateY(-6deg)_rotateX(2deg)] hover:lg:[transform:perspective(1200px)_rotateY(0deg)_rotateX(0deg)] transition-transform duration-500">
                <div className="rounded-[1.85rem] bg-[#FAF7F0] overflow-hidden border border-[#E7E0D5]">
                  {/* Status Bar */}
                  <div className="px-5 pt-3.5 pb-2 bg-[#FFFDF8] border-b border-[#E7E0D5] flex items-center justify-between text-[11px] font-semibold text-[#263746]">
                    <span>9:41</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#DCE7DF] text-[#174F4B] font-mono text-[10px]">
                      ID: 88471029
                    </span>
                    <span className="text-[#48565C]">Preview</span>
                  </div>

                  {/* App Header & Switcher */}
                  <div className="px-4 py-3.5 bg-[#FFFDF8] border-b border-[#E7E0D5] space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#48565C]">
                          {siteConfig.brandName} Space
                        </p>
                        <p className="text-sm font-bold text-[#263746]">
                          {activeTab === "habits" && "My Habits & Alarms"}
                          {activeTab === "honor" && "Honor Score Ledger"}
                          {activeTab === "social" && "Friends-Only Feed"}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#DCE7DF]/80 text-[11px] font-semibold text-[#174F4B]">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Live UI
                      </span>
                    </div>

                    <div
                      className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F5F0E6] border border-[#E7E0D5]"
                      role="tablist"
                      aria-label="Smartphone preview screens"
                    >
                      {(
                        [
                          { id: "habits", label: "My Habits" },
                          { id: "honor", label: "Honor HP" },
                          { id: "social", label: "Social" },
                        ] as const
                      ).map((tab) => {
                        const selected = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => setActiveTab(tab.id)}
                            className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              selected
                                ? "bg-[#174F4B] text-[#FAF7F0] shadow-xs"
                                : "text-[#48565C] hover:text-[#263746]"
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mockup Screen Body */}
                  <div className="p-4 space-y-3 min-h-[330px]">
                    {activeTab === "habits" && (
                      <>
                        <div className="rounded-2xl bg-[#FFFDF8] border border-[#E7E0D5] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#DCE7DF]/80 text-[#174F4B] text-[10px] font-semibold">
                              Daily • Wellness
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#174F4B] bg-[#DCE7DF] px-2.5 py-0.5 rounded-full">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Completed
                            </span>
                          </div>
                          <p className="text-sm font-bold text-[#263746]">
                            Morning Mobility &amp; Breathwork
                          </p>
                          <div className="flex items-center justify-between text-xs text-[#48565C]">
                            <span className="inline-flex items-center gap-1">
                              <Bell className="h-3.5 w-3.5 text-[#174F4B]" aria-hidden="true" />
                              06:30 AM Alarm On
                            </span>
                            <span className="font-mono font-semibold text-[#174F4B]">
                              +10 HP
                            </span>
                          </div>
                        </div>

                        <div className="rounded-2xl bg-[#FFFDF8] border border-[#E7E0D5] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F5F0E6] text-[#263746] text-[10px] font-semibold">
                              Daily • Focus
                            </span>
                            <span className="text-[11px] font-medium text-[#174F4B] bg-[#DCE7DF]/60 px-2.5 py-0.5 rounded-full">
                              Proof: 6 PM
                            </span>
                          </div>
                          <p className="text-sm font-bold text-[#263746]">
                            90-Min Focused Study Block
                          </p>
                          <div className="flex items-center justify-between text-xs text-[#48565C]">
                            <span>08:00 – 09:30</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-[#174F4B]">
                              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                              Submit Proof
                            </span>
                          </div>
                        </div>

                        <div className="rounded-2xl bg-[#174F4B] text-[#FAF7F0] p-3.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#DCE7DF]">
                              Companion Check-In
                            </p>
                            <p className="text-xs font-medium mt-0.5">
                              Rosie: &ldquo;1-hour prep alert set for your evening run.&rdquo;
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-[#FAF7F0]/15 text-[11px] font-semibold shrink-0">
                            Active
                          </span>
                        </div>
                      </>
                    )}

                    {activeTab === "honor" && (
                      <>
                        <div className="rounded-2xl bg-[#174F4B] text-[#FAF7F0] p-4 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-[#DCE7DF] font-medium">
                              Verified Honor Score
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#FAF7F0]/15 text-[10px] font-semibold">
                              Illustrative
                            </span>
                          </div>
                          <div className="text-2xl font-semibold font-display">
                            Honor Points (HP)
                          </div>
                          <p className="text-xs text-[#F5F0E6]/85 leading-relaxed">
                            Earn +10 HP per verified habit submission during the
                            6:00 PM – midnight window.
                          </p>
                        </div>

                        <div className="rounded-2xl bg-[#FFFDF8] border border-[#E7E0D5] p-3.5 space-y-2.5">
                          <p className="text-xs font-semibold text-[#263746]">
                            Recent Proof Verification Log
                          </p>
                          <div className="space-y-2 text-xs">
                            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF7F0] border border-[#E7E0D5]">
                              <span className="font-medium text-[#263746]">
                                Photo Proof • Reading
                              </span>
                              <span className="font-semibold text-[#174F4B]">
                                Approved (+10 HP)
                              </span>
                            </div>
                            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF7F0] border border-[#E7E0D5]">
                              <span className="font-medium text-[#263746]">
                                Reflection • Study Block
                              </span>
                              <span className="font-semibold text-[#48565C]">
                                Pending Review
                              </span>
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {activeTab === "social" && (
                      <>
                        <div className="rounded-2xl bg-[#FFFDF8] border border-[#E7E0D5] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#263746]">
                              24h Friends Notes
                            </span>
                            <span className="text-[10px] font-semibold text-[#174F4B]">
                              Invite-Only
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="p-2.5 rounded-xl bg-[#DCE7DF]/65 border border-[#174F4B]/15">
                              <p className="text-[11px] font-semibold text-[#263746]">
                                Aarav • 58392014
                              </p>
                              <p className="text-[11px] text-[#48565C] mt-0.5">
                                &ldquo;Finished 5 AM swim session.&rdquo;
                              </p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-[#FAF7F0] border border-[#E7E0D5]">
                              <p className="text-[11px] font-semibold text-[#263746]">
                                Meera • 84920194
                              </p>
                              <p className="text-[11px] text-[#48565C] mt-0.5">
                                &ldquo;Reading Huddle at 8 PM.&rdquo;
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="rounded-2xl bg-[#FFFDF8] border border-[#E7E0D5] p-3.5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#263746]">
                              Friends-Only Huddle
                            </span>
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#DCE7DF] text-[#174F4B]">
                              Code: 49201834
                            </span>
                          </div>
                          <p className="text-xs text-[#48565C] leading-relaxed">
                            Direct Messages, 24h Notes, and 1-on-1 WebRTC voice or
                            video check-ins restricted strictly to accepted friends.
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </Container>
    </section>
  );
}
