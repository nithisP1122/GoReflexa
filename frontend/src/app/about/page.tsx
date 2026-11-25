'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React from 'react';
import Link from 'next/link';
import { ArrowRight, Target, ShieldCheck, Trophy, Sparkles, CheckCircle2 } from 'lucide-react';
import { Footer } from '../../components/Footer';

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col justify-between font-sans">
      {/* Header */}
      <header className="sticky top-0 z-40 w-full border-b border-[#2C2D31] bg-[#0B0B0C]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo linkHref="/" size="md" hideTextOnMobile />

          <nav className="hidden md:flex items-center space-x-6 text-sm font-medium text-[#8A8D93]">
            <Link href="/" className="hover:text-[#A63D46] transition">Home</Link>
            <Link href="/#features" className="hover:text-[#A63D46] transition">Features</Link>
            <Link href="/#plans" className="hover:text-[#A63D46] transition">Plans</Link>
            <Link href="/contact" className="hover:text-[#A63D46] transition">Contact</Link>
          </nav>

          <div className="flex items-center space-x-3">
            <Link
              href="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-[#8A8D93] hover:text-[#A63D46] transition"
            >
              Log In
            </Link>
            <Link
              href="/register"
              className="flex items-center space-x-1.5 rounded-xl bg-[#A63D46] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#8A3038] transition"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 py-12 md:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-16">
          {/* Mission Hero */}
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <span className="inline-flex items-center space-x-2 rounded-full border border-[#DCE7F7] bg-[#141416] px-3.5 py-1 text-xs font-bold text-[#A63D46]">
              <Sparkles className="h-3.5 w-3.5 text-[#A63D46]" />
              <span>About GoReflexa</span>
            </span>
            <h1 className="text-4xl font-extrabold text-white tracking-tight sm:text-5xl font-serif">
              Building the Future of <span className="italic font-normal text-[#A63D46]">Verifiable Personal Growth</span>
            </h1>
            <p className="text-base text-[#8A8D93] leading-relaxed">
              GoReflexa is a personal growth and productivity platform designed to help individuals build better habits, stay consistent, track progress and achieve their goals through verifiable proof and cognitive reflection.
            </p>
          </div>

          {/* Pillars */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="rounded-3xl border border-[#2C2D31] bg-white p-7 shadow-xs">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#141416] border border-[#2C2D31] text-[#A63D46] mb-5">
                <Target className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold font-serif text-white">Genuine Consistency</h3>
              <p className="mt-2 text-xs text-[#8A8D93] leading-relaxed">
                Eliminating hollow checkbox ticking by pairing habit completions with photo evidence, written reflections, and video confirmations.
              </p>
            </div>

            <div className="rounded-3xl border border-[#2C2D31] bg-white p-7 shadow-xs">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#141416] border border-[#2C2D31] text-[#A63D46] mb-5">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold font-serif text-white">Verifiable Proof</h3>
              <p className="mt-2 text-xs text-[#8A8D93] leading-relaxed">
                Empowering individuals and squad members with tangible proof records to maintain unwavering integrity in their commitments.
              </p>
            </div>

            <div className="rounded-3xl border border-[#2C2D31] bg-white p-7 shadow-xs">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#141416] border border-[#2C2D31] text-[#D9822B] mb-5">
                <Trophy className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold font-serif text-white">Gamified Progression</h3>
              <p className="mt-2 text-xs text-[#8A8D93] leading-relaxed">
                Transforming disciplined effort into rewarding milestones with XP multipliers, prestigious honor titles, and milestone achievements.
              </p>
            </div>
          </div>

          {/* Core Philosophy Section */}
          <div className="rounded-3xl border border-[#2C2D31] bg-white p-8 sm:p-12 shadow-xs space-y-6">
            <h2 className="text-2xl font-bold font-serif text-white">Our Founding Philosophy</h2>
            <p className="text-sm text-[#8A8D93] leading-relaxed">
              We started GoReflexa after realizing that traditional habit trackers suffered from one fundamental flaw: lack of accountability. When completing a task requires nothing more than tapping an empty circle on a screen, consistency quickly dissolves into complacency.
            </p>
            <p className="text-sm text-[#8A8D93] leading-relaxed">
              By requiring multi-modal verification (a photo of your workout, a note summarizing your study session, or a video of your practice), GoReflexa establishes a psychological anchor that reinforces self-discipline and cements positive behavioral habits for life.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
