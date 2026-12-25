"use client";

import React, { useState } from "react";
import { ArrowRight, Check, Info, Lock, ShieldCheck } from "lucide-react";
import { paymentConfig } from "@/config/payment";
import { activatedAccountAccess } from "@/data/goreflexa";
import { AccountActivationModal } from "@/components/ui/AccountActivationModal";

export function PricingCard() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] shadow-warm-lg overflow-hidden">
        {/* Deep Teal Architectural Header */}
        <div className="bg-[#174F4B] text-[#FAF7F0] p-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-7">
            <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#FAF7F0]/12 border border-[#FAF7F0]/20 text-[#DCE7DF] text-xs font-semibold uppercase tracking-wider">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Single Account Activation</span>
            </span>
            <span className="text-xs sm:text-sm font-medium text-[#DCE7DF]">
              One account. One price. Full access.
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
            {/* Introductory Offer Highlight Card in Cream White */}
            <div className="md:col-span-7 rounded-2xl bg-[#FFFDF8] text-[#263746] p-6 sm:p-7 flex flex-col justify-between space-y-4 border border-[#E7E0D5]">
              <div className="space-y-1.5">
                <span className="inline-flex px-3 py-1 rounded-full bg-[#DCE7DF] text-[#174F4B] text-[11px] font-bold uppercase tracking-wider">
                  Introductory Offer
                </span>
                <div className="flex items-baseline gap-2 pt-2">
                  <span className="text-4xl sm:text-5xl font-bold font-display tracking-tight text-[#174F4B]">
                    {paymentConfig.currencySymbol}
                    {paymentConfig.introductoryMonthlyAmount}
                  </span>
                  <span className="text-sm sm:text-base font-semibold text-[#48565C]">
                    / month
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#263746]">
                  First {paymentConfig.introductoryDurationMonths} months
                </p>
              </div>

              <div className="pt-4 border-t border-[#E7E0D5] flex items-start gap-2.5 text-xs sm:text-sm text-[#48565C]">
                <Info
                  className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  Introductory activation covers your first{" "}
                  {paymentConfig.introductoryDurationMonths} months. From month
                  three onward, standard activation is{" "}
                  <strong className="text-[#263746]">
                    {paymentConfig.currencySymbol}
                    {paymentConfig.standardMonthlyAmount} per month
                  </strong>
                  .
                </span>
              </div>
            </div>

            {/* Standard Activation Rate Panel */}
            <div className="md:col-span-5 rounded-2xl bg-[#263746]/45 border border-[#FAF7F0]/15 p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DCE7DF]">
                  Standard Account Activation
                </p>
                <div className="flex items-baseline gap-1.5 pt-1">
                  <span className="text-3xl sm:text-4xl font-bold font-display tracking-tight text-[#FAF7F0]">
                    {paymentConfig.currencySymbol}
                    {paymentConfig.standardMonthlyAmount}
                  </span>
                  <span className="text-sm font-medium text-[#DCE7DF]">
                    / month
                  </span>
                </div>
                <p className="text-xs text-[#F5F0E6]/85 leading-relaxed pt-1">
                  Ongoing monthly activation after your initial{" "}
                  {paymentConfig.introductoryDurationMonths}-month introductory
                  period.
                </p>
              </div>

              <div className="rounded-xl bg-[#FAF7F0]/10 border border-[#FAF7F0]/15 px-3.5 py-2.5 text-xs text-[#DCE7DF] flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Status activates upon verified payment</span>
              </div>
            </div>
          </div>
        </div>

        {/* Cream White Body */}
        <div className="p-7 sm:p-10 space-y-8">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[#263746]">
                Full Platform Access While Account Is ACTIVE
              </h3>
              <span className="text-xs font-medium text-[#48565C]">
                No locked tiers or feature gates
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {activatedAccountAccess.map((feature) => (
                <div
                  key={feature}
                  className="flex items-start gap-2.5 text-sm text-[#263746]"
                >
                  <span className="h-5 w-5 rounded-full bg-[#DCE7DF] text-[#174F4B] flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                  </span>
                  <span className="leading-snug">{feature}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-6 border-t border-[#E7E0D5] flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#263746]">
                One account. One price. Full access.
              </p>
              <p className="text-xs text-[#48565C]">
                Unactivated accounts remain{" "}
                <strong className="text-[#263746]">PAUSED</strong> until required
                payment is completed.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-full bg-[#174F4B] text-[#FAF7F0] text-sm font-semibold tracking-wide hover:bg-[#1F635D] transition-colors shadow-warm-md shrink-0 cursor-pointer"
            >
              <span>ACTIVATE YOUR ACCOUNT</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <AccountActivationModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}
