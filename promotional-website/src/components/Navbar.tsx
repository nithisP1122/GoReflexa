"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { Container } from "./ui/Container";
import { Menu, X, ArrowRight, Download } from "lucide-react";

export function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-colors duration-200 border-b border-[#2C2D31] ${
        isScrolled ? "bg-[#0B0B0C]/95 backdrop-blur-md" : "bg-[#0B0B0C]"
      }`}
    >
      <Container size="wide">
        <div className="flex items-center justify-between h-18">
          {/* Official GoReflexa Brand Logo */}
          <Link href="/" className="flex items-center gap-3 group shrink-0">
            <div className="h-10 w-10 rounded-xl bg-[#141416] overflow-hidden flex items-center justify-center border border-[#2C2D31]">
              <img
                src="/logo-emblem.png"
                alt="GoReflexa Logo"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <span className="font-serif font-black text-xl tracking-tight block">
                <span className="text-[#8A8D93]">Go</span>
                <span className="text-white">Reflexa</span>
              </span>
              <span className="text-[10px] text-[#8A8D93] font-semibold uppercase tracking-widest block">
                Habits &amp; Accountability
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-7">
            {siteConfig.navItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="text-xs font-bold uppercase tracking-wider text-[#A5A8AE] hover:text-white transition"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Action CTAs */}
          <div className="hidden sm:flex items-center gap-3">
            <Link
              href="/download"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#2C2D31] bg-[#141416] text-xs font-bold text-white hover:border-[#A63D46] hover:bg-[#1A1A1D] transition"
            >
              <Download className="h-3.5 w-3.5 text-[#A63D46]" />
              Download App
            </Link>
            <Link
              href="/download"
              data-testid="promo-navbar-cta"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#A63D46] text-white text-xs font-bold hover:bg-[#8F333B] transition group"
            >
              Get Started
              <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <div className="flex items-center lg:hidden">
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="p-2 rounded-xl text-white hover:bg-[#141416] border border-transparent hover:border-[#2C2D31] transition"
              aria-label="Toggle navigation menu"
            >
              {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown */}
        {isOpen && (
          <div className="lg:hidden py-4 border border-[#2C2D31] bg-[#141416] rounded-2xl p-4 my-2 space-y-3">
            <div className="flex flex-col space-y-1.5">
              {siteConfig.navItems.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setIsOpen(false)}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-[#A5A8AE] hover:text-white hover:bg-[#1A1A1D] transition"
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <div className="pt-3 border-t border-[#2C2D31] flex flex-col gap-2">
              <Link
                href="/download"
                onClick={() => setIsOpen(false)}
                className="w-full py-2.5 rounded-xl border border-[#2C2D31] text-xs font-bold text-center text-white bg-[#1A1A1D]"
              >
                Download App (Android &bull; iOS &bull; Windows)
              </Link>
              <Link
                href="/download"
                onClick={() => setIsOpen(false)}
                className="w-full py-2.5 rounded-xl bg-[#A63D46] hover:bg-[#8F333B] text-white text-xs font-bold text-center"
              >
                Get Started
              </Link>
            </div>
          </div>
        )}
      </Container>
    </header>
  );
}
