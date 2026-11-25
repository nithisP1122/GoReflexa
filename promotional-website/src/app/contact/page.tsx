"use client";

import React, { useState } from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Container } from "@/components/ui/Container";
import { Mail, MessageSquare, Send, CheckCircle2 } from "lucide-react";
import { siteConfig } from "@/config/site";

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    subject: "General Inquiry",
    message: "",
  });
  const [isSent, setIsSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSent(true);
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#0B0B0C] text-white">
      <Navbar />

      <main className="flex-1 py-16 sm:py-24">
        <Container size="narrow">
          <div className="bg-[#141416] rounded-3xl p-8 sm:p-12 border border-[#2C2D31] space-y-8">
            <div className="text-center space-y-3 pb-6 border-b border-[#2C2D31]">
              <span className="text-xs uppercase tracking-widest text-[#E5A3A9] font-bold">
                Get in Touch
              </span>
              <h1 className="text-3xl sm:text-4xl font-serif font-extrabold text-white">
                Contact Us
              </h1>
              <p className="text-xs sm:text-sm text-[#A5A8AE] max-w-md mx-auto">
                Have questions about downloads, habit proof verification, or your account? Reach out to our team.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-[#0B0B0C] border border-[#2C2D31] flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#A63D46] text-white flex items-center justify-center shrink-0">
                  <Mail className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase text-[#8A8D93] block">
                    Product Support
                  </span>
                  <a
                    href={`mailto:${siteConfig.supportEmail}`}
                    className="text-xs font-semibold text-white hover:text-[#E5A3A9]"
                  >
                    {siteConfig.supportEmail}
                  </a>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#0B0B0C] border border-[#2C2D31] flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#A63D46] text-white flex items-center justify-center shrink-0">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase text-[#8A8D93] block">
                    General &amp; Press
                  </span>
                  <a
                    href={`mailto:${siteConfig.contactEmail}`}
                    className="text-xs font-semibold text-white hover:text-[#E5A3A9]"
                  >
                    {siteConfig.contactEmail}
                  </a>
                </div>
              </div>
            </div>

            {isSent ? (
              <div className="p-8 rounded-2xl bg-[#0B0B0C] border border-[#A63D46]/50 text-center space-y-3">
                <div className="h-12 w-12 rounded-full bg-[#A63D46] text-white flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-serif font-bold text-white">
                  Message Received!
                </h3>
                <p className="text-xs text-[#A5A8AE]">
                  Thank you for reaching out, {formData.name}. Our support team will respond to{" "}
                  <strong className="text-white">{formData.email}</strong> within 24 business hours.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase tracking-wider text-[#A5A8AE]">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Elena Rostova"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs font-medium text-white placeholder-[#8A8D93] focus:outline-none focus:border-[#A63D46]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase tracking-wider text-[#A5A8AE]">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. elena@example.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs font-medium text-white placeholder-[#8A8D93] focus:outline-none focus:border-[#A63D46]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#A5A8AE]">
                    Subject
                  </label>
                  <select
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs font-medium text-white focus:outline-none focus:border-[#A63D46]"
                  >
                    <option value="General Inquiry">General Inquiry</option>
                    <option value="Android APK Download">Android APK Download</option>
                    <option value="Habit Proof Review">Habit Proof Verification Question</option>
                    <option value="Billing & Subscription">Billing &amp; Subscription Inquiry</option>
                    <option value="Bug Report">Technical Issue or Bug Report</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#A5A8AE]">
                    Message
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="How can our team help you?"
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs font-medium text-white placeholder-[#8A8D93] focus:outline-none focus:border-[#A63D46]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 px-6 rounded-xl bg-[#A63D46] text-white hover:bg-[#8F333B] transition font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  Send Inquiry
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>
        </Container>
      </main>

      <Footer />
    </div>
  );
}
