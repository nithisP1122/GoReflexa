"use client";

import React, { useState } from "react";
import {
  Camera,
  Heart,
  KeyRound,
  Lock,
  MessageCircle,
  PhoneCall,
  UserCheck,
  Users,
} from "lucide-react";
import { Container, Reveal } from "@/components/ui/MotionPrimitives";
import { SectionHeading } from "@/components/ui/SectionHeading";

type SocialView = "feed" | "connections";

export function SocialNetworkingSection() {
  const [view, setView] = useState<SocialView>("feed");

  return (
    <section
      id="social-networking"
      className="py-22 sm:py-28 bg-[#FAF7F0] border-b border-[#E7E0D5]"
    >
      <Container>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Interactive Private Feed / Connections Preview */}
          <Reveal className="lg:col-span-7 order-2 lg:order-1">
            <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] shadow-warm-md overflow-hidden">
              <div className="px-6 py-4 bg-[#FFFDF8] border-b border-[#E7E0D5] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="h-9 w-9 rounded-xl bg-[#DCE7DF] border border-[#174F4B]/15 text-[#174F4B] flex items-center justify-center">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#48565C]">
                      Friends-Only Workspace
                    </p>
                    <h3 className="text-base font-bold text-[#263746]">
                      Private Social Feed &amp; 24h Notes
                    </h3>
                  </div>
                </div>

                <div
                  className="inline-flex p-1 rounded-full bg-[#F5F0E6] border border-[#E7E0D5]"
                  role="tablist"
                  aria-label="Social workspace preview tabs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={view === "feed"}
                    onClick={() => setView("feed")}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      view === "feed"
                        ? "bg-[#174F4B] text-[#FAF7F0]"
                        : "text-[#48565C] hover:text-[#263746]"
                    }`}
                  >
                    Feed &amp; Stories
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={view === "connections"}
                    onClick={() => setView("connections")}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      view === "connections"
                        ? "bg-[#174F4B] text-[#FAF7F0]"
                        : "text-[#48565C] hover:text-[#263746]"
                    }`}
                  >
                    8-Digit ID &amp; Huddles
                  </button>
                </div>
              </div>

              {view === "feed" ? (
                <div className="p-6 space-y-5">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#263746]">
                        24-Hour Notes &amp; Capture the Moment
                      </span>
                      <span className="text-[#48565C]">
                        Visible strictly to accepted friends
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-2xl bg-[#DCE7DF]/70 border border-[#174F4B]/15 p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#263746]">
                            Rohan
                          </span>
                          <span className="font-mono text-[10px] text-[#174F4B]">
                            2h ago
                          </span>
                        </div>
                        <p className="text-xs text-[#263746]/85 leading-snug">
                          &ldquo;Wrapped morning deep work early—ready for gym.&rdquo;
                        </p>
                      </div>
                      <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#263746]">
                            Ananya
                          </span>
                          <span className="font-mono text-[10px] text-[#48565C]">
                            5h ago
                          </span>
                        </div>
                        <p className="text-xs text-[#48565C] leading-snug">
                          &ldquo;Day 12 reading streak captured before work.&rdquo;
                        </p>
                      </div>
                      <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#263746]">
                            Kabir
                          </span>
                          <span className="font-mono text-[10px] text-[#48565C]">
                            8h ago
                          </span>
                        </div>
                        <p className="text-xs text-[#48565C] leading-snug">
                          &ldquo;Evening study Huddle open at 8:30 PM.&rdquo;
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="h-9 w-9 rounded-full bg-[#174F4B] text-[#FAF7F0] text-xs font-bold flex items-center justify-center">
                          AN
                        </span>
                        <div>
                          <p className="text-sm font-bold text-[#263746]">
                            Ananya Nair
                          </p>
                          <p className="text-[11px] font-mono text-[#48565C]">
                            ID: 84920194 • Accepted Friend
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#FFFDF8] border border-[#E7E0D5] text-[11px] font-semibold text-[#174F4B]">
                        Habit Milestone
                      </span>
                    </div>

                    <div className="rounded-xl bg-[#FFFDF8] border border-[#E7E0D5] p-4 flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#263746]">
                          Morning 5K Loop &amp; Hydration Check-In
                        </p>
                        <p className="text-xs text-[#48565C]">
                          Cropped photo update shared privately with friends—never
                          visible to strangers or search engines.
                        </p>
                      </div>
                      <span className="h-10 w-10 rounded-xl bg-[#DCE7DF] text-[#174F4B] flex items-center justify-center shrink-0">
                        <Camera className="h-5 w-5" aria-hidden="true" />
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#48565C] pt-1">
                      <div className="flex items-center gap-4">
                        <span className="inline-flex items-center gap-1 font-medium text-[#263746]">
                          <Heart className="h-3.5 w-3.5 text-[#174F4B]" aria-hidden="true" />
                          React
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-[#263746]">
                          <MessageCircle className="h-3.5 w-3.5 text-[#174F4B]" aria-hidden="true" />
                          Friend Comment
                        </span>
                      </div>
                      <span className="text-[11px]">Private Circle Only</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-6 space-y-4">
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#48565C]">
                        Direct 8-Digit User ID Lookup
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#DCE7DF] text-[#174F4B] text-[11px] font-semibold">
                        No Public Directory
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="flex-1 px-4 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E7E0D5] font-mono text-sm text-[#263746] flex items-center justify-between">
                        <span>58392014</span>
                        <span className="text-[11px] font-sans text-[#48565C]">
                          Exact 8-digit match
                        </span>
                      </div>
                      <span className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#174F4B] text-[#FAF7F0] text-xs font-semibold">
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Send Request</span>
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 space-y-2">
                      <div className="flex items-center gap-2 text-[#263746]">
                        <Users className="h-4 w-4 text-[#174F4B]" aria-hidden="true" />
                        <h4 className="text-sm font-bold">Friends-Only Huddles</h4>
                      </div>
                      <p className="text-xs text-[#48565C] leading-relaxed">
                        Create accountability Huddles inside Messages or join a
                        friend&apos;s Huddle using its permanent 8-digit Huddle code.
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 space-y-2">
                      <div className="flex items-center gap-2 text-[#263746]">
                        <PhoneCall className="h-4 w-4 text-[#174F4B]" aria-hidden="true" />
                        <h4 className="text-sm font-bold">1-on-1 Audio &amp; Video</h4>
                      </div>
                      <p className="text-xs text-[#48565C] leading-relaxed">
                        Place real-time WebRTC audio and video check-in calls
                        strictly with accepted friends, alongside Clear/Delete Chat
                        DMs.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Reveal>

          {/* Right Narrative */}
          <Reveal className="lg:col-span-5 order-1 lg:order-2 space-y-6" delay={0.08}>
            <SectionHeading
              align="left"
              eyebrow="Meaningful Connections"
              title="Share Moments With Real Friends—Zero Stranger Noise"
              description="Goreflexa is intentionally built without public search directories or algorithmic feeds. Share photos, videos, Stories, and 24-hour Notes strictly with people connected by unique User IDs."
            />

            <ul className="space-y-4 pt-2 text-sm text-[#263746]">
              <li className="flex items-start gap-3">
                <span className="h-7 w-7 rounded-xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0 mt-0.5">
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>
                  <strong className="text-[#263746]">Direct ID sharing:</strong>{" "}
                  Your permanent 8-digit numeric ID keeps connections personal and
                  intentional.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="h-7 w-7 rounded-xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0 mt-0.5">
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>
                  <strong className="text-[#263746]">Photos, videos &amp; 24h Notes:</strong>{" "}
                  Capture daily highlights in Social Feed without cluttering your
                  profile gallery.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="h-7 w-7 rounded-xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center shrink-0 mt-0.5">
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>
                  <strong className="text-[#263746]">Messages &amp; Huddles:</strong>{" "}
                  Coordinate privately via DMs, Huddles, and 1-on-1 voice/video
                  check-ins.
                </span>
              </li>
            </ul>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
