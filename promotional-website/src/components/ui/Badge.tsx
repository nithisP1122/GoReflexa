import React from "react";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  variant?: "default" | "cherry" | "green" | "charcoal" | "outline";
  className?: string;
  withDot?: boolean;
}

export function Badge({
  children,
  variant = "default",
  className = "",
  withDot = false,
  ...props
}: BadgeProps) {
  const variantStyles = {
    default: "bg-[#1A1A1D] text-[#A5A8AE] border-[#2C2D31]",
    cherry: "bg-[#A63D46]/15 text-[#E5A3A9] border-[#A63D46]/40",
    green: "bg-[#A63D46]/15 text-[#E5A3A9] border-[#A63D46]/40",
    charcoal: "bg-[#141416] text-white border-[#2C2D31]",
    outline: "bg-transparent text-[#8A8D93] border-[#2C2D31]",
  }[variant];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tracking-wider uppercase border transition-colors ${variantStyles} ${className}`}
      {...props}
    >
      {withDot && (
        <span className="w-1.5 h-1.5 rounded-full bg-[#A63D46]" />
      )}
      {children}
    </span>
  );
}
