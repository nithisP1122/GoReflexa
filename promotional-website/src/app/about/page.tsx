import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Compass,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { siteConfig } from "@/config/site";
import { PageHeader } from "@/components/ui/PageHeader";
import { Container } from "@/components/ui/MotionPrimitives";
import { DownloadSection } from "@/components/sections/DownloadSection";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Built in Hyderabad by Nithin Mudavath, Goreflexa brings invite-only social sharing, structured habit planning, Daily Lifestyle Scheduling, and accountability tools together. Goreflexa — Where Privacy Meets Purpose.",
  alternates: { canonical: "/about" },
};

const visionShifts = [
  {
    icon: Lock,
    from: "Public Attention",
    to: "Protected Personal Space",
    description:
      "Connect exclusively with people you genuinely know via permanent 8-digit User IDs—eliminating unwanted interactions and algorithmic noise.",
  },
  {
    icon: Clock,
    from: "Passive Consumption",
    to: "Purposeful Time Management",
    description:
      "Social media should complement life rather than consume it. Integrated Daily Lifestyle Scheduling keeps your hours intentional and balanced.",
  },
  {
    icon: ShieldCheck,
    from: "Public Performance",
    to: "Consistent Everyday Progress",
    description:
      "Build sustainable routines with structured habit planning, evening proof verification, and transparent Honor Points without public pressure.",
  },
];

const guidingPrinciples = [
  {
    icon: Lock,
    title: "Friends-Only Privacy",
    description:
      "Permanent 8-digit numeric User IDs and 8-digit Huddle codes ensure you connect strictly with people you choose—never random public feeds.",
  },
  {
    icon: ShieldCheck,
    title: "Integrity & Real Proof",
    description:
      "Scheduled tasks are verified through photo, video, or reflection proof during the daily 6:00 PM window, earning fair +10 Honor Points.",
  },
  {
    icon: Compass,
    title: "Clarity Over Chaos",
    description:
      "Daily, weekly, and monthly habits, integrated alarms, and pending vs. completed states live inside one calm, structured workspace.",
  },
  {
    icon: Sparkles,
    title: "Intentional Companionship",
    description:
      "Built-in companions Rosie & Leo encourage daily consistency while thoughtful AI routine guidance develops responsibly alongside real friends.",
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About Goreflexa"
        title="Goreflexa — Where Privacy Meets Purpose."
        description="Built in Hyderabad by entrepreneur Nithin Mudavath to shape a more intentional direction for social networking—where privacy, meaningful connections, and personal growth come first."
        meta={`Built in ${siteConfig.foundedOrigin} • Founder: ${siteConfig.founder}`}
      />

      {/* Founder & Core Story */}
      <section className="py-18 sm:py-22 bg-[#F5F0E6] border-b border-[#E7E0D5]">
        <Container>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#DCE7DF]/80 border border-[#174F4B]/15 text-[#174F4B] text-xs font-semibold">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Origin &amp; Vision • {siteConfig.foundedOrigin}</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-semibold text-[#263746] leading-snug">
                A New Direction for Social Networking and Everyday Growth
              </h2>

              <p className="text-base text-[#48565C] leading-relaxed">
                Goreflexa is being built in Hyderabad by{" "}
                <strong className="font-semibold text-[#263746]">
                  {siteConfig.founder}
                </strong>
                , an entrepreneur driven by the vision of shaping a new direction
                for social networking—one where privacy, meaningful connections, and
                personal growth take precedence over public attention.
              </p>

              <p className="text-base text-[#48565C] leading-relaxed">
                With a clear belief that{" "}
                <strong className="font-semibold text-[#263746]">
                  social media should complement life rather than consume it
                </strong>
                , Goreflexa brings together invite-only social sharing, structured
                habit planning, Daily Lifestyle Scheduling, and accountability tools
                within one thoughtfully designed platform.
              </p>

              <p className="text-base text-[#48565C] leading-relaxed">
                More than just a social application, Goreflexa is envisioned as a
                private digital environment where people can connect with those they
                genuinely know, protect their personal space, use their time more
                purposefully, and build consistent routines without the distractions
                of unwanted interactions or the pressure of public performance.
              </p>

              <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 space-y-3 shadow-warm-sm">
                <h3 className="text-base font-bold text-[#263746] flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#174F4B]" aria-hidden="true" />
                  <span>Redefining Connection, Time &amp; Everyday Progress</span>
                </h3>
                <p className="text-sm text-[#48565C] leading-relaxed">
                  Through this vision, {siteConfig.founder} aims to introduce a more
                  intentional and refined social experience—redefining how people
                  connect, manage their time, and make measurable progress in their
                  everyday lives.
                </p>
              </div>
            </div>

            {/* Right Column: 3D Privacy Sculpture + Founder Card */}
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-4 shadow-warm-sm">
                <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-[#FAF7F0] border border-[#E7E0D5]">
                  <Image
                    src="/images/privacy-3d-emblem.jpg"
                    alt="Minimalist 3D privacy sanctuary sculpture in Deep Teal and Warm Stone"
                    fill
                    sizes="(max-width: 1024px) 100vw, 420px"
                    className="object-cover"
                  />
                </div>
              </div>

              <div className="rounded-3xl bg-[#174F4B] text-[#FAF7F0] p-7 sm:p-8 space-y-6 shadow-warm-md">
                <div className="flex items-center gap-3.5 pb-5 border-b border-[#FAF7F0]/15">
                  <span className="h-12 w-12 rounded-2xl bg-[#FAF7F0] text-[#174F4B] text-base font-bold font-display flex items-center justify-center shrink-0">
                    NM
                  </span>
                  <div>
                    <p className="text-base font-bold text-[#FAF7F0]">
                      {siteConfig.founder}
                    </p>
                    <p className="text-xs text-[#DCE7DF]">
                      Founder &amp; Entrepreneur • {siteConfig.foundedOrigin}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#DCE7DF]">
                    Brand Promise
                  </p>
                  <blockquote className="text-xl sm:text-2xl font-semibold font-display leading-snug">
                    &ldquo;{siteConfig.aboutTagline}&rdquo;
                  </blockquote>
                  <p className="text-xs font-mono tracking-wider text-[#DCE7DF] pt-1">
                    {siteConfig.tagline}
                  </p>
                </div>

                <div className="pt-2 flex flex-wrap gap-3">
                  <Link
                    href="/features"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FAF7F0] text-[#174F4B] text-xs font-semibold hover:bg-[#DCE7DF] transition-colors"
                  >
                    <span>Explore Features</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/contact"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FAF7F0]/12 text-[#FAF7F0] text-xs font-semibold hover:bg-[#FAF7F0]/20 transition-colors"
                  >
                    <span>Contact Our Team</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Three Paradigm Shifts */}
      <section className="py-18 sm:py-22 bg-[#FAF7F0] border-b border-[#E7E0D5]">
        <Container>
          <div className="max-w-2xl mb-12 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#174F4B]">
              An Intentional Shift
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#263746]">
              How Goreflexa Reimagines Digital Space
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {visionShifts.map((shift) => {
              const Icon = shift.icon;
              return (
                <div
                  key={shift.to}
                  className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 sm:p-7 space-y-4 shadow-warm-sm"
                >
                  <span className="h-11 w-11 rounded-2xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#48565C] line-through">
                      {shift.from}
                    </p>
                    <h3 className="text-lg font-semibold text-[#263746]">{shift.to}</h3>
                  </div>
                  <p className="text-sm text-[#48565C] leading-relaxed">
                    {shift.description}
                  </p>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      {/* Four Guiding Principles */}
      <section className="py-18 sm:py-22 bg-[#F5F0E6] border-b border-[#E7E0D5]">
        <Container>
          <div className="max-w-2xl mb-12 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#174F4B]">
              Our Four Guiding Principles
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#263746]">
              How Every Product Decision Is Made
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {guidingPrinciples.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 space-y-3 shadow-warm-sm"
                >
                  <span className="h-10 w-10 rounded-2xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-lg font-semibold text-[#263746]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#48565C] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      <DownloadSection />
    </>
  );
}
