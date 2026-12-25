import React from "react";
import {
  CalendarCheck2,
  Check,
  Flame,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import type { FeatureCategory } from "@/data/goreflexa";

const iconMap = {
  users: Users,
  calendar: CalendarCheck2,
  "shield-check": ShieldCheck,
  flame: Flame,
  "message-square": MessageSquareText,
  sparkles: Sparkles,
};

interface FeatureCardProps {
  feature: FeatureCategory;
  detailed?: boolean;
  index?: number;
}

export function FeatureCard({
  feature,
  detailed = false,
  index,
}: FeatureCardProps) {
  const Icon = iconMap[feature.iconName];
  const isLive = feature.status === "Live in App";

  return (
    <article className="group h-full flex flex-col rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 sm:p-8 hover:border-[#174F4B]/35 hover:-translate-y-1 transition-all duration-300 shadow-warm-sm hover:shadow-warm-md">
      <div className="flex items-start justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-[#DCE7DF]/75 border border-[#174F4B]/12 flex items-center justify-center text-[#174F4B] shrink-0 group-hover:bg-[#174F4B] group-hover:text-[#FAF7F0] transition-colors duration-300">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          {typeof index === "number" && (
            <span className="font-mono text-xs font-semibold text-[#48565C]">
              {String(index + 1).padStart(2, "0")}
            </span>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border ${
            isLive
              ? "bg-[#DCE7DF]/75 text-[#174F4B] border-[#174F4B]/15"
              : "bg-[#FAF7F0] text-[#48565C] border-[#E7E0D5]"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isLive ? "bg-[#174F4B]" : "bg-[#48565C]"
            }`}
            aria-hidden="true"
          />
          {feature.status}
        </span>
      </div>

      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#48565C] mb-1.5">
        {feature.categoryLabel}
      </p>
      <h3 className="text-xl sm:text-[1.35rem] font-semibold text-[#263746] mb-3 leading-snug">
        {feature.title}
      </h3>
      <p className="text-sm text-[#48565C] leading-relaxed mb-6">
        {detailed ? feature.detailedDescription : feature.shortDescription}
      </p>

      <ul className="mt-auto pt-5 border-t border-[#E7E0D5]/80 space-y-2.5">
        {feature.highlights.slice(0, detailed ? 5 : 3).map((item) => (
          <li
            key={item}
            className="flex items-start gap-2.5 text-xs sm:text-sm text-[#263746]"
          >
            <span className="h-4.5 w-4.5 rounded-full bg-[#DCE7DF] text-[#174F4B] flex items-center justify-center shrink-0 mt-0.5">
              <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
            </span>
            <span className="leading-snug">{item}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}
