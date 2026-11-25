"use client";

import React from "react";
import Link from "next/link";
import { Container } from "./ui/Container";
import { siteConfig } from "@/config/site";
import { Mail } from "lucide-react";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#0B0B0C] text-[#A5A8AE] pt-16 pb-12 border-t border-[#2C2D31]">
      <Container size="wide">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-[#2C2D31]">
          {/* Brand Column */}
          <div className="lg:col-span-2 space-y-4">
            <Link href="/" className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#141416] overflow-hidden flex items-center justify-center border border-[#2C2D31]">
                <img
                  src="/logo-emblem.png"
                  alt="GoReflexa Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <span className="font-serif font-black text-2xl tracking-tight block">
                  <span className="text-[#8A8D93]">Go</span>
                  <span className="text-white">Reflexa</span>
                </span>
                <span className="text-[10px] text-[#8A8D93] font-semibold uppercase tracking-widest block">
                  Habits &bull; Friends &bull; Accountability
                </span>
              </div>
            </Link>

            <p className="text-xs text-[#8A8D93] max-w-sm leading-relaxed">
              Your friends-only personal growth platform for daily habits, built-in alarms, 24-hour Notes, Direct
              Messages, Huddles, and Audio &amp; Video check-ins.
            </p>

            <div className="pt-2 flex items-center gap-4 text-xs text-[#A5A8AE]">
              <a
                href={`mailto:${siteConfig.supportEmail}`}
                className="hover:text-white transition flex items-center gap-1.5"
              >
                <Mail className="h-3.5 w-3.5 text-[#A63D46]" />
                {siteConfig.supportEmail}
              </a>
            </div>
          </div>

          {/* Product Links */}
          <div className="space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-white block">
              Product &amp; Features
            </span>
            <ul className="space-y-2 text-xs">
              {siteConfig.footerLinks.product.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="hover:text-white transition block py-0.5 text-[#8A8D93]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company Links */}
          <div className="space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-white block">
              Company &amp; Support
            </span>
            <ul className="space-y-2 text-xs">
              {siteConfig.footerLinks.company.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="hover:text-white transition block py-0.5 text-[#8A8D93]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal Links */}
          <div className="space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-white block">
              Trust &amp; Legal
            </span>
            <ul className="space-y-2 text-xs">
              {siteConfig.footerLinks.legal.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="hover:text-white transition block py-0.5 text-[#8A8D93]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8A8D93]">
          <p>
            &copy; {currentYear} GoReflexa. All rights reserved.
          </p>
          <div className="flex items-center gap-6">
            <Link href="/terms" className="hover:text-white transition">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-white transition">
              Privacy
            </Link>
            <Link href="/refund-policy" className="hover:text-white transition">
              Refund Policy
            </Link>
            <Link href="/download" className="hover:text-white transition">
              Download
            </Link>
          </div>
        </div>
      </Container>
    </footer>
  );
}
