import type { Metadata } from "next";
import { CheckCircle2, Download, ExternalLink, Laptop, ShieldCheck, Smartphone } from "lucide-react";
import { siteConfig } from "@/config/site";
import { PageHeader } from "@/components/ui/PageHeader";
import { Container } from "@/components/ui/MotionPrimitives";
import { StoreButtons } from "@/components/ui/StoreButtons";

export const metadata: Metadata = {
  title: "Download App",
  description:
    "Download or install Goreflexa across Android, iPhone Safari PWA, Windows Chrome/Edge, or open the responsive Web Application.",
  alternates: { canonical: "/download" },
};

export default function DownloadPage() {
  const dist = siteConfig.directDistribution;

  return (
    <>
      <PageHeader
        eyebrow="Cross-Platform Access"
        title="Get Goreflexa on Your Devices"
        description="Access My Habits, integrated alarms, 6:00 PM proof verification, friends-only Social Feed, 24h Notes, Direct Messages, and Huddles everywhere."
      />

      {/* Store Buttons & Web App */}
      <section className="py-16 bg-[#F5F0E6] border-b border-[#E7E0D5]">
        <Container>
          <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-warm-sm">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-xl sm:text-2xl font-semibold text-[#263746]">
                App Store &amp; Instant Web Access
              </h2>
              <p className="text-sm text-[#48565C] leading-relaxed">
                Google Play and Apple App Store buttons use configurable store links
                in site configuration. You can also launch the live Web App or
                install our direct builds below immediately.
              </p>
            </div>
            <StoreButtons variant="light" />
          </div>
        </Container>
      </section>

      {/* Platform Cards */}
      <section className="py-18 sm:py-22 bg-[#FAF7F0] border-b border-[#E7E0D5]">
        <Container>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Android Direct APK */}
            <article
              id="android-apk"
              className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-7 flex flex-col justify-between space-y-6 shadow-warm-sm"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="h-11 w-11 rounded-2xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center">
                    <Smartphone className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[#DCE7DF]/80 text-[#174F4B] text-xs font-semibold border border-[#174F4B]/15">
                    Signed Release APK
                  </span>
                </div>

                <div>
                  <h2 className="text-xl font-semibold text-[#263746]">
                    Android Direct Build
                  </h2>
                  <p className="text-sm text-[#48565C] mt-1 leading-relaxed">
                    Official signed release package ({dist.androidVersion}) with
                    native habit reminders, camera check-ins, Messages, and Huddles.
                  </p>
                </div>

                <dl className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#48565C]">Package ID</dt>
                    <dd className="font-mono font-medium text-[#263746]">
                      {dist.androidPackageId}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#48565C]">File Size</dt>
                    <dd className="font-mono font-medium text-[#263746]">
                      {dist.androidFileSize}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#48565C]">Compatibility</dt>
                    <dd className="font-medium text-[#263746]">
                      {dist.androidMinOs}
                    </dd>
                  </div>
                </dl>
              </div>

              <a
                href={dist.androidApkUrl}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#174F4B] text-[#FAF7F0] text-sm font-semibold hover:bg-[#1F635D] transition-colors"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download APK ({dist.androidFileSize})</span>
              </a>
            </article>

            {/* iPhone Safari PWA */}
            <article
              id="ios-pwa"
              className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-7 flex flex-col justify-between space-y-6 shadow-warm-sm"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="h-11 w-11 rounded-2xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center">
                    <Smartphone className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[#DCE7DF]/80 text-[#174F4B] text-xs font-semibold border border-[#174F4B]/15">
                    iOS 16.4+ PWA
                  </span>
                </div>

                <div>
                  <h2 className="text-xl font-semibold text-[#263746]">
                    iPhone &amp; iPad (Safari PWA)
                  </h2>
                  <p className="text-sm text-[#48565C] mt-1 leading-relaxed">
                    Run Goreflexa as a standalone full-screen Home Screen app with
                    Web Push support on iOS 16.4+.
                  </p>
                </div>

                <ol className="space-y-2.5 text-sm text-[#263746] list-decimal list-inside">
                  <li>
                    Open{" "}
                    <span className="font-mono text-xs text-[#174F4B]">
                      app.goreflexa.com
                    </span>{" "}
                    in Apple Safari.
                  </li>
                  <li>Tap the Share icon in the browser bar.</li>
                  <li>Select &ldquo;Add to Home Screen&rdquo; and tap Add.</li>
                  <li>Launch from Home Screen and allow notifications.</li>
                </ol>
              </div>

              <a
                href={dist.webAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#FAF7F0] text-[#263746] border border-[#E7E0D5] text-sm font-semibold hover:bg-[#DCE7DF]/50 transition-colors"
              >
                <span>Open in Safari</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </article>

            {/* Desktop PWA */}
            <article className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-7 flex flex-col justify-between space-y-6 shadow-warm-sm">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="h-11 w-11 rounded-2xl bg-[#DCE7DF] border border-[#174F4B]/12 text-[#174F4B] flex items-center justify-center">
                    <Laptop className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[#DCE7DF]/80 text-[#174F4B] text-xs font-semibold border border-[#174F4B]/15">
                    Desktop Web &amp; PWA
                  </span>
                </div>

                <div>
                  <h2 className="text-xl font-semibold text-[#263746]">
                    Windows &amp; macOS Browser App
                  </h2>
                  <p className="text-sm text-[#48565C] mt-1 leading-relaxed">
                    Use Goreflexa in any modern desktop browser or pin it as a
                    lightweight app window in Chrome or Microsoft Edge.
                  </p>
                </div>

                <ul className="space-y-2.5 text-sm text-[#263746]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>Click the Install icon in the Chrome or Edge address bar</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>Pin directly to Taskbar or Dock for instant check-ins</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>Enable Web Push alerts for habit alarms and calls</span>
                  </li>
                </ul>
              </div>

              <a
                href={dist.webAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#FAF7F0] text-[#263746] border border-[#E7E0D5] text-sm font-semibold hover:bg-[#DCE7DF]/50 transition-colors"
              >
                <span>Launch Web App</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </article>
          </div>
        </Container>
      </section>

      {/* Checksum Transparency */}
      <section className="py-16 bg-[#F5F0E6]">
        <Container>
          <div className="rounded-3xl bg-[#FFFDF8] border border-[#E7E0D5] p-6 sm:p-8 space-y-4 shadow-warm-sm">
            <div className="flex items-center gap-2.5 text-[#263746]">
              <ShieldCheck className="h-5 w-5 text-[#174F4B]" aria-hidden="true" />
              <h2 className="text-lg font-semibold">
                Android APK Release Integrity &amp; Signing Details
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 space-y-1">
                <p className="font-semibold text-[#48565C] uppercase tracking-wider">
                  Signing Certificate Subject
                </p>
                <p className="font-mono text-[#263746] break-all">
                  {dist.certSubject}
                </p>
              </div>
              <div className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 space-y-1">
                <p className="font-semibold text-[#48565C] uppercase tracking-wider">
                  APK File SHA-256 Checksum
                </p>
                <p className="font-mono text-[#263746] break-all">
                  {dist.androidSha256}
                </p>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
