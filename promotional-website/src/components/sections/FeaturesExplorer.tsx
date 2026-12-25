"use client";

import React, { useState } from "react";
import { featureCategories, type FeatureStatus } from "@/data/goreflexa";
import { FeatureCard } from "@/components/ui/FeatureCard";

type FilterOption = "All" | FeatureStatus;

export function FeaturesExplorer() {
  const [filter, setFilter] = useState<FilterOption>("All");

  const visibleFeatures = featureCategories.filter(
    (feature) => filter === "All" || feature.status === filter
  );

  return (
    <div className="space-y-10">
      <div
        className="flex flex-wrap items-center justify-center gap-2"
        role="tablist"
        aria-label="Filter features by release status"
      >
        {(["All", "Live in App", "In Development"] as const).map((option) => {
          const active = filter === option;
          return (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(option)}
              className={`px-4.5 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                active
                  ? "bg-[#174F4B] text-[#FAF7F0] border-[#174F4B]"
                  : "bg-[#FFFDF8] text-[#48565C] border-[#E7E0D5] hover:border-[#174F4B]/30 hover:text-[#263746]"
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visibleFeatures.map((feature, index) => (
          <FeatureCard key={feature.id} feature={feature} detailed index={index} />
        ))}
      </div>
    </div>
  );
}
