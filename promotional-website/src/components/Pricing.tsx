"use client";

import React from "react";
import { Container } from "./ui/Container";
import { pricingConfig } from "@/config/pricing";
import { Check, X } from "lucide-react";

export function Pricing() {
  return (
    <section id="pricing" className="py-20 sm:py-28 bg-[#141416] border-y border-[#2C2D31]">
      <Container size="wide">
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#1A1A1D] border border-[#2C2D31] text-[#E5A3A9] text-xs font-bold uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-[#A63D46]" />
            Membership Plans
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-extrabold text-white tracking-tight">
            Simple, Transparent Plans
          </h2>
          <p className="text-sm sm:text-base text-[#A5A8AE] leading-relaxed">
            Choose the pace that matches your commitment. Transparent pricing with zero hidden fees.
          </p>
        </div>

        {/* 3-Column Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto items-stretch">
          {pricingConfig.plans.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-3xl p-7 sm:p-8 flex flex-col justify-between relative transition-all duration-200 ${
                plan.isPopular
                  ? "bg-[#0B0B0C] border-2 border-[#A63D46] -translate-y-1 sm:-translate-y-2"
                  : "bg-[#0B0B0C] border border-[#2C2D31] hover:border-[#A63D46]/60"
              }`}
            >
              {/* Badge */}
              {plan.badge && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                  <span
                    className={`px-3.5 py-1 rounded-full text-[10px] font-extrabold tracking-wider uppercase whitespace-nowrap ${
                      plan.isPopular
                        ? "bg-[#A63D46] text-white"
                        : "bg-[#1A1A1D] text-[#A5A8AE] border border-[#2C2D31]"
                    }`}
                  >
                    {plan.badge}
                  </span>
                </div>
              )}

              <div>
                <h3 className="text-xl font-serif font-bold text-white tracking-tight">
                  {plan.name}
                </h3>
                <p className="text-xs text-[#A5A8AE] mt-2 leading-relaxed min-h-[36px]">
                  {plan.description}
                </p>

                {/* Price Display */}
                <div className="mt-6 mb-6 pb-6 border-b border-[#2C2D31]">
                  <div className="flex flex-col">
                    <span className="text-2xl sm:text-3xl font-serif font-black text-white tracking-tight">
                      {plan.priceDisplay}
                    </span>
                    {plan.billingPeriod && (
                      <span className="text-xs text-[#8A8D93] font-semibold mt-1">
                        {plan.billingPeriod}
                      </span>
                    )}
                  </div>
                </div>

                {/* CTA Button */}
                <div className="mb-8">
                  <a
                    href="/download"
                    className={`w-full py-3 px-5 rounded-2xl text-xs font-bold transition flex items-center justify-center gap-2 ${
                      plan.isPopular
                        ? "bg-[#A63D46] text-white hover:bg-[#8F333B]"
                        : "bg-[#141416] border border-[#2C2D31] text-white hover:border-[#A63D46] hover:bg-[#1A1A1D]"
                    }`}
                  >
                    {plan.ctaLabel}
                  </a>
                </div>

                {/* Included Features List */}
                <div className="space-y-3 mb-6">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white block">
                    What&apos;s Included:
                  </span>
                  <ul className="space-y-2.5 text-xs text-[#D4D6DC]">
                    {plan.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <div className="h-4 w-4 rounded-full bg-[#A63D46] text-white flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </div>
                        <span className="leading-snug">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Not Included Features (if any) */}
                {plan.notIncluded && plan.notIncluded.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-[#2C2D31]">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#8A8D93] block">
                      Not Included:
                    </span>
                    <ul className="space-y-2.5 text-xs text-[#8A8D93]">
                      {plan.notIncluded.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <div className="h-4 w-4 rounded-full bg-[#1A1A1D] text-[#8A8D93] flex items-center justify-center shrink-0 mt-0.5">
                            <X className="h-2.5 w-2.5 stroke-[2]" />
                          </div>
                          <span className="leading-snug line-through opacity-75">{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
