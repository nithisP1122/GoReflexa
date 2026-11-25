"use client";

import React, { useState } from "react";
import { Container } from "./ui/Container";
import { faqData } from "@/config/faq";
import { ChevronDown, HelpCircle } from "lucide-react";

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");

  const categories = [
    "All",
    "General",
    "Habits & Proofs",
    "Social & Messaging",
    "Download & Pricing",
  ];

  const filteredFaqs = faqData.filter((item) => {
    if (selectedCategory === "All") return true;
    return item.category === selectedCategory;
  });

  const toggleAccordion = (idx: number) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <section id="faq" className="py-20 sm:py-28 bg-[#141416] border-t border-[#2C2D31]">
      <Container size="wide">
        <div className="max-w-3xl mx-auto text-center space-y-4 mb-14">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#1A1A1D] border border-[#2C2D31] text-[#E5A3A9] text-xs font-bold uppercase tracking-wider">
            <HelpCircle className="h-3.5 w-3.5 text-[#A63D46]" />
            Frequently Asked Questions
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-extrabold text-white tracking-tight">
            Everything You Need to Know
          </h2>
          <p className="text-sm sm:text-base text-[#A5A8AE] leading-relaxed">
            Direct, transparent answers about habits, integrated alarms, friends-only Social Feed Notes, Huddles,
            notifications, and downloads.
          </p>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-4">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setOpenIndex(null);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                  selectedCategory === cat
                    ? "bg-[#A63D46] text-white border-[#A63D46]"
                    : "bg-[#0B0B0C] text-[#A5A8AE] border-[#2C2D31] hover:border-[#A63D46] hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* FAQ Accordion List */}
        <div className="max-w-3xl mx-auto space-y-3.5">
          {filteredFaqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={idx}
                className="bg-[#0B0B0C] rounded-2xl border border-[#2C2D31] overflow-hidden transition"
              >
                <button
                  type="button"
                  onClick={() => toggleAccordion(idx)}
                  className="w-full py-4 px-6 text-left flex items-center justify-between gap-4 focus:outline-none cursor-pointer"
                  aria-expanded={isOpen}
                >
                  <span className="font-serif font-bold text-sm sm:text-base text-white">
                    {faq.question}
                  </span>
                  <div
                    className={`h-7 w-7 rounded-full border flex items-center justify-center shrink-0 transition-transform duration-200 ${
                      isOpen
                        ? "rotate-180 bg-[#A63D46] border-[#A63D46] text-white"
                        : "bg-[#141416] border-[#2C2D31] text-[#A5A8AE]"
                    }`}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </div>
                </button>

                {isOpen && (
                  <div className="px-6 pb-5 pt-2 text-xs sm:text-sm text-[#A5A8AE] leading-relaxed border-t border-[#2C2D31]">
                    <p>{faq.answer}</p>
                    <div className="mt-3 pt-2 flex items-center gap-2 text-[10px] font-bold text-[#8A8D93] uppercase tracking-wider">
                      <span>Category:</span>
                      <span className="bg-[#1A1A1D] border border-[#2C2D31] text-[#E5A3A9] px-2 py-0.5 rounded-md">
                        {faq.category}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
