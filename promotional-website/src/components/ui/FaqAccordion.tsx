"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Search } from "lucide-react";
import type { FaqItem } from "@/data/goreflexa";

interface FaqAccordionProps {
  items: FaqItem[];
  enableSearch?: boolean;
}

const categories = [
  "All",
  "Privacy",
  "Connections",
  "Scheduling",
  "Honor Score",
  "Activation & Downloads",
  "AI",
] as const;

export function FaqAccordion({ items, enableSearch = false }: FaqAccordionProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCat =
        selectedCategory === "All" || item.category === selectedCategory;
      const matchesSearch =
        !query ||
        item.question.toLowerCase().includes(query) ||
        item.answer.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query);
      return matchesCat && matchesSearch;
    });
  }, [items, selectedCategory, searchQuery]);

  return (
    <div className="space-y-6">
      {enableSearch && (
        <div className="relative max-w-xl mx-auto">
          <Search
            className="h-4 w-4 text-[#48565C] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions about privacy, 8-digit IDs, Honor Score, activation..."
            aria-label="Search frequently asked questions"
            className="w-full pl-11 pr-4 py-3.5 rounded-full bg-[#FFFDF8] border border-[#E7E0D5] text-sm text-[#263746] placeholder:text-[#48565C] focus:border-[#174F4B] focus:outline-none shadow-warm-sm"
          />
        </div>
      )}

      {/* Category Filter Pills */}
      <div
        className="flex flex-wrap items-center justify-center gap-2"
        role="tablist"
        aria-label="FAQ Categories"
      >
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedCategory(cat);
                setOpenId(null);
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer border ${
                active
                  ? "bg-[#174F4B] text-[#FAF7F0] border-[#174F4B]"
                  : "bg-[#FFFDF8] text-[#48565C] border-[#E7E0D5] hover:border-[#174F4B]/30 hover:text-[#263746]"
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Questions List */}
      <div className="max-w-3xl mx-auto space-y-3">
        {filteredItems.length === 0 ? (
          <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-8 text-center">
            <p className="text-sm font-medium text-[#263746]">
              No questions matched your filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("All");
                setSearchQuery("");
              }}
              className="mt-3 text-xs font-semibold text-[#174F4B] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredItems.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            const buttonId = `faq-button-${item.id}`;

            return (
              <div
                key={item.id}
                className={`rounded-2xl border transition-all duration-200 ${
                  isOpen
                    ? "bg-[#FFFDF8] border-[#174F4B]/35 shadow-warm-sm"
                    : "bg-[#FFFDF8] border-[#E7E0D5] hover:border-[#174F4B]/25"
                }`}
              >
                <button
                  id={buttonId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1">
                    <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#174F4B]">
                      {item.category}
                    </span>
                    <span className="block text-sm sm:text-base font-semibold text-[#263746]">
                      {item.question}
                    </span>
                  </div>
                  <span
                    className={`h-8 w-8 rounded-full border flex items-center justify-center shrink-0 transition-transform duration-200 ${
                      isOpen
                        ? "bg-[#DCE7DF] border-[#174F4B]/20 text-[#174F4B] rotate-180"
                        : "bg-[#FAF7F0] border-[#E7E0D5] text-[#48565C]"
                    }`}
                    aria-hidden="true"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.24, ease: "easeOut" }}
                      className="overflow-hidden"
                    >
                      <div className="px-6 pb-5 pt-2 text-sm text-[#48565C] leading-relaxed border-t border-[#E7E0D5]/70">
                        {item.answer}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
