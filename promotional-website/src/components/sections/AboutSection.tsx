import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Lock,
  MapPin,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { siteConfig } from "@/config/site";
import { Container, Reveal } from "@/components/ui/MotionPrimitives";
import { SectionHeading } from "@/components/ui/SectionHeading";

const visionPillars = [
  {
    icon: Lock,
    title: "Privacy Over Public Attention",
    detail:
      "Invite-only social sharing with people you genuinely know—protecting your personal space without stranger feeds.",
  },
  {
    icon: Compass,
    title: "Complement Life, Never Consume It",
    detail:
      "Purposeful Daily Lifestyle Scheduling and structured habit planning designed to give you back your time.",
  },
  {
    icon: ShieldCheck,
    title: "Progress Without Performance",
    detail:
      "Build consistent routines and real accountability without unwanted interactions or the pressure of public performance.",
  },
];

export function AboutSection() {
  return (
    <section
      id="about"
      className="py-22 sm:py-28 bg-[#FAF7F0] border-b border-[#E7E0D5]"
    >
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="About Goreflexa"
            title="Goreflexa — Where Privacy Meets Purpose."
            description="Built in Hyderabad by Nithin Mudavath to shape a new direction for social networking—one where privacy, meaningful connections, and personal growth take precedence over public attention."
          />
        </Reveal>

        {/* Founder Vision & 3D Privacy Sanctuary Composition */}
        <Reveal delay={0.05} className="mt-14">
          <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-7 sm:p-10 lg:p-12 shadow-warm-sm">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              <div className="lg:col-span-7 space-y-5">
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#DCE7DF]/80 border border-[#174F4B]/15 text-[#174F4B] text-xs font-semibold">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Built in {siteConfig.foundedOrigin}</span>
                </div>

                <h3 className="text-2xl sm:text-3xl font-semibold text-[#263746] leading-snug">
                  Social media should complement your life—not consume it.
                </h3>

                <p className="text-base text-[#48565C] leading-relaxed">
                  Goreflexa is being built in Hyderabad by entrepreneur{" "}
                  <strong className="font-semibold text-[#263746]">
                    {siteConfig.founder}
                  </strong>{" "}
                  with a clear conviction: digital spaces should strengthen real
                  relationships and personal discipline instead of competing for
                  public attention. Goreflexa brings together invite-only social
                  sharing, structured habit planning, Daily Lifestyle Scheduling,
                  and accountability tools within one thoughtfully designed
                  platform.
                </p>

                <p className="text-base text-[#48565C] leading-relaxed">
                  More than just a social application, Goreflexa is envisioned as a
                  private digital environment where people connect with those they
                  genuinely know, protect their personal space, use their time more
                  purposefully, and build consistent routines without unwanted
                  interactions or the pressure of public performance.
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-4">
                  <Link
                    href="/about"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#174F4B] text-[#FAF7F0] text-sm font-semibold hover:bg-[#1F635D] transition-colors shadow-warm-sm"
                  >
                    <span>Read Full Story &amp; Principles</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <span className="text-xs font-semibold text-[#174F4B] tracking-wide">
                    {siteConfig.aboutTagline}
                  </span>
                </div>
              </div>

              {/* Right: 3D Privacy Sculpture + Founder Pillar Card */}
              <div className="lg:col-span-5 space-y-5">
                <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 sm:p-5 space-y-5">
                  <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#FAF7F0] border border-[#E7E0D5]">
                    <Image
                      src="/images/privacy-3d-emblem.jpg"
                      alt="Minimalist 3D sculpture symbolizing Goreflexa's private sanctuary and protected user circle"
                      fill
                      sizes="(max-width: 1024px) 100vw, 420px"
                      className="object-cover"
                    />
                  </div>

                  <div className="flex items-center gap-3.5 pb-4 border-b border-[#E7E0D5]">
                    <span className="h-11 w-11 rounded-2xl bg-[#174F4B] text-[#FAF7F0] text-sm font-bold font-display flex items-center justify-center shrink-0">
                      NM
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#263746]">
                        {siteConfig.founder}
                      </p>
                      <p className="text-xs text-[#48565C]">
                        Founder, {siteConfig.brandName} • {siteConfig.foundedOrigin}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {visionPillars.map((pillar) => {
                      const Icon = pillar.icon;
                      return (
                        <div key={pillar.title} className="flex items-start gap-3">
                          <span className="h-7 w-7 rounded-xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0 mt-0.5">
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#263746]">
                              {pillar.title}
                            </p>
                            <p className="text-xs text-[#48565C] leading-relaxed mt-0.5">
                              {pillar.detail}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>

        {/* Contrast Cards */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <Reveal className="lg:col-span-6" delay={0.08}>
            <div className="h-full rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-7 sm:p-8 flex flex-col justify-between space-y-6 shadow-warm-sm">
              <div className="space-y-3">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F5F0E6] text-[#48565C] text-xs font-semibold border border-[#E7E0D5]">
                  Conventional Platforms
                </span>
                <h3 className="text-xl sm:text-2xl font-semibold text-[#263746]">
                  Why public feeds and isolated trackers fall short
                </h3>
                <p className="text-sm text-[#48565C] leading-relaxed">
                  Open social platforms reward performative posting to strangers,
                  while standalone checklists rely on empty self-taps detached from
                  real accountability.
                </p>
              </div>

              <ul className="space-y-3 pt-4 border-t border-[#E7E0D5] text-sm text-[#48565C]">
                <li className="flex items-start gap-2.5">
                  <XCircle
                    className="h-4 w-4 text-[#48565C] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>Public discovery feeds invite distraction and noise</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <XCircle
                    className="h-4 w-4 text-[#48565C] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>Unverified checkbox tapping creates fragile habits</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <XCircle
                    className="h-4 w-4 text-[#48565C] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>Daily schedules and close friends sit in separate apps</span>
                </li>
              </ul>
            </div>
          </Reveal>

          <Reveal className="lg:col-span-6" delay={0.12}>
            <div className="h-full rounded-3xl bg-[#174F4B] text-[#FAF7F0] p-7 sm:p-8 flex flex-col justify-between space-y-6 shadow-warm-md">
              <div className="space-y-3">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FAF7F0]/12 border border-[#FAF7F0]/15 text-[#DCE7DF] text-xs font-semibold">
                  The Goreflexa Environment
                </span>
                <h3 className="text-xl sm:text-2xl font-semibold text-[#FAF7F0]">
                  Intentional connection paired with verified daily progress
                </h3>
                <p className="text-sm text-[#DCE7DF]/90 leading-relaxed">
                  Goreflexa redefines how you connect, manage your time, and make
                  progress—combining invite-only 8-digit IDs, Daily Lifestyle
                  Scheduling, and verified Honor Points in one calm workspace.
                </p>
              </div>

              <ul className="space-y-3 pt-4 border-t border-[#FAF7F0]/15 text-sm text-[#FAF7F0]/90">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="h-4 w-4 text-[#DCE7DF] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Invite-only 8-digit User IDs: zero public profiles or strangers
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="h-4 w-4 text-[#DCE7DF] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Daily Lifestyle Scheduling with alarms and 6 PM proof verification
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="h-4 w-4 text-[#DCE7DF] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Private Social Feed, 24h Notes, DMs, Huddles &amp; +10 HP milestones
                  </span>
                </li>
              </ul>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
