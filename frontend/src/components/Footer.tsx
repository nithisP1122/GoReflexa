'use client';

import React from 'react';
import Link from 'next/link';
import { Mail, ArrowUpRight } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-[#E3DDD0] bg-[#F5F0E6] text-[#48565C] text-sm">
      {/* Main Four-Column Grid */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12">
          {/* Column 1 – GoReflexa Brand */}
          <div className="space-y-4">
            <BrandLogo linkHref="/" size="md" />

            <p className="text-xs leading-relaxed text-[#48565C]">
              GoReflexa is a personal growth and productivity platform designed to help individuals build better habits, stay consistent, track progress and achieve their goals.
            </p>

            <div className="pt-2 space-y-2">
              <div className="flex items-center space-x-2 text-xs text-[#48565C]">
                <Mail className="h-4 w-4 text-[#174F4B] shrink-0" />
                <a
                  href="mailto:support@goreflexa.com"
                  className="hover:text-[#263746] transition font-medium"
                >
                  support@goreflexa.com
                </a>
              </div>
              <div className="flex items-center space-x-2 text-xs text-[#174F4B]">
                <span className="h-2 w-2 rounded-full bg-[#174F4B] animate-pulse" />
                <span className="font-semibold">Platform Operational &amp; Active</span>
              </div>
            </div>
          </div>

          {/* Column 2 – Quick Navigation */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#263746] mb-4">
              Quick Navigation
            </h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/" className="text-[#48565C] hover:text-[#263746] transition">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/about" className="text-[#48565C] hover:text-[#263746] transition">
                  About Us
                </Link>
              </li>
              <li>
                <a href="/#features" className="text-[#48565C] hover:text-[#263746] transition">
                  Features
                </a>
              </li>
              <li>
                <a href="/#how-it-works" className="text-[#48565C] hover:text-[#263746] transition">
                  How It Works
                </a>
              </li>
              <li>
                <Link href="/habits" className="text-[#48565C] hover:text-[#263746] transition">
                  Habits & Practice
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-[#48565C] hover:text-[#263746] transition">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3 – Our Platform */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#263746] mb-4">
              Our Platform
            </h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/habits" className="text-[#48565C] hover:text-[#263746] transition">
                  Habit Management
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="text-[#48565C] hover:text-[#263746] transition">
                  Progress Tracking
                </Link>
              </li>
              <li>
                <Link href="/habits" className="text-[#48565C] hover:text-[#263746] transition">
                  Proof Submission
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="text-[#48565C] hover:text-[#263746] transition">
                  Honor Points &amp; Streaks
                </Link>
              </li>
              <li>
                <Link href="/friends" className="text-[#48565C] hover:text-[#263746] transition">
                  Friends
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4 – Legal & Support */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#263746] mb-4">
              Legal &amp; Support
            </h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/terms" className="text-[#48565C] hover:text-[#263746] transition">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="text-[#48565C] hover:text-[#263746] transition">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/refund-policy" className="text-[#48565C] hover:text-[#263746] transition">
                  Refund &amp; Cancellation Policy
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-[#48565C] hover:text-[#263746] transition">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link href="/faq" className="text-[#48565C] hover:text-[#263746] transition">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/cookie-policy" className="text-[#48565C] hover:text-[#263746] transition">
                  Cookie Policy
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Footer Bar */}
      <div className="border-t border-[#E3DDD0] bg-[#FAF7F0] py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
          <p className="text-[#48565C] text-center md:text-left">
            &copy; {currentYear} GoReflexa. All Rights Reserved.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[#48565C]">
            <Link href="/privacy" className="hover:text-[#263746] transition">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#263746] transition">
              Terms &amp; Conditions
            </Link>
            <Link href="/refund-policy" className="hover:text-[#263746] transition">
              Refund Policy
            </Link>
            <Link href="/cookie-policy" className="hover:text-[#263746] transition">
              Cookie Policy
            </Link>
            <a
              href={`${process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3001'}/login`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center space-x-1 text-[#174F4B] hover:text-[#1F635D] transition"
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
