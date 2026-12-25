import React from "react";

interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  className = "",
}: SectionHeadingProps) {
  const alignment =
    align === "center" ? "text-center mx-auto max-w-2xl" : "text-left max-w-2xl";

  return (
    <div className={`${alignment} space-y-3.5 ${className}`}>
      {eyebrow && (
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#DCE7DF]/75 border border-[#174F4B]/15 text-[#174F4B] text-xs font-semibold tracking-wider uppercase ${
            align === "center" ? "mx-auto" : ""
          }`}
        >
          <span
            className="h-1.5 w-1.5 rounded-full bg-[#174F4B]"
            aria-hidden="true"
          />
          <span>{eyebrow}</span>
        </div>
      )}
      <h2 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold tracking-tight text-[#263746] leading-[1.14]">
        {title}
      </h2>
      {description && (
        <p className="text-base sm:text-lg text-[#48565C] leading-relaxed">
          {description}
        </p>
      )}
    </div>
  );
}
