import React from "react";
import { siteConfig } from "@/config/site";

interface BrandLogoProps {
  showTagline?: boolean;
  size?: "sm" | "md";
  tone?: "dark" | "light";
}

export function BrandLogo({
  showTagline = false,
  size = "md",
  tone = "dark",
}: BrandLogoProps) {
  const boxSize = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  const textSize = size === "sm" ? "text-lg" : "text-xl";
  const isLight = tone === "light";

  return (
    <span className="inline-flex items-center gap-3 select-none">
      <span
        className={`${boxSize} rounded-xl flex items-center justify-center border shrink-0 transition-transform duration-300 ${
          isLight
            ? "bg-[#FAF7F0] border-[#E7E0D5]/30"
            : "bg-[#174F4B] border-[#174F4B]/15 shadow-warm-sm"
        }`}
        aria-hidden="true"
      >
        {/* Balanced sphere-over-arch emblem in Warm Ivory, Deep Teal, and Sage */}
        <svg
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-5 w-5"
        >
          <circle
            cx="18"
            cy="10.5"
            r="4.5"
            fill={isLight ? "#174F4B" : "#FAF7F0"}
          />
          <circle
            cx="16.7"
            cy="9.2"
            r="1.2"
            fill={isLight ? "#263746" : "#DCE7DF"}
          />
          <path
            d="M7.5 29C7.5 22.6487 12.201 17.5 18 17.5C23.799 17.5 28.5 22.6487 28.5 29"
            stroke={isLight ? "#174F4B" : "#FAF7F0"}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M12.2 29C12.2 25.5206 14.7967 22.7 18 22.7C21.2033 22.7 23.8 25.5206 23.8 29"
            stroke={isLight ? "#48565C" : "#DCE7DF"}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`${textSize} font-extrabold tracking-tight ${
            isLight ? "text-[#FAF7F0]" : "text-[#263746]"
          }`}
        >
          Goreflexa<span className={isLight ? "text-[#89C4BD]" : "text-[#174F4B]"}>.</span>
        </span>
        {showTagline && (
          <span
            className={`text-[10px] font-bold tracking-[0.14em] uppercase mt-1 ${
              isLight ? "text-[#DCE7DF]" : "text-[#48565C]"
            }`}
          >
            {siteConfig.shortTagline}
          </span>
        )}
      </span>
    </span>
  );
}
