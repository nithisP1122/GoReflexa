'use client';

import { BrandLogo } from '../../components/BrandLogo';
import React, { useState } from 'react';
import Link from 'next/link';
import { Mail, Send, CheckCircle2, ShieldCheck, Clock, ArrowRight } from 'lucide-react';
import { Footer } from '../../components/Footer';

export default function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !message) return;
    setSubmitted(true);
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
            <Link href="/faq" className="hover:text-[#174F4B] transition">FAQ</Link>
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
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="inline-flex items-center space-x-2 rounded-full border border-[#DCE7F7] bg-[#FAF7F0] px-3.5 py-1 text-xs font-bold text-[#174F4B]">
              <Mail className="h-3.5 w-3.5" />
              <span>Get in Touch</span>
            </span>
            <h1 className="text-3xl font-extrabold font-serif text-[#263746] tracking-tight sm:text-4xl">
              We&apos;re Here to Help You Succeed
            </h1>
            <p className="text-sm text-[#48565C]">
              Have questions about habits, proof verification, or account support? Reach out directly to our team.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Contact Details Card */}
            <div className="space-y-6 md:col-span-1">
              <div className="rounded-3xl border border-[#E3DDD0] bg-white p-6 shadow-xs space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] text-[#174F4B]">
                  <Mail className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold font-serif text-[#263746]">Official Support</h3>
                <p className="text-xs text-[#48565C]">
                  Email us directly for technical assistance, billing inquiries, or feedback.
                </p>
                <a
                  href="mailto:support@goreflexa.com"
                  className="block text-xs font-bold text-[#174F4B] hover:underline"
                >
                  support@goreflexa.com
                </a>
              </div>

              <div className="rounded-3xl border border-[#E3DDD0] bg-white p-6 shadow-xs space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] text-[#174F4B]">
                  <Clock className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold font-serif text-[#263746]">Support Hours</h3>
                <p className="text-xs text-[#48565C]">
                  Monday – Friday: 9:00 AM – 6:00 PM IST
                </p>
                <p className="text-[11px] text-[#174F4B] font-semibold bg-[#FAF7F0] px-2.5 py-1 rounded-lg">
                  Average response within 24 business hours
                </p>
              </div>
            </div>

            {/* Message Form */}
            <div className="md:col-span-2">
              <div className="rounded-3xl border border-[#E3DDD0] bg-white p-6 sm:p-10 shadow-xs">
                {submitted ? (
                  <div className="text-center py-10 space-y-4">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FAF7F0] text-[#174F4B]">
                      <CheckCircle2 className="h-8 w-8" />
                    </div>
                    <h3 className="text-xl font-bold font-serif text-[#263746]">Message Received!</h3>
                    <p className="text-xs text-[#48565C] max-w-sm mx-auto">
                      Thank you for contacting GoReflexa. Our team will review your inquiry and follow up at <span className="font-semibold text-[#263746]">{email}</span> shortly.
                    </p>
                    <button
                      onClick={() => {
                        setSubmitted(false);
                        setName('');
                        setEmail('');
                        setSubject('');
                        setMessage('');
                      }}
                      className="mt-4 inline-flex items-center space-x-1.5 rounded-xl border border-[#E3DDD0] px-4 py-2 text-xs font-bold text-[#48565C] hover:bg-[#FAF7F0] hover:text-[#263746] transition"
                    >
                      <span>Send Another Message</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <h3 className="text-lg font-bold font-serif text-[#263746]">Send an Inquiry</h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#263746] mb-1">Your Name</label>
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Jane Doe"
                          className="w-full rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] px-4 py-2.5 text-xs text-[#263746] focus:border-[#174F4B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174F4B]/10"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#263746] mb-1">Your Email</label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="jane@example.com"
                          className="w-full rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] px-4 py-2.5 text-xs text-[#263746] focus:border-[#174F4B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174F4B]/10"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#263746] mb-1">Subject</label>
                      <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="e.g. Habit proof question or feature inquiry"
                        className="w-full rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] px-4 py-2.5 text-xs text-[#263746] focus:border-[#174F4B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174F4B]/10"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#263746] mb-1">Message</label>
                      <textarea
                        required
                        rows={4}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="How can we assist you with your habits or account?"
                        className="w-full rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] px-4 py-2.5 text-xs text-[#263746] focus:border-[#174F4B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174F4B]/10"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full sm:w-auto inline-flex items-center justify-center space-x-2 rounded-xl bg-[#174F4B] px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#1F635D] transition"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Transmit Message</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
