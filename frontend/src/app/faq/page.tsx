'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React, { useState } from 'react';
import Link from 'next/link';
import { HelpCircle, ChevronDown, ArrowRight, Sparkles } from 'lucide-react';
import { Footer } from '../../components/Footer';

interface FAQItem {
  question: string;
  answer: string;
}

const faqs: FAQItem[] = [
  {
    question: 'How does GoReflexa differ from traditional habit trackers?',
    answer:
      'Unlike generic habit apps where users simply check an empty box, GoReflexa introduces verifiable multi-modal proof (photos, written reflections, or videos). This ensures true personal accountability and prevents mindless checkbox clicking.',
  },
  {
    question: 'How do I submit proof for my completed habit?',
    answer:
      'After creating your habit using the two-step builder, navigate to your Habit dashboard or click "Submit Proof & Complete". You can choose from Photo Proof, Reflection Note, or Video Proof to verify your session.',
  },
  {
    question: 'How does the XP and Honor Level system work?',
    answer:
      'Every verified completion awards XP points based on habit consistency. Maintaining consecutive daily streaks earns streak multipliers. As you earn XP, you ascend through Honor Ranks from Novice up to Level 5+ Grandmaster.',
  },
  {
    question: 'Can I track habits with friends or in squads?',
    answer:
      'Yes! Through the Friends and Squads portal, you can search registered users by name, username, or unique user ID, send friend requests, form squads, and compare discipline streaks on leaderboards.',
  },
  {
    question: 'Can I register and explore the platform without making a payment?',
    answer:
      'Yes! Registration is completely free without requiring any payment. You can create your account, configure your profile, set up habits, and explore the application directly.',
  },
  {
    question: 'How do I cancel my subscription or request assistance?',
    answer:
      'You can manage your subscription settings from your account settings at any time, or email our dedicated support team directly at support@goreflexa.com.',
  },
];

export default function FAQPage() {
  const [openIndices, setOpenIndices] = useState<number[]>([0, 1]);

  const toggleFAQ = (index: number) => {
    if (openIndices.includes(index)) {
      setOpenIndices(openIndices.filter((i) => i !== index));
    } else {
      setOpenIndices([...openIndices, index]);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#263746] flex flex-col justify-between font-sans">
      {/* Header */}
      <header className="sticky top-0 z-40 w-full border-b border-[#E3DDD0] bg-[#F5F0E6]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo linkHref="/" size="md" hideTextOnMobile />

          <nav className="hidden md:flex items-center space-x-6 text-sm font-medium text-[#48565C]">
            <Link href="/" className="hover:text-[#174F4B] transition">Home</Link>
            <Link href="/about" className="hover:text-[#174F4B] transition">About</Link>
            <Link href="/#plans" className="hover:text-[#174F4B] transition">Plans</Link>
            <Link href="/contact" className="hover:text-[#174F4B] transition">Contact</Link>
          </nav>

          <div className="flex items-center space-x-3">
            <Link
              href="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-[#48565C] hover:text-[#174F4B] transition"
            >
              Log In
            </Link>
            <Link
              href="/register"
              className="flex items-center space-x-1.5 rounded-xl bg-[#174F4B] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#1F635D] transition"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 py-12 md:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="inline-flex items-center space-x-2 rounded-full border border-[#DCE7F7] bg-[#FAF7F0] px-3.5 py-1 text-xs font-bold text-[#174F4B]">
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Frequently Asked Questions</span>
            </span>
            <h1 className="text-3xl font-extrabold font-serif text-[#263746] tracking-tight sm:text-4xl">
              Everything You Need to Know About GoReflexa
            </h1>
            <p className="text-sm text-[#48565C]">
              Common questions answered about habits, verification proofs, XP leveling, and account management.
            </p>
          </div>

          <div className="space-y-4">
            {faqs.map((faq, index) => {
              const isOpen = openIndices.includes(index);
              return (
                <div
                  key={index}
                  className="rounded-2xl border border-[#E3DDD0] bg-white overflow-hidden shadow-xs transition"
                >
                  <button
                    onClick={() => toggleFAQ(index)}
                    className="w-full flex items-center justify-between p-5 text-left text-sm font-bold text-[#263746] hover:bg-[#FAF7F0] transition"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-[#48565C] transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#174F4B]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-xs text-[#48565C] leading-relaxed border-t border-[#E3DDD0] pt-3">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Still have questions card */}
          <div className="rounded-3xl border border-[#DCE7F7] bg-[#FAF7F0] p-8 text-center space-y-3">
            <h3 className="text-lg font-bold font-serif text-[#263746]">Still Have Questions?</h3>
            <p className="text-xs text-[#48565C] max-w-md mx-auto">
              Our support team is ready to answer any questions about our habit platform or assist with your account.
            </p>
            <div className="pt-2">
              <Link
                href="/contact"
                className="inline-flex items-center space-x-1.5 rounded-xl bg-[#174F4B] px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#1F635D] transition"
              >
                <span>Contact Support</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
