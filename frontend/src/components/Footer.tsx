'use client';

import React from 'react';
import Link from 'next/link';
import { Mail, ArrowUpRight } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-[#2C2D31] bg-[#0B0B0C] text-[#8A8D93] text-sm">
      {/* Main Four-Column Grid */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12">
          {/* Column 1 – GoReflexa Brand */}
          <div className="space-y-4">
            <BrandLogo linkHref="/" size="md" />

            <p className="text-xs leading-relaxed text-[#8A8D93]">
              GoReflexa is a personal growth and productivity platform designed to help individuals build better habits, stay consistent, track progress and achieve their goals.
            </p>

            <div className="pt-2 space-y-2">
              <div className="flex items-center space-x-2 text-xs text-[#8A8D93]">
                <Mail className="h-4 w-4 text-[#A63D46] shrink-0" />
                <a
                  href="mailto:support@goreflexa.com"
                  className="hover:text-white transition font-medium"
                >
                  support@goreflexa.com
                </a>
              </div>
              <div className="flex items-center space-x-2 text-xs text-[#A63D46]">
                <span className="h-2 w-2 rounded-full bg-[#A63D46] animate-pulse" />
                <span className="font-semibold">Platform Operational &amp; Active</span>
              </div>
            </div>
          </div>

          {/* Column 2 – Quick Navigation */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
              Quick Navigation
            </h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/" className="text-[#8A8D93] hover:text-white transition">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/about" className="text-[#8A8D93] hover:text-white transition">
                  About Us
                </Link>
              </li>
              <li>
                <a href="/#features" className="text-[#8A8D93] hover:text-white transition">
                  Features
                </a>
              </li>
              <li>
                <a href="/#how-it-works" className="text-[#8A8D93] hover:text-white transition">
                  How It Works
                </a>
              </li>
              <li>
                <Link href="/habits" className="text-[#8A8D93] hover:text-white transition">
                  Habits & Practice
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-[#8A8D93] hover:text-white transition">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3 – Our Platform */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
              Our Platform
            </h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/habits" className="text-[#8A8D93] hover:text-white transition">
                  Habit Management
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="text-[#8A8D93] hover:text-white transition">
                  Progress Tracking
                </Link>
              </li>
              <li>
                <Link href="/habits" className="text-[#8A8D93] hover:text-white transition">
                  Proof Submission
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="text-[#8A8D93] hover:text-white transition">
                  Honor Points &amp; Streaks
                </Link>
              </li>
              <li>
                <Link href="/friends" className="text-[#8A8D93] hover:text-white transition">
                  Friends
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4 – Legal & Support */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
              Legal &amp; Support
            </h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/terms" className="text-[#8A8D93] hover:text-white transition">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="text-[#8A8D93] hover:text-white transition">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/refund-policy" className="text-[#8A8D93] hover:text-white transition">
                  Refund &amp; Cancellation Policy
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-[#8A8D93] hover:text-white transition">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link href="/faq" className="text-[#8A8D93] hover:text-white transition">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/cookie-policy" className="text-[#8A8D93] hover:text-white transition">
                  Cookie Policy
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Footer Bar */}
      <div className="border-t border-[#2C2D31] bg-[#141416] py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
          <p className="text-[#8A8D93] text-center md:text-left">
            &copy; {currentYear} GoReflexa. All Rights Reserved.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[#8A8D93]">
            <Link href="/privacy" className="hover:text-white transition">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-white transition">
              Terms &amp; Conditions
            </Link>
            <Link href="/refund-policy" className="hover:text-white transition">
              Refund Policy
            </Link>
            <Link href="/cookie-policy" className="hover:text-white transition">
              Cookie Policy
            </Link>
            <a
              href={`${process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3001'}/login`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center space-x-1 text-[#A63D46] hover:text-[#B64B54] transition"
            >
              <span>Admin Portal</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
