"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Info,
  PauseCircle,
  ShieldCheck,
  X,
} from "lucide-react";
import { paymentConfig, type AccountStatus } from "@/config/payment";
import { siteConfig } from "@/config/site";

interface AccountActivationModalProps {
  open: boolean;
  onClose: () => void;
  accountStatus?: AccountStatus;
}

const activationFlowSteps = [
  {
    step: "01",
    title: "Sign in to your Goreflexa account",
    detail: "Verify your account identity with your registered email and 8-digit User ID.",
  },
  {
    step: "02",
    title: "Complete activation payment",
    detail: `Introductory activation starts at ${paymentConfig.currencySymbol}${paymentConfig.introductoryMonthlyAmount}/month for the first ${paymentConfig.introductoryDurationMonths} months, then ${paymentConfig.currencySymbol}${paymentConfig.standardMonthlyAmount}/month.`,
  },
  {
    step: "03",
    title: "Backend payment verification",
    detail: "Your account transitions from PAUSED to ACTIVE only after verified backend confirmation.",
  },
];

export function AccountActivationModal({
  open,
  onClose,
  accountStatus = "PAUSED",
}: AccountActivationModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="activation-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#263746]/55 backdrop-blur-xs"
            aria-hidden="true"
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="relative z-10 w-full max-w-xl rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] shadow-warm-lg overflow-hidden"
          >
            {/* Modal Header */}
            <div className="bg-[#174F4B] text-[#FAF7F0] px-6 py-5 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DCE7DF]">
                  Account Activation Flow
                </p>
                <h2
                  id="activation-modal-title"
                  className="text-xl font-semibold tracking-tight"
                >
                  Activate Your Goreflexa Account
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close activation dialog"
                className="h-8 w-8 rounded-full bg-[#FAF7F0]/15 hover:bg-[#FAF7F0]/25 text-[#FAF7F0] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-5">
              {/* Live Status Display */}
              <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {accountStatus === "ACTIVE" ? (
                    <CheckCircle2
                      className="h-5 w-5 text-[#174F4B] shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <PauseCircle
                      className="h-5 w-5 text-[#263746] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#48565C]">
                      Current Account Status
                    </p>
                    <p className="text-sm font-bold text-[#263746]">
                      {accountStatus} —{" "}
                      {accountStatus === "ACTIVE"
                        ? "Verified by backend"
                        : "Awaiting verified payment activation"}
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-mono font-semibold border self-start sm:self-center ${
                    accountStatus === "ACTIVE"
                      ? "bg-[#DCE7DF] text-[#174F4B] border-[#174F4B]/20"
                      : "bg-[#F5F0E6] text-[#263746] border-[#E7E0D5]"
                  }`}
                >
                  STATUS: {accountStatus}
                </span>
              </div>

              {/* Activation Rate Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#DCE7DF]/65 border border-[#174F4B]/15 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#174F4B]">
                    Introductory Offer
                  </p>
                  <p className="text-2xl font-bold font-display text-[#263746] mt-1">
                    {paymentConfig.currencySymbol}
                    {paymentConfig.introductoryMonthlyAmount}
                    <span className="text-xs font-sans font-semibold text-[#48565C]">
                      {" "}
                      / month
                    </span>
                  </p>
                  <p className="text-xs text-[#263746]/80 mt-1">
                    First {paymentConfig.introductoryDurationMonths} months
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#48565C]">
                    Standard Activation
                  </p>
                  <p className="text-2xl font-bold font-display text-[#263746] mt-1">
                    {paymentConfig.currencySymbol}
                    {paymentConfig.standardMonthlyAmount}
                    <span className="text-xs font-sans font-semibold text-[#48565C]">
                      {" "}
                      / month
                    </span>
                  </p>
                  <p className="text-xs text-[#48565C] mt-1">
                    After initial {paymentConfig.introductoryDurationMonths} months
                  </p>
                </div>
              </div>

              {/* Verification Pipeline Steps */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#48565C]">
                  Verification Sequence
                </p>
                <div className="space-y-2">
                  {activationFlowSteps.map((item) => (
                    <div
                      key={item.step}
                      className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-3 flex items-start gap-3"
                    >
                      <span className="h-6 w-6 rounded-lg bg-[#174F4B] text-[#FAF7F0] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                        {item.step}
                      </span>
                      <div>
                        <p className="text-xs font-bold text-[#263746]">
                          {item.title}
                        </p>
                        <p className="text-xs text-[#48565C] mt-0.5">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Gateway Status Notice */}
              {paymentConfig.isGatewayConnected && paymentConfig.checkoutEndpoint ? (
                <a
                  href={paymentConfig.checkoutEndpoint}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#174F4B] text-[#FAF7F0] text-sm font-semibold hover:bg-[#1F635D] transition-colors"
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  <span>Proceed to Payment Checkout</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : (
                <div className="rounded-2xl bg-[#DCE7DF]/55 border border-[#174F4B]/15 p-4 space-y-3">
                  <div className="flex items-start gap-2.5 text-xs text-[#263746]">
                    <Info
                      className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <p className="leading-relaxed">
                      <strong>Payment Gateway Ready:</strong> Checkout endpoints are
                      isolated in{" "}
                      <code className="font-mono bg-[#FFFDF8] px-1.5 py-0.5 rounded border border-[#E7E0D5]">
                        src/config/payment.ts
                      </code>
                      . Account status remains <strong>PAUSED</strong> until backend
                      payment verification confirms activation.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={siteConfig.appUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#174F4B] text-[#FAF7F0] text-xs font-semibold hover:bg-[#1F635D] transition-colors"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open Goreflexa App</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    <Link
                      href="/contact?subject=activation"
                      onClick={onClose}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFFDF8] text-[#263746] border border-[#E7E0D5] text-xs font-semibold hover:bg-[#FAF7F0] transition-colors"
                    >
                      <span>Contact Activation Support</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
