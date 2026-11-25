"use client";

import React, { useState, useEffect } from "react";
import {
  Download,
  Smartphone,
  Apple,
  Monitor,
  Globe,
  ShieldCheck,
  Info,
  KeyRound,
  ExternalLink,
  Copy,
  Check,
  Share2,
  PlusSquare,
  Sparkles,
} from "lucide-react";

export type PlatformKey = "android" | "windows" | "ios";

export function DownloadPlatformSection() {
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformKey>("android");
  const [detectedPlatform, setDetectedPlatform] = useState<PlatformKey | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const queryPlatform = params.get("platform")?.toLowerCase();

      const ua = navigator.userAgent || "";
      let detected: PlatformKey = "android";

      if (/iphone|ipad|ipod/i.test(ua)) {
        detected = "ios";
      } else if (/windows/i.test(ua)) {
        detected = "windows";
      } else if (/android/i.test(ua)) {
        detected = "android";
      }

      setDetectedPlatform(detected);

      if (queryPlatform === "windows" || queryPlatform === "win") {
        setSelectedPlatform("windows");
      } else if (
        queryPlatform === "ios" ||
        queryPlatform === "iphone" ||
        queryPlatform === "apple"
      ) {
        setSelectedPlatform("ios");
      } else if (queryPlatform === "android" || queryPlatform === "apk") {
        setSelectedPlatform("android");
      } else {
        setSelectedPlatform(detected);
      }
    } catch {}
  }, []);

  const handleCopyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText("https://app.goreflexa.com");
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  return (
    <div className="space-y-12">
      {/* Header */}
      <div className="max-w-3xl mx-auto text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#141416] border border-[#2C2D31] text-[#E5A3A9] text-xs font-bold uppercase tracking-wider">
          <Download className="h-3.5 w-3.5 text-[#A63D46]" />
          Official Software Distribution
        </div>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-extrabold text-white tracking-tight">
          Download &amp; Install GoReflexa
        </h1>
        <p className="text-sm sm:text-base text-[#A5A8AE] leading-relaxed">
          Track habits, manage alarms, share friends-only Notes, and connect via Messages, Huddles, and Audio/Video
          calls across your devices.
        </p>

        {detectedPlatform && (
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#141416] border border-[#2C2D31] text-white text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-[#A63D46]" />
            <span>
              Detected Device:{" "}
              <strong className="text-white">
                {detectedPlatform === "windows"
                  ? "Windows PC"
                  : detectedPlatform === "ios"
                  ? "iPhone / iOS"
                  : "Android Device"}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Platform Switcher Pills */}
      <div className="flex flex-wrap items-center justify-center gap-3 max-w-xl mx-auto">
        {(
          [
            { key: "android", label: "Android (APK)", Icon: Smartphone },
            { key: "windows", label: "Windows (PWA)", Icon: Monitor },
            { key: "ios", label: "iPhone (iOS)", Icon: Apple },
          ] as const
        ).map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setSelectedPlatform(key)}
            className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 border cursor-pointer ${
              selectedPlatform === key
                ? "bg-[#A63D46] text-white border-[#A63D46]"
                : "bg-[#141416] text-[#A5A8AE] border-[#2C2D31] hover:border-[#A63D46] hover:text-white"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Web Access Callout Banner */}
      <div className="max-w-5xl mx-auto bg-[#141416] rounded-3xl p-6 sm:p-7 border border-[#2C2D31] flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-2xl bg-[#A63D46] text-white flex items-center justify-center shrink-0">
            <Globe className="h-6 w-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#E5A3A9] bg-[#1A1A1D] border border-[#2C2D31] px-2.5 py-0.5 rounded-full inline-block mb-1">
              Zero Install Required &bull; Universal Compatibility
            </span>
            <h3 className="text-base sm:text-lg font-serif font-bold text-white">
              Instant Browser Access (PWA)
            </h3>
            <p className="text-xs text-[#A5A8AE] mt-0.5 max-w-xl">
              Access My Habits, alarms, Social Feed &amp; Notes, Direct Messages, Huddles, and WebRTC calls from any
              desktop, iPhone, or Android browser.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleCopyLink}
            className="px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] hover:border-[#A63D46] text-xs font-semibold text-white flex items-center gap-1.5 transition cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#A63D46]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Link Copied!" : "Copy Link"}
          </button>
          <a
            href="https://app.goreflexa.com"
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-2.5 rounded-xl bg-[#A63D46] text-white hover:bg-[#8F333B] transition text-xs font-bold flex items-center gap-2"
          >
            Open Web App
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* 3 Main Platform Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-6xl mx-auto items-stretch">
        {/* ANDROID */}
        <div
          className={`bg-[#141416] rounded-3xl p-6 border-2 flex flex-col justify-between relative transition-all duration-200 ${
            selectedPlatform === "android"
              ? "border-[#A63D46]"
              : "border-[#2C2D31] hover:border-[#A63D46]/60"
          }`}
        >
          <div className="absolute -top-3 right-6">
            <span className="px-3 py-0.5 rounded-full bg-[#A63D46] text-white text-[10px] font-extrabold uppercase">
              RELEASE BUILD AVAILABLE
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
                <span className="font-semibold text-white">Android 5.1 to 14</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8D93]">Format:</span>
                <span className="font-semibold text-[#E5A3A9]">Direct Signed APK</span>
              </div>
            </div>

            <div className="mt-4 p-3 rounded-xl bg-[#0B0B0C] border border-[#2C2D31] text-[10px] text-[#A5A8AE] leading-relaxed">
              <Info className="h-3.5 w-3.5 text-[#A63D46] inline mr-1" />
              Direct signed APK package with camera check-ins, habit reminders, Messages, and Huddles.
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#2C2D31] space-y-2">
            <a
              href="/downloads/GoReflexa-v1.0.2-release.apk"
              download="GoReflexa-v1.0.2-release.apk"
              className="w-full py-3 px-4 rounded-xl bg-[#A63D46] text-white hover:bg-[#8F333B] transition text-xs font-bold text-center flex items-center justify-center gap-2"
            >
              <Download className="h-4 w-4" />
              Download Release APK (3.91 MB)
            </a>
            <div className="flex items-center justify-between text-[10px] text-[#8A8D93] font-mono px-1">
              <span>SHA-256: 7EA15B...</span>
              <button
                type="button"
                onClick={() => setSelectedPlatform("android")}
                className="text-[#E5A3A9] hover:underline font-sans font-semibold cursor-pointer"
              >
                View Guide &darr;
              </button>
            </div>
          </div>
        </div>

        {/* WINDOWS */}
        <div
          className={`bg-[#141416] rounded-3xl p-6 border-2 flex flex-col justify-between relative transition-all duration-200 ${
            selectedPlatform === "windows"
              ? "border-[#A63D46]"
              : "border-[#2C2D31] hover:border-[#A63D46]/60"
          }`}
        >
          <div className="absolute -top-3 right-6">
            <span className="px-3 py-0.5 rounded-full bg-[#1A1A1D] text-white text-[10px] font-extrabold uppercase border border-[#2C2D31]">
              INSTALL VIA EDGE / CHROME
            </span>
          </div>

          <div>
            <div className="h-12 w-12 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-[#A63D46] flex items-center justify-center mb-4">
              <Monitor className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-serif font-bold text-white">Windows</h3>
            <p className="text-xs text-[#A5A8AE] mt-1">Desktop App (Edge &amp; Chrome PWA)</p>

            <div className="mt-5 space-y-2 text-[11px] text-[#A5A8AE] border-t border-[#2C2D31] pt-4">
              <div className="flex justify-between">
                <span className="text-[#8A8D93]">Platform:</span>
                <span className="font-semibold text-white">Windows 10 / 11</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8D93]">Installation:</span>
                <span className="font-semibold text-white">Desktop PWA App</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8D93]">Disk Footprint:</span>
                <span className="font-semibold text-white">&lt; 5 MB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8D93]">Notifications:</span>
                <span className="font-semibold text-white">Chrome &amp; Edge Web Push</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8D93]">Status:</span>
                <span className="font-semibold text-[#E5A3A9]">Supported &amp; Live</span>
              </div>
            </div>

            <div className="mt-4 p-3 rounded-xl bg-[#0B0B0C] border border-[#2C2D31] text-[10px] text-[#A5A8AE] leading-relaxed">
              <Info className="h-3.5 w-3.5 text-[#A63D46] inline mr-1" />
              Runs in a dedicated desktop window, pins to your Windows Taskbar, and supports desktop notifications.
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
              Install on Windows (PWA)
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <div className="flex items-center justify-between text-[10px] text-[#8A8D93] px-1">
              <span>Edge or Chrome required</span>
              <button
                type="button"
                onClick={() => setSelectedPlatform("windows")}
                className="text-[#E5A3A9] hover:underline font-semibold cursor-pointer"
              >
                View Guide &darr;
              </button>
            </div>
          </div>
        </div>

        {/* IPHONE (iOS) */}
        <div
          className={`bg-[#141416] rounded-3xl p-6 border-2 flex flex-col justify-between relative transition-all duration-200 ${
            selectedPlatform === "ios"
              ? "border-[#A63D46]"
              : "border-[#2C2D31] hover:border-[#A63D46]/60"
          }`}
        >
          <div className="absolute -top-3 right-6">
            <span className="px-3 py-0.5 rounded-full bg-[#1A1A1D] text-white text-[10px] font-extrabold uppercase border border-[#2C2D31]">
              SAFARI HOME SCREEN APP
            </span>
          </div>

          <div>
            <div className="h-12 w-12 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-[#A63D46] flex items-center justify-center mb-4">
              <Apple className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-serif font-bold text-white">iPhone (iOS)</h3>
            <p className="text-xs text-[#A5A8AE] mt-1">Standalone iOS Home Screen App</p>

            <div className="mt-5 space-y-2 text-[11px] text-[#A5A8AE] border-t border-[#2C2D31] pt-4">
              <div className="flex justify-between">
                <span className="text-[#8A8D93]">Target OS:</span>
                <span className="font-semibold text-white">iOS 16.4+ for Push</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8D93]">Method:</span>
                <span className="font-semibold text-white">Safari Add to Home Screen</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8D93]">Display Mode:</span>
                <span className="font-semibold text-white">Standalone Full Screen</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8D93]">Status:</span>
                <span className="font-semibold text-[#E5A3A9]">Live PWA</span>
              </div>
            </div>

            <div className="mt-4 p-3 rounded-xl bg-[#0B0B0C] border border-[#2C2D31] text-[10px] text-[#A5A8AE] leading-relaxed">
              <Info className="h-3.5 w-3.5 text-[#A63D46] inline mr-1" />
              Add to your iPhone Home Screen from Safari for full-screen standalone mode and iOS Web Push support.
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#2C2D31] space-y-2">
            <a
              href="https://app.goreflexa.com"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 rounded-xl bg-[#A63D46] text-white hover:bg-[#8F333B] transition text-xs font-bold text-center flex items-center justify-center gap-2"
            >
              <Apple className="h-4 w-4" />
              Open GoReflexa in Safari
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <div className="flex items-center justify-between text-[10px] text-[#8A8D93] px-1">
              <span>Apple Safari supported</span>
              <button
                type="button"
                onClick={() => setSelectedPlatform("ios")}
                className="text-[#E5A3A9] hover:underline font-semibold cursor-pointer"
              >
                View Guide &darr;
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* STEP-BY-STEP GUIDES */}
      <div className="max-w-4xl mx-auto bg-[#141416] rounded-3xl p-6 sm:p-9 border border-[#2C2D31] space-y-8">
        {selectedPlatform === "android" && (
          <div className="space-y-6">
            <div className="border-b border-[#2C2D31] pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-serif font-bold text-white flex items-center gap-2">
                  <Smartphone className="h-6 w-6 text-[#A63D46]" />
                  Android APK Safe Installation Guide
                </h2>
                <p className="text-xs text-[#A5A8AE] mt-1">
                  Follow these 4 steps to install the official signed GoReflexa APK:
                </p>
              </div>
              <a
                href="/downloads/GoReflexa-v1.0.2-release.apk"
                download="GoReflexa-v1.0.2-release.apk"
                className="px-4 py-2 rounded-xl bg-[#A63D46] text-white text-xs font-bold hover:bg-[#8F333B] transition flex items-center gap-1.5 shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Download APK
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-[#A5A8AE]">
              {[
                {
                  n: "1",
                  title: "Download the Signed APK",
                  body: "Tap Download Release APK to save GoReflexa-v1.0.2-release.apk (3.91 MB) to your device.",
                },
                {
                  n: "2",
                  title: "Allow Unknown Apps Permission",
                  body: "If prompted, open Settings and toggle Allow from this source for your browser or file manager.",
                },
                {
                  n: "3",
                  title: "Install Package",
                  body: "Tap Install. Android verifies the official RSA-2048 signature and completes installation cleanly.",
                },
                {
                  n: "4",
                  title: "Launch & Sign In",
                  body: "Open GoReflexa to access My Habits, alarms, Social Feed & Notes, Direct Messages, and Huddles.",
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
          </div>
        )}

        {selectedPlatform === "windows" && (
          <div className="space-y-6">
            <div className="border-b border-[#2C2D31] pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-serif font-bold text-white flex items-center gap-2">
                  <Monitor className="h-6 w-6 text-[#A63D46]" />
                  Windows Desktop PWA Installation Guide
                </h2>
                <p className="text-xs text-[#A5A8AE] mt-1">
                  Install GoReflexa on Windows 10 or Windows 11 via Microsoft Edge or Google Chrome:
                </p>
              </div>
              <a
                href="https://app.goreflexa.com"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-[#A63D46] text-white text-xs font-bold hover:bg-[#8F333B] transition flex items-center gap-1.5 shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Launch on Windows
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-[#A5A8AE]">
              {[
                { n: "1", title: "Open in Edge or Chrome", body: "Visit https://app.goreflexa.com in Microsoft Edge or Google Chrome." },
                { n: "2", title: "Click the App Install Icon", body: "Click the Install icon in the right side of the browser address bar." },
                { n: "3", title: "Confirm Installation", body: "Click Install to add GoReflexa as a dedicated standalone Windows app." },
                { n: "4", title: "Pin & Enable Notifications", body: "Pin to your Taskbar and enable notifications in Settings for call and habit alerts." },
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

            <div className="p-4 rounded-2xl bg-[#0B0B0C] border border-[#2C2D31] flex items-start gap-3 text-xs text-[#A5A8AE]">
              <Sparkles className="h-5 w-5 text-[#A63D46] shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block mb-1">Lightweight Desktop Architecture</strong>
                <span>
                  Starts instantly, consumes under 5 MB of disk space, and stays synchronized automatically.
                </span>
              </div>
            </div>
          </div>
        )}

        {selectedPlatform === "ios" && (
          <div className="space-y-6">
            <div className="border-b border-[#2C2D31] pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-serif font-bold text-white flex items-center gap-2">
                  <Apple className="h-6 w-6 text-[#A63D46]" />
                  iPhone (iOS) Home Screen Installation Guide
                </h2>
                <p className="text-xs text-[#A5A8AE] mt-1">
                  Add GoReflexa to your iPhone Home Screen via Safari for full-screen standalone mode and Web Push:
                </p>
              </div>
              <a
                href="https://app.goreflexa.com"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-[#A63D46] text-white text-xs font-bold hover:bg-[#8F333B] transition flex items-center gap-1.5 shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in Safari
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-[#A5A8AE]">
              <div className="flex items-start gap-3">
                <div className="h-7 w-7 rounded-xl bg-[#A63D46] text-white font-bold text-xs flex items-center justify-center shrink-0">1</div>
                <div className="space-y-1">
                  <strong className="text-white block text-sm">Open in Safari</strong>
                  <p className="text-[11px] leading-relaxed">Visit https://app.goreflexa.com in Apple Safari on your iPhone.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="h-7 w-7 rounded-xl bg-[#A63D46] text-white font-bold text-xs flex items-center justify-center shrink-0">2</div>
                <div className="space-y-1">
                  <strong className="text-white block text-sm">Tap Share</strong>
                  <p className="text-[11px] leading-relaxed">Tap the Share button (<Share2 className="h-3 w-3 inline text-[#A63D46]" />) in Safari&apos;s toolbar.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="h-7 w-7 rounded-xl bg-[#A63D46] text-white font-bold text-xs flex items-center justify-center shrink-0">3</div>
                <div className="space-y-1">
                  <strong className="text-white block text-sm">Add to Home Screen</strong>
                  <p className="text-[11px] leading-relaxed">Tap Add to Home Screen (<PlusSquare className="h-3 w-3 inline text-[#A63D46]" />) and confirm Add.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="h-7 w-7 rounded-xl bg-[#A63D46] text-white font-bold text-xs flex items-center justify-center shrink-0">4</div>
                <div className="space-y-1">
                  <strong className="text-white block text-sm">Launch &amp; Enable Push</strong>
                  <p className="text-[11px] leading-relaxed">Open GoReflexa from your Home Screen icon and enable Notifications in Settings (iOS 16.4+).</p>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="p-4 rounded-2xl bg-[#0B0B0C] border border-[#2C2D31] flex items-center gap-3 text-xs text-[#A5A8AE]">
          <ShieldCheck className="h-5 w-5 text-[#A63D46] shrink-0" />
          <span>
            <strong className="text-white">Authentic Software Guarantee:</strong> GoReflexa is verified, ad-free, and
            connects securely over HTTPS.
          </span>
        </div>
      </div>
    </div>
  );
}
