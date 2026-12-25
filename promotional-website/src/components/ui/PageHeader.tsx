import React from "react";
import { Container } from "@/components/ui/MotionPrimitives";

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description: string;
  meta?: string;
}

export function PageHeader({ eyebrow, title, description, meta }: PageHeaderProps) {
  return (
    <section className="relative overflow-hidden bg-[#FAF7F0] border-b border-[#E7E0D5] bg-warm-grid">
      <div
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(220,231,223,0.45),transparent_55%)] pointer-events-none"
        aria-hidden="true"
      />
      <Container className="relative py-16 sm:py-22">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#DCE7DF]/80 border border-[#174F4B]/15 text-[#174F4B] text-xs font-semibold uppercase tracking-wider">
            <span
              className="h-1.5 w-1.5 rounded-full bg-[#174F4B]"
              aria-hidden="true"
            />
            <span>{eyebrow}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-[#263746] leading-[1.12]">
            {title}
          </h1>
          <p className="text-base sm:text-lg text-[#48565C] leading-relaxed">
            {description}
          </p>
          {meta && (
            <p className="text-xs font-mono text-[#174F4B] pt-1">{meta}</p>
          )}
        </div>
      </Container>
    </section>
  );
}
