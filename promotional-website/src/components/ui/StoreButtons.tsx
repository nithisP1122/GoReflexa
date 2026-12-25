"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Info, Smartphone } from "lucide-react";
import { siteConfig, type StoreLinkConfig } from "@/config/site";

function StoreBadgeIcon({ platform }: { platform: StoreLinkConfig["platform"] }) {
  if (platform === "google-play") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
        <path
          fill="currentColor"
          d="M3.61 1.814L13.793 12 3.61 22.186a1.48 1.48 0 0 1-.46-1.084V2.898c0-.427.176-.814.46-1.084zm11.244 11.244l2.987 2.987-11.28 6.453 8.293-9.44zm3.924-2.244l2.49 1.425c.696.398.696 1.124 0 1.522l-2.49 1.425-3.278-3.278 3.278-1.094zM6.561 1.502l11.28 6.453-2.987 2.987L6.561 1.502z"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="currentColor"
        d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"
      />
    </svg>
  );
}

interface StoreButtonsProps {
  variant?: "light" | "teal";
}

export function StoreButtons({ variant = "light" }: StoreButtonsProps) {
  const [selectedNotice, setSelectedNotice] = useState<StoreLinkConfig | null>(null);

  const stores: StoreLinkConfig[] = [
    siteConfig.stores.googlePlay,
    siteConfig.stores.appleAppStore,
  ];

  const baseButtonClasses =
    variant === "teal"
      ? "bg-[#FAF7F0] text-[#174F4B] border border-[#E7E0D5]/30 hover:bg-[#DCE7DF]"
      : "bg-[#174F4B] text-[#FAF7F0] border border-[#174F4B] hover:bg-[#1F635D]";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {stores.map((store) => {
          const subtitle =
            store.platform === "google-play" ? "Get it on" : "Download on the";

          if (store.url) {
            return (
              <a
                key={store.platform}
                href={store.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-3 px-5 py-3 rounded-2xl transition-colors shadow-warm-sm ${baseButtonClasses}`}
              >
                <StoreBadgeIcon platform={store.platform} />
                <span className="text-left leading-tight">
                  <span className="block text-[10px] uppercase tracking-wider opacity-80">
                    {subtitle}
                  </span>
                  <span className="block text-sm font-bold">{store.label}</span>
                </span>
              </a>
            );
          }

          return (
            <button
              key={store.platform}
              type="button"
              onClick={() =>
                setSelectedNotice((prev) =>
                  prev?.platform === store.platform ? null : store
                )
              }
              aria-expanded={selectedNotice?.platform === store.platform}
              className={`inline-flex items-center gap-3 px-5 py-3 rounded-2xl transition-colors cursor-pointer shadow-warm-sm ${baseButtonClasses}`}
            >
              <StoreBadgeIcon platform={store.platform} />
              <span className="text-left leading-tight">
                <span className="block text-[10px] uppercase tracking-wider opacity-80">
                  {subtitle}
                </span>
                <span className="block text-sm font-bold">{store.label}</span>
              </span>
            </button>
          );
        })}

        <a
          href={siteConfig.appUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-semibold border transition-colors ${
            variant === "teal"
              ? "border-[#FAF7F0]/30 text-[#FAF7F0] hover:bg-[#FAF7F0]/10"
              : "border-[#E7E0D5] bg-[#FFFDF8] text-[#263746] hover:bg-[#DCE7DF]/50"
          }`}
        >
          <Smartphone className="h-4 w-4" aria-hidden="true" />
          <span>Launch Web App</span>
          <ExternalLink className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
        </a>
      </div>

      {selectedNotice && (
        <div
          role="status"
          className="rounded-2xl bg-[#FAF7F0] border border-[#E7E0D5] p-4 text-left text-xs sm:text-sm text-[#263746] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <Info className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {selectedNotice.label} Store Listing (Configurable Link)
              </p>
              <p className="text-[#48565C] mt-0.5">{selectedNotice.statusNote}</p>
            </div>
          </div>
          <Link
            href={selectedNotice.fallbackHref}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#174F4B] text-[#FAF7F0] text-xs font-semibold hover:bg-[#1F635D] shrink-0 transition-colors"
          >
            <span>Install Options</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
}
