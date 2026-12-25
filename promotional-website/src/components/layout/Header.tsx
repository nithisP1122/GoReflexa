"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Download, Menu, X } from "lucide-react";
import { primaryNavigation, siteConfig } from "@/config/site";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Container } from "@/components/ui/MotionPrimitives";

export function Header() {
  const pathname = usePathname();
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const mobileMenuOpen = openForPath === pathname;

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenForPath(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-50 w-full bg-[#F5F0E6]/90 backdrop-blur-md border-b border-[#E7E0D5]">
      <Container>
        <div className="flex h-18 items-center justify-between gap-4">
          <Link
            href="/"
            aria-label={`${siteConfig.brandName} Home`}
            className="shrink-0 focus-visible:rounded-lg group"
          >
            <BrandLogo size="md" />
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center gap-1"
          >
            {primaryNavigation.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`px-3.5 py-2 rounded-full text-sm font-medium transition-colors duration-200 ${
                    isActive
                      ? "bg-[#DCE7DF] text-[#174F4B] font-semibold"
                      : "text-[#263746] hover:text-[#174F4B] hover:bg-[#FAF7F0]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Desktop Action Buttons */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <Link
              href="/download"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-semibold text-[#263746] bg-[#FAF7F0] hover:bg-[#DCE7DF]/70 border border-[#E7E0D5] transition-colors"
            >
              <Download className="h-4 w-4 text-[#174F4B]" aria-hidden="true" />
              <span>Download</span>
            </Link>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-1.5 px-4.5 py-2 rounded-full text-sm font-semibold text-[#FAF7F0] bg-[#174F4B] hover:bg-[#1F635D] transition-colors shadow-warm-sm"
            >
              <span>Activate Account</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() =>
              setOpenForPath((prev) => (prev === pathname ? null : pathname))
            }
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation-drawer"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="lg:hidden inline-flex items-center justify-center h-10 w-10 rounded-full border border-[#E7E0D5] bg-[#FFFDF8] text-[#263746] hover:bg-[#DCE7DF]/50 transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </Container>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            id="mobile-navigation-drawer"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="lg:hidden border-t border-[#E7E0D5] bg-[#FAF7F0] overflow-hidden"
          >
            <Container className="py-5 space-y-4">
              <nav aria-label="Mobile navigation" className="grid gap-1">
                {primaryNavigation.map((item) => {
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-[#DCE7DF] text-[#174F4B] font-semibold"
                          : "text-[#263746] hover:bg-[#FFFDF8] hover:text-[#174F4B]"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              <div className="pt-3 border-t border-[#E7E0D5] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Link
                  href="/download"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold text-[#263746] bg-[#FFFDF8] hover:bg-[#DCE7DF]/60 border border-[#E7E0D5] transition-colors"
                >
                  <Download className="h-4 w-4 text-[#174F4B]" aria-hidden="true" />
                  <span>Download App</span>
                </Link>
                <Link
                  href="/pricing"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold text-[#FAF7F0] bg-[#174F4B] hover:bg-[#1F635D] transition-colors"
                >
                  <span>Activate Account</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </Container>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
