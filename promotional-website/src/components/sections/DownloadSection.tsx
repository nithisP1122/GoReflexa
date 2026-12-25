import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Smartphone } from "lucide-react";
import { siteConfig } from "@/config/site";
import { Container, Reveal } from "@/components/ui/MotionPrimitives";
import { StoreButtons } from "@/components/ui/StoreButtons";

export function DownloadSection() {
  return (
    <section
      id="download"
      className="py-22 sm:py-28 bg-[#FAF7F0] border-b border-[#E7E0D5]"
    >
      <Container>
        <Reveal>
          <div className="rounded-3xl bg-[#174F4B] text-[#FAF7F0] p-8 sm:p-12 lg:p-14 overflow-hidden shadow-warm-lg border border-[#1F635D]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#FAF7F0]/12 border border-[#FAF7F0]/20 text-[#DCE7DF] text-xs font-semibold uppercase tracking-wider">
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Available Across Devices</span>
                </div>

                <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
                  Ready to Build Real Discipline With Trusted Friends?
                </h2>

                <p className="text-sm sm:text-base text-[#DCE7DF]/90 leading-relaxed max-w-2xl">
                  Launch Goreflexa in your browser, install on iPhone via Safari or
                  desktop via Chrome/Edge, or install our official signed Android
                  build while store listings remain cleanly configurable.
                </p>

                <StoreButtons variant="teal" />
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-[#263746]/45 border border-[#FAF7F0]/15 p-6 space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#DCE7DF]">
                    Direct Distribution Ready Today
                  </p>
                  <ul className="space-y-3 text-sm text-[#FAF7F0]/90">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="h-4 w-4 text-[#DCE7DF] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        Responsive Web App live at{" "}
                        <span className="font-mono text-[#FAF7F0]">
                          app.goreflexa.com
                        </span>
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="h-4 w-4 text-[#DCE7DF] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        Official Signed Android APK ({siteConfig.directDistribution.androidVersion})
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="h-4 w-4 text-[#DCE7DF] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        iOS 16.4+ Safari Home Screen &amp; Windows Desktop PWA guides
                      </span>
                    </li>
                  </ul>

                  <div className="pt-2">
                    <Link
                      href="/download"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-[#DCE7DF] hover:text-[#FAF7F0] transition-colors"
                    >
                      <span>Open full Download &amp; Checksum Guide</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
