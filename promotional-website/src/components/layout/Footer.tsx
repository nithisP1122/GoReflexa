import React from "react";
import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { siteConfig } from "@/config/site";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Container } from "@/components/ui/MotionPrimitives";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#174F4B] border-t border-[#1F635D] text-[#F5F0E6]">
      <Container className="py-16 lg:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-5">
            <Link href="/" className="inline-block">
              <BrandLogo showTagline size="md" tone="light" />
            </Link>
            <p className="text-sm text-[#DCE7DF]/90 leading-relaxed max-w-sm">
              {siteConfig.description}
            </p>
            <div className="space-y-1 pt-1">
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#FAF7F0]">
                {siteConfig.tagline}
              </p>
              <p className="text-xs text-[#DCE7DF]/85">{siteConfig.aboutTagline}</p>
            </div>

            {/* Social Links */}
            <div className="pt-2 flex flex-wrap items-center gap-2">
              {siteConfig.socialLinks.map((social) => (
                <a
                  key={social.name}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${siteConfig.brandName} on ${social.name}`}
                  className="px-3.5 py-1.5 rounded-full bg-[#FAF7F0]/10 border border-[#FAF7F0]/15 text-xs font-medium text-[#FAF7F0] hover:bg-[#FAF7F0] hover:text-[#174F4B] transition-colors"
                >
                  {social.name}
                </a>
              ))}
            </div>
          </div>

          {/* Product Navigation */}
          <div className="lg:col-span-2 space-y-3.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#DCE7DF]">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/"
                  className="text-[#F5F0E6]/85 hover:text-[#FAF7F0] transition-colors"
                >
                  Home
                </Link>
              </li>
              <li>
                <Link
                  href="/features"
                  className="text-[#F5F0E6]/85 hover:text-[#FAF7F0] transition-colors"
                >
                  Features
                </Link>
              </li>
              <li>
                <Link
                  href="/how-it-works"
                  className="text-[#F5F0E6]/85 hover:text-[#FAF7F0] transition-colors"
                >
                  How It Works
                </Link>
              </li>
              <li>
                <Link
                  href="/pricing"
                  className="text-[#F5F0E6]/85 hover:text-[#FAF7F0] transition-colors"
                >
                  Pricing
                </Link>
              </li>
              <li>
                <Link
                  href="/download"
                  className="text-[#F5F0E6]/85 hover:text-[#FAF7F0] transition-colors"
                >
                  Download App
                </Link>
              </li>
            </ul>
          </div>

          {/* Company & Support */}
          <div className="lg:col-span-2 space-y-3.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#DCE7DF]">
              Company
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/about"
                  className="text-[#F5F0E6]/85 hover:text-[#FAF7F0] transition-colors"
                >
                  About Us
                </Link>
              </li>
              <li>
                <Link
                  href="/faq"
                  className="text-[#F5F0E6]/85 hover:text-[#FAF7F0] transition-colors"
                >
                  FAQ
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="text-[#F5F0E6]/85 hover:text-[#FAF7F0] transition-colors"
                >
                  Contact Us
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy-policy"
                  className="text-[#F5F0E6]/85 hover:text-[#FAF7F0] transition-colors"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms-and-conditions"
                  className="text-[#F5F0E6]/85 hover:text-[#FAF7F0] transition-colors"
                >
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Placeholders & Verified Emails */}
          <div className="lg:col-span-4 space-y-3.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#DCE7DF]">
              Contact &amp; Origin
            </h3>
            <ul className="space-y-3 text-sm text-[#F5F0E6]/90">
              <li className="flex items-start gap-2.5">
                <Mail
                  className="h-4 w-4 text-[#DCE7DF] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <a
                    href={`mailto:${siteConfig.contact.supportEmail}`}
                    className="font-medium text-[#FAF7F0] hover:underline"
                  >
                    {siteConfig.contact.supportEmail}
                  </a>
                  <span className="block text-xs text-[#DCE7DF]/75">
                    Account Activation &amp; Verification Support
                  </span>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail
                  className="h-4 w-4 text-[#DCE7DF] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <a
                    href={`mailto:${siteConfig.contact.generalEmail}`}
                    className="font-medium text-[#FAF7F0] hover:underline"
                  >
                    {siteConfig.contact.generalEmail}
                  </a>
                  <span className="block text-xs text-[#DCE7DF]/75">
                    General Inquiries &amp; Partnerships
                  </span>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone
                  className="h-4 w-4 text-[#DCE7DF]/70 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="text-xs text-[#DCE7DF]/80">
                  {siteConfig.contact.phonePlaceholder}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin
                  className="h-4 w-4 text-[#DCE7DF]/70 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="text-xs text-[#DCE7DF]/80">
                  {siteConfig.contact.addressPlaceholder}
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Row */}
        <div className="mt-14 pt-6 border-t border-[#FAF7F0]/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#DCE7DF]/85">
          <p>
            &copy; {currentYear} {siteConfig.brandName}. All rights reserved. Built in{" "}
            {siteConfig.foundedOrigin}.
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <Link
              href="/privacy-policy"
              className="hover:text-[#FAF7F0] transition-colors"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms-and-conditions"
              className="hover:text-[#FAF7F0] transition-colors"
            >
              Terms &amp; Conditions
            </Link>
            <Link
              href="/refund-policy"
              className="hover:text-[#FAF7F0] transition-colors"
            >
              Refund Policy
            </Link>
            <Link href="/faq" className="hover:text-[#FAF7F0] transition-colors">
              FAQ
            </Link>
          </div>
        </div>
      </Container>
    </footer>
  );
}
