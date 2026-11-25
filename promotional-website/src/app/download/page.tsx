import React from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Container } from "@/components/ui/Container";
import {
  Download,
  Smartphone,
  Apple,
  Monitor,
  Laptop,
  Globe,
  ShieldCheck,
  ArrowRight,
  Info,
  KeyRound,
  ExternalLink,
  Share2,
  PlusSquare,
} from "lucide-react";

export const metadata = {
  title: "Download & Install GoReflexa – Android, iOS & Windows",
  description:
    "Download the official GoReflexa signed Android APK (v1.0.2 release), install on iPhone via Safari Home Screen PWA, or install on Windows via Microsoft Edge & Chrome.",
};

export default function DownloadPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#0B0B0C] text-white">
      <Navbar />

      <main className="flex-1 py-16 sm:py-24">
        <Container size="wide">
          {/* Header */}
          <div className="max-w-3xl mx-auto text-center space-y-4 mb-16">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#141416] border border-[#2C2D31] text-[#E5A3A9] text-xs font-bold uppercase tracking-wider">
              <Download className="h-3.5 w-3.5 text-[#A63D46]" />
              Official Software Distribution
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-extrabold text-white tracking-tight">
              Download GoReflexa
            </h1>
            <p className="text-sm sm:text-base text-[#A5A8AE] leading-relaxed">
              Experience My Habits, integrated Alarms, friends-only Social Feed &amp; Notes, Direct Messages, Huddles,
              and Audio &amp; Video calls across your devices.
            </p>
          </div>

          {/* Web Access Callout Banner */}
          <div className="max-w-4xl mx-auto mb-12 bg-[#141416] rounded-3xl p-6 sm:p-8 border border-[#2C2D31] flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-[#A63D46] text-white flex items-center justify-center shrink-0">
                <Globe className="h-7 w-7" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#E5A3A9] bg-[#1A1A1D] border border-[#2C2D31] px-2.5 py-0.5 rounded-full inline-block mb-1">
                  Instant Access &bull; Universal Compatibility
                </span>
                <h3 className="text-lg font-serif font-bold text-white">
                  Live Responsive Web Application (PWA)
                </h3>
                <p className="text-xs text-[#A5A8AE] mt-0.5">
                  Access My Habits, alarms, photo &amp; video proofs, 24-hour Notes, Huddles, and messaging from any
                  desktop, iPhone, or Android browser right now.
                </p>
              </div>
            </div>
            <a
              href="https://app.goreflexa.com"
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 px-6 py-3 rounded-xl bg-[#A63D46] text-white hover:bg-[#8F333B] transition text-xs font-bold flex items-center gap-2"
            >
              Open Web Application
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>

          {/* Platform Cards Grid - 4 CARDS PRESERVED */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto items-stretch">
            {/* 1. Android Card - LIVE SIGNED APK */}
            <div className="bg-[#141416] rounded-3xl p-6 border-2 border-[#A63D46] flex flex-col justify-between relative">
              <div className="absolute -top-3 right-6">
                <span className="px-3 py-0.5 rounded-full bg-[#A63D46] text-white text-[10px] font-extrabold uppercase">
                  SIGNED RELEASE APK
                </span>
              </div>

              <div>
                <div className="h-12 w-12 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-[#A63D46] flex items-center justify-center mb-4">
                  <Smartphone className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-serif font-bold text-white">Android</h3>
                <p className="text-xs text-[#A5A8AE] mt-1">Official Signed Release Build</p>

                <div className="mt-5 space-y-2 text-[11px] text-[#A5A8AE] border-t border-[#2C2D31] pt-4">
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Application:</span>
                    <span className="font-semibold text-white">GoReflexa</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Package ID:</span>
                    <span className="font-mono text-[10px] text-white">com.goreflexa.app</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Version:</span>
                    <span className="font-semibold text-white">v1.0.2 (Build 3)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">File Size:</span>
                    <span className="font-semibold text-white">3.91 MB</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Target OS:</span>
                    <span className="font-semibold text-white">Android 5.1+ (API 22-34)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Status:</span>
                    <span className="font-semibold text-[#E5A3A9]">Signed &amp; Ready</span>
                  </div>
                </div>

                <div className="mt-4 p-3 rounded-xl bg-[#0B0B0C] border border-[#2C2D31] text-[10px] text-[#A5A8AE] leading-relaxed">
                  <Info className="h-3.5 w-3.5 text-[#A63D46] inline mr-1" />
                  Direct official signed APK package with camera check-ins, habit reminders, Messages, and Huddles.
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#2C2D31] space-y-2">
                <a
                  href="/downloads/GoReflexa-v1.0.2-release.apk"
                  download="GoReflexa-v1.0.2-release.apk"
                  data-testid="promo-android-apk-download"
                  className="w-full py-3 px-4 rounded-xl bg-[#A63D46] text-white hover:bg-[#8F333B] transition text-xs font-bold text-center flex items-center justify-center gap-2 group"
                >
                  <Download className="h-4 w-4 transition group-hover:-translate-y-0.5" />
                  Download APK (3.91 MB)
                </a>
                <span
                  className="block text-[10px] text-center text-[#8A8D93] font-mono truncate"
                  title="7EA15BEA33FCEDC0E792FE62F98A08A3CA72EB29315B657F989E0CE6F7C632F8"
                >
                  SHA-256: 7EA15B...32F8
                </span>
              </div>
            </div>

            {/* 2. iOS Card - ACTIVE INSTALL ON IPHONE */}
            <div className="bg-[#141416] rounded-3xl p-6 border border-[#2C2D31] hover:border-[#A63D46] transition flex flex-col justify-between relative">
              <div className="absolute -top-3 right-6">
                <span className="px-3 py-0.5 rounded-full bg-[#1A1A1D] text-white text-[10px] font-extrabold uppercase border border-[#2C2D31]">
                  INSTALL ON IPHONE
                </span>
              </div>

              <div>
                <div className="h-12 w-12 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-[#A63D46] flex items-center justify-center mb-4">
                  <Apple className="h-6 w-6" />
                </div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-serif font-bold text-white">iOS</h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#1A1A1D] border border-[#2C2D31] text-[#E5A3A9] text-[10px] font-bold uppercase">
                    Safari PWA
                  </span>
                </div>
                <p className="text-xs text-[#A5A8AE] mt-1">Standalone iOS Home Screen App</p>

                <div className="mt-5 space-y-2 text-[11px] text-[#A5A8AE] border-t border-[#2C2D31] pt-4">
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Target OS:</span>
                    <span className="font-semibold text-white">iOS 16.4+ (Web Push)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Browser:</span>
                    <span className="font-semibold text-white">Apple Safari</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Display:</span>
                    <span className="font-semibold text-white">Standalone (Full Screen)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Status:</span>
                    <span className="font-semibold text-[#E5A3A9]">Live &amp; Supported</span>
                  </div>
                </div>

                <div className="mt-4 p-3 rounded-xl bg-[#0B0B0C] border border-[#2C2D31] text-[11px] text-[#A5A8AE] space-y-1.5">
                  <strong className="text-white block font-bold text-xs">How to Install on iPhone:</strong>
                  <ol className="list-decimal list-inside space-y-1 text-[10px] text-[#A5A8AE] leading-snug">
                    <li>Open the link in <strong className="text-white">Safari</strong>.</li>
                    <li>Tap <strong className="text-white">Share</strong> (<Share2 className="h-3 w-3 inline text-[#A63D46]" />).</li>
                    <li>Select <strong className="text-white">Add to Home Screen</strong> (<PlusSquare className="h-3 w-3 inline text-[#A63D46]" />).</li>
                    <li>Tap <strong className="text-white">Add</strong> and launch from Home Screen.</li>
                  </ol>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#2C2D31] space-y-2">
                <a
                  href="https://app.goreflexa.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="promo-ios-install-link"
                  className="w-full py-3 px-4 rounded-xl bg-[#A63D46] text-white hover:bg-[#8F333B] transition text-xs font-bold text-center flex items-center justify-center gap-2"
                >
                  <Apple className="h-4 w-4" />
                  Install on iPhone
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <span className="block text-[10px] text-center text-[#8A8D93]">
                  Safari Home Screen App &bull; Zero Fee
                </span>
              </div>
            </div>

            {/* 3. Windows Card - ACTIVE INSTALL ON WINDOWS */}
            <div className="bg-[#141416] rounded-3xl p-6 border border-[#2C2D31] hover:border-[#A63D46] transition flex flex-col justify-between relative">
              <div className="absolute -top-3 right-6">
                <span className="px-3 py-0.5 rounded-full bg-[#1A1A1D] text-white text-[10px] font-extrabold uppercase border border-[#2C2D31]">
                  INSTALL ON WINDOWS
                </span>
              </div>

              <div>
                <div className="h-12 w-12 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-[#A63D46] flex items-center justify-center mb-4">
                  <Monitor className="h-6 w-6" />
                </div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-serif font-bold text-white">Windows</h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#1A1A1D] border border-[#2C2D31] text-[#E5A3A9] text-[10px] font-bold uppercase">
                    Edge / Chrome
                  </span>
                </div>
                <p className="text-xs text-[#A5A8AE] mt-1">Desktop App (Edge &amp; Chrome PWA)</p>

                <div className="mt-5 space-y-2 text-[11px] text-[#A5A8AE] border-t border-[#2C2D31] pt-4">
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Platform:</span>
                    <span className="font-semibold text-white">Windows 10 / 11</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Engine:</span>
                    <span className="font-semibold text-white">Microsoft Edge &amp; Chrome</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Disk Footprint:</span>
                    <span className="font-semibold text-white">&lt; 5 MB</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Status:</span>
                    <span className="font-semibold text-[#E5A3A9]">Live &amp; Supported</span>
                  </div>
                </div>

                <div className="mt-4 p-3 rounded-xl bg-[#0B0B0C] border border-[#2C2D31] text-[11px] text-[#A5A8AE] space-y-1.5">
                  <strong className="text-white block font-bold text-xs">How to Install on Windows:</strong>
                  <ol className="list-decimal list-inside space-y-1 text-[10px] text-[#A5A8AE] leading-snug">
                    <li>Open GoReflexa in Edge or Chrome.</li>
                    <li>Click the <strong className="text-white">Install</strong> icon in the address bar.</li>
                    <li>Confirm installation in the prompt.</li>
                    <li>Pin to Taskbar and enable notifications.</li>
                  </ol>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#2C2D31] space-y-2">
                <a
                  href="https://app.goreflexa.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-4 rounded-xl bg-[#A63D46] text-white hover:bg-[#8F333B] transition text-xs font-bold text-center flex items-center justify-center gap-2"
                >
                  <Monitor className="h-4 w-4" />
                  Install on Windows
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <span className="block text-[10px] text-center text-[#8A8D93]">
                  Standalone Window &bull; Pins to Taskbar
                </span>
              </div>
            </div>

            {/* 4. macOS Card - COMING SOON (PRESERVED) */}
            <div className="bg-[#141416] rounded-3xl p-6 border border-[#2C2D31] flex flex-col justify-between">
              <div>
                <div className="h-12 w-12 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-[#8A8D93] flex items-center justify-center mb-4">
                  <Laptop className="h-6 w-6" />
                </div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-serif font-bold text-white">macOS</h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#1A1A1D] border border-[#2C2D31] text-[#A5A8AE] text-[10px] font-bold uppercase">
                    Coming Soon
                  </span>
                </div>
                <p className="text-xs text-[#A5A8AE] mt-1">Native Menu Bar Client</p>

                <div className="mt-5 space-y-2 text-[11px] text-[#A5A8AE] border-t border-[#2C2D31] pt-4">
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Chips:</span>
                    <span className="font-semibold text-white">Apple Silicon &amp; Intel</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Target OS:</span>
                    <span className="font-semibold text-white">macOS 13+</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8A8D93]">Status:</span>
                    <span className="font-semibold text-[#8A8D93]">Coming Soon</span>
                  </div>
                </div>

                <p className="mt-4 text-[11px] text-[#8A8D93] leading-relaxed">
                  Use GoReflexa in Chrome or Safari on macOS today while our dedicated menu bar client is in
                  development.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-[#2C2D31]">
                <button
                  disabled
                  className="w-full py-2.5 px-4 rounded-xl border border-[#2C2D31] text-xs font-semibold text-center text-[#8A8D93] bg-[#0B0B0C] block cursor-not-allowed opacity-80"
                >
                  Coming Soon for macOS
                </button>
              </div>
            </div>
          </div>

          {/* Android APK Safe Installation Guide */}
          <div className="mt-16 max-w-4xl mx-auto bg-[#141416] rounded-3xl p-8 border border-[#2C2D31] space-y-6">
            <div className="border-b border-[#2C2D31] pb-4">
              <h2 className="text-2xl font-serif font-bold text-white">
                Android APK Safe Installation Guide
              </h2>
              <p className="text-xs text-[#A5A8AE] mt-1">
                Follow these 4 steps to install the official signed GoReflexa APK on your Android device:
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-[#A5A8AE]">
              {[
                {
                  n: "1",
                  title: "Download the Signed APK",
                  body: "Tap Download APK (3.91 MB) above to save GoReflexa-v1.0.2-release.apk directly to your device storage.",
                },
                {
                  n: "2",
                  title: "Allow Unknown Apps Permission",
                  body: "If Android prompts about unknown apps, tap Settings and toggle Allow from this source for your browser or file manager.",
                },
                {
                  n: "3",
                  title: "Install Package",
                  body: "Tap Install. Android verifies the official RSA-2048 signature and completes installation while preserving your data.",
                },
                {
                  n: "4",
                  title: "Launch & Sign In",
                  body: "Tap Open to sign in and access My Habits, integrated Alarms, Social Feed & Notes, Direct Messages, and Huddles.",
                },
              ].map((s) => (
                <div key={s.n} className="flex items-start gap-3">
                  <div className="h-7 w-7 rounded-xl bg-[#A63D46] text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {s.n}
                  </div>
                  <div className="space-y-1">
                    <strong className="text-white block text-sm">{s.title}</strong>
                    <p className="text-[11px] leading-relaxed">{s.body}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Cryptographic Verification Details */}
            <div className="p-5 rounded-2xl bg-[#0B0B0C] border border-[#2C2D31] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <KeyRound className="h-4 w-4 text-[#A63D46]" />
                Cryptographic Release Signing Specifications
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-[#A5A8AE]">
                <div>
                  <span className="text-[#8A8D93] block">Signing Certificate Subject:</span>
                  <span className="font-mono text-[10px] text-white block">
                    CN=GoReflexa Production, OU=Mobile Security, O=GoReflexa, L=Bengaluru, ST=Karnataka, C=IN
                  </span>
                </div>
                <div>
                  <span className="text-[#8A8D93] block">Signature Scheme:</span>
                  <span className="font-mono text-[10px] text-white block">
                    APK Signature Scheme v1 &amp; v2 (RSA-2048 / SHA-256)
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[#8A8D93] block">APK File SHA-256 Checksum:</span>
                  <code className="font-mono text-[10px] bg-[#141416] px-2 py-1 rounded border border-[#2C2D31] text-white block break-all select-all">
                    7EA15BEA33FCEDC0E792FE62F98A08A3CA72EB29315B657F989E0CE6F7C632F8
                  </code>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#0B0B0C] border border-[#2C2D31] flex items-center gap-3 text-xs text-[#A5A8AE]">
              <ShieldCheck className="h-5 w-5 text-[#A63D46] shrink-0" />
              <span>
                <strong className="text-white">Authentic Software Guarantee:</strong> GoReflexa APK is clean, verified,
                and ad-free, connecting securely over HTTPS.
              </span>
            </div>
          </div>
        </Container>
      </main>

      <Footer />
    </div>
  );
}
