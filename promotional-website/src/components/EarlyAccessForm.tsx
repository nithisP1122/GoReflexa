"use client";

import React, { useState } from "react";
import Link from "next/link";
import confetti from "canvas-confetti";
import { Container } from "./ui/Container";
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Download,
  ShieldCheck,
  ArrowRight,
  Loader2,
} from "lucide-react";

export function EarlyAccessForm() {
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    mobile_number: "",
    country: "India",
    platformPreference: "android",
    interests: [] as string[],
    privacy_consent: true,
    marketing_consent: false,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const interestOptions = [
    "My Habits & Alarms",
    "Habit Proof Verification",
    "Friends-Only Social Feed & Notes",
    "Direct Messages & Huddles",
    "Audio & Video Check-Ins",
    "Honor Points (HP)",
  ];

  const handleInterestToggle = (interest: string) => {
    setFormData((prev) => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter((i) => i !== interest)
        : [...prev.interests, interest],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/early-access", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to submit early access registration.");
      }

      setIsSuccess(true);

      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ["#A63D46", "#FFFFFF", "#8A8D93", "#2C2D31"],
        });
      } catch {}
    } catch (err: any) {
      setErrorMessage(err.message || "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="early-access-form" className="py-20 sm:py-28 bg-[#0B0B0C]">
      <Container size="narrow">
        <div className="bg-[#141416] rounded-3xl p-7 sm:p-10 border border-[#2C2D31] space-y-8">
          {/* Header */}
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1A1A1D] border border-[#2C2D31] text-[#E5A3A9] text-xs font-bold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5 text-[#A63D46]" />
              Early Access Cohort
            </div>
            <h2 className="text-3xl sm:text-4xl font-serif font-extrabold text-white">
              Join GoReflexa Early Access
            </h2>
            <p className="text-xs sm:text-sm text-[#A5A8AE] max-w-lg mx-auto leading-relaxed">
              Get updates on new releases, Android APK builds, and cross-platform enhancements. 100% free with no
              credit card required.
            </p>
          </div>

          {isSuccess ? (
            <div className="p-8 rounded-2xl bg-[#0B0B0C] border border-[#A63D46]/50 text-center space-y-5">
              <div className="h-16 w-16 rounded-full bg-[#A63D46] text-white flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-serif font-bold text-white">
                  Welcome to the Early Access Cohort!
                </h3>
                <p className="text-xs text-[#A5A8AE] max-w-md mx-auto leading-relaxed">
                  We have registered <strong className="text-white">{formData.email}</strong>. You will receive direct
                  onboarding instructions and updates as new builds roll out.
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link
                  href="/download"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#A63D46] hover:bg-[#8F333B] text-white text-xs font-bold transition"
                >
                  <Download className="h-4 w-4" />
                  View Download &amp; APK Instructions
                </Link>
                <button
                  type="button"
                  onClick={() => setIsSuccess(false)}
                  className="px-4 py-3 rounded-xl text-xs font-semibold text-[#A5A8AE] hover:text-white cursor-pointer"
                >
                  Register Another Member
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {errorMessage && (
                <div className="p-4 rounded-xl bg-[#A63D46]/15 border border-[#A63D46]/40 text-xs text-[#E5A3A9] flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#A5A8AE]">
                    Full Name <span className="text-[#A63D46]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Alexander Wright"
                    value={formData.full_name}
                    onChange={(e) =>
                      setFormData({ ...formData, full_name: e.target.value })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs font-medium text-white placeholder-[#8A8D93] focus:outline-none focus:border-[#A63D46]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#A5A8AE]">
                    Email Address <span className="text-[#A63D46]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. alex@example.com"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData({ ...formData, email: e.target.value })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs font-medium text-white placeholder-[#8A8D93] focus:outline-none focus:border-[#A63D46]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#A5A8AE]">
                    Mobile / WhatsApp (Optional)
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. +91 9876543210"
                    value={formData.mobile_number}
                    onChange={(e) =>
                      setFormData({ ...formData, mobile_number: e.target.value })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs font-medium text-white placeholder-[#8A8D93] focus:outline-none focus:border-[#A63D46]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#A5A8AE]">
                    Primary Platform
                  </label>
                  <select
                    value={formData.platformPreference}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        platformPreference: e.target.value,
                      })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs font-medium text-white focus:outline-none focus:border-[#A63D46]"
                  >
                    <option value="android">Android (Signed APK)</option>
                    <option value="ios">iPhone (Safari Home Screen PWA)</option>
                    <option value="web">Web Application (Responsive)</option>
                    <option value="desktop">Windows Desktop PWA</option>
                  </select>
                </div>
              </div>

              {/* Interests checklist */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-[#A5A8AE] block">
                  What Features Matter Most to You?
                </label>
                <div className="flex flex-wrap gap-2">
                  {interestOptions.map((interest) => {
                    const isSelected = formData.interests.includes(interest);
                    return (
                      <button
                        type="button"
                        key={interest}
                        onClick={() => handleInterestToggle(interest)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition border cursor-pointer ${
                          isSelected
                            ? "bg-[#A63D46] text-white border-[#A63D46]"
                            : "bg-[#0B0B0C] text-[#A5A8AE] border-[#2C2D31] hover:border-[#A63D46] hover:text-white"
                        }`}
                      >
                        {isSelected ? "✓ " : "+ "}
                        {interest}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Consent Checkboxes */}
              <div className="space-y-2 pt-2 border-t border-[#2C2D31] text-xs text-[#A5A8AE]">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={formData.privacy_consent}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        privacy_consent: e.target.checked,
                      })
                    }
                    className="mt-0.5 rounded accent-[#A63D46]"
                  />
                  <span>
                    I agree to the{" "}
                    <Link href="/terms" className="text-white underline hover:text-[#E5A3A9]">
                      Terms of Service
                    </Link>{" "}
                    and{" "}
                    <Link href="/privacy" className="text-white underline hover:text-[#E5A3A9]">
                      Privacy Policy
                    </Link>
                    .
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 px-6 rounded-2xl bg-[#A63D46] text-white hover:bg-[#8F333B] transition font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Enrolling in Early Access...
                  </>
                ) : (
                  <>
                    Join Early Access Cohort
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-[#8A8D93] pt-2">
                <ShieldCheck className="h-3.5 w-3.5 text-[#A63D46]" />
                <span>Zero spam guarantee. Unsubscribe anytime.</span>
              </div>
            </form>
          )}
        </div>
      </Container>
    </section>
  );
}
