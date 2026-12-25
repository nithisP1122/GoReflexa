import React from "react";
import { CalendarRange, Compass, Lightbulb, Sparkles } from "lucide-react";
import { Container, Reveal } from "@/components/ui/MotionPrimitives";
import { SectionHeading } from "@/components/ui/SectionHeading";

const aiCapabilities = [
  {
    icon: CalendarRange,
    title: "AI-Assisted Lifestyle Planning",
    description:
      "Helps structure realistic daily time windows around your existing commitments rather than overloading your calendar.",
  },
  {
    icon: Lightbulb,
    title: "Personalized Productivity Suggestions",
    description:
      "Surfaces thoughtful adjustments when specific routines consistently slip, keeping daily priorities achievable.",
  },
  {
    icon: Compass,
    title: "Intelligent Habit Recommendations",
    description:
      "Suggests incremental habits matched to your current consistency pace, supporting steady long-term progress.",
  },
];

export function AiPersonalizationSection() {
  return (
    <section
      id="ai-personalization"
      className="py-22 sm:py-28 bg-[#F5F0E6] border-b border-[#E7E0D5]"
    >
      <Container>
        <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-7 sm:p-10 lg:p-12 shadow-warm-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <Reveal className="lg:col-span-5 space-y-5">
              <SectionHeading
                align="left"
                eyebrow="AI Personalization Roadmap"
                title="How AI Can Support Better Routines Without Taking Over"
                description="Technology should clarify your day, not overwhelm it. Alongside Goreflexa's existing Rosie & Leo companion check-ins, AI personalization is designed to assist planning while keeping human trust at the center."
              />

              <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 flex items-start gap-3">
                <span className="h-8 w-8 rounded-xl bg-[#DCE7DF] text-[#174F4B] flex items-center justify-center shrink-0">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="text-xs sm:text-sm text-[#48565C] leading-relaxed">
                  <p className="font-semibold text-[#263746]">
                    Transparent Product Note
                  </p>
                  <p className="mt-0.5">
                    Expressive companion check-ins (Rosie &amp; Leo) are live in
                    the app today. Personalized AI routine recommendations are
                    actively designed on our roadmap and introduced carefully as
                    verified workflows mature.
                  </p>
                </div>
              </div>
            </Reveal>

            <div className="lg:col-span-7 grid grid-cols-1 gap-4">
              {aiCapabilities.map((item, index) => {
                const Icon = item.icon;
                return (
                  <Reveal key={item.title} delay={index * 0.06}>
                    <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-5 sm:p-6 flex flex-col sm:flex-row items-start gap-4 hover:border-[#174F4B]/30 transition-colors">
                      <span className="h-11 w-11 rounded-2xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base sm:text-lg font-semibold text-[#263746]">
                            {item.title}
                          </h3>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FFFDF8] border border-[#E7E0D5] text-[10px] font-semibold text-[#48565C]">
                            Planned Capability
                          </span>
                        </div>
                        <p className="text-sm text-[#48565C] leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
