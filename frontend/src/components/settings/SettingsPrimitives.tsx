'use client';

import React from 'react';
import { ChevronRight } from 'lucide-react';

export type SettingsSectionId =
  | 'account'
  | 'notifications'
  | 'privacy'
  | 'appearance'
  | 'preferences'
  | 'habits'
  | 'storage'
  | 'support';

interface SettingsSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
  testId?: string;
}

export const SettingsSwitch: React.FC<SettingsSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  testId,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      data-testid={testId}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-[26px] w-[46px] shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer disabled:opacity-50 ${
        checked ? 'bg-[var(--gr-accent,#174F4B)]' : 'bg-[#C5C0B6] dark:bg-[#3A474A]'
      }`}
    >
      <span
        className={`inline-block h-[22px] w-[22px] rounded-full bg-[#FAF7F0] shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-[20px]' : 'translate-x-0'
        }`}
      />
    </button>
  );
};

interface SettingsRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  valueText?: string;
  badge?: React.ReactNode;
  rightSlot?: React.ReactNode;
  onClick?: () => void;
  destructive?: boolean;
  testId?: string;
}

export const SettingsRow: React.FC<SettingsRowProps> = ({
  icon,
  title,
  subtitle,
  valueText,
  badge,
  rightSlot,
  onClick,
  destructive = false,
  testId,
}) => {
  const isClickable = Boolean(onClick);
  const content = (
    <div className="flex w-full items-center justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4">
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 border ${
            destructive
              ? 'bg-[#B93844]/10 text-[#B93844] border-[#B93844]/25'
              : 'bg-[#DCE7DF]/65 dark:bg-[#1E2B2B] text-[#174F4B] dark:text-[#6EE7B7] border-[#E3DDD0] dark:border-[#273437]'
          }`}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <h3
            className={`text-[14px] sm:text-[15px] font-bold leading-snug truncate ${
              destructive ? 'text-[#B93844]' : 'text-[#263746] dark:text-[#F2EEE6]'
            }`}
          >
            {title}
          </h3>
          {subtitle && (
            <p className="text-[12px] text-[#48565C] dark:text-[#A7B5B7] leading-snug mt-0.5 line-clamp-2">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {badge}
        {valueText && (
          <span className="text-[12px] sm:text-[13px] font-semibold text-[#48565C] dark:text-[#A7B5B7]">
            {valueText}
          </span>
        )}
        {rightSlot !== undefined
          ? rightSlot
          : isClickable && (
              <ChevronRight
                className={`h-4 w-4 ${
                  destructive ? 'text-[#B93844]' : 'text-[#174F4B] dark:text-[#7AC4BC]'
                }`}
              />
            )}
      </div>
    </div>
  );

  if (isClickable) {
    return (
      <button
        type="button"
        data-testid={testId}
        onClick={onClick}
        className="w-full text-left hover:bg-[#DCE7DF]/45 dark:hover:bg-[#1E2B2B]/65 active:bg-[#DCE7DF]/70 transition-colors cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return (
    <div data-testid={testId} className="w-full">
      {content}
    </div>
  );
};

interface SettingsBannerProps {
  section: SettingsSectionId;
  title: string;
  description: string;
}

const BannerIllustration: React.FC<{ section: SettingsSectionId }> = ({ section }) => {
  switch (section) {
    case 'account':
      return (
        <svg viewBox="0 0 96 84" className="h-20 w-24 shrink-0" aria-hidden="true">
          <path
            d="M48 8L20 20v20c0 17.5 11.8 32.5 28 38 16.2-5.5 28-20.5 28-38V20L48 8z"
            fill="#174F4B"
          />
          <path
            d="M48 13L25 22.8v16.8c0 14.5 9.8 27 23 32 13.2-5 23-17.5 23-32V22.8L48 13z"
            fill="#226862"
          />
          <rect x="37" y="39" width="22" height="17" rx="4" fill="#FAF7F0" />
          <path d="M41 39v-5a7 7 0 0114 0v5" fill="none" stroke="#FAF7F0" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="48" cy="46.5" r="2.3" fill="#174F4B" />
          <path d="M48 48.5v3.5" stroke="#174F4B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'notifications':
      return (
        <svg viewBox="0 0 96 84" className="h-20 w-24 shrink-0" aria-hidden="true">
          <path
            d="M48 14a16 16 0 00-16 16v14l-5 8a2 2 0 001.7 3h38.6a2 2 0 001.7-3l-5-8V30a16 16 0 00-16-16z"
            fill="#174F4B"
          />
          <path
            d="M36 30c0-6.6 5.4-12 12-12"
            stroke="#DCE7DF"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="48" cy="61" r="5" fill="#1F635D" />
          <circle cx="67" cy="22" r="7" fill="#DCE7DF" stroke="#FAF7F0" strokeWidth="2" />
          <path d="M22 25c-2.5 3.5-3.5 7.5-3.5 11.5M74 29c1.8 3 2.5 6 2.5 9" stroke="#174F4B" strokeWidth="2.2" strokeLinecap="round" opacity="0.5" fill="none" />
        </svg>
      );
    case 'privacy':
      return (
        <svg viewBox="0 0 96 84" className="h-20 w-24 shrink-0" aria-hidden="true">
          <path d="M34 36V25a14 14 0 0128 0v11" fill="none" stroke="#174F4B" strokeWidth="5.5" strokeLinecap="round" />
          <rect x="26" y="34" width="44" height="34" rx="8" fill="#174F4B" />
          <rect x="30" y="38" width="36" height="26" rx="5" fill="#226862" />
          <circle cx="48" cy="48" r="4" fill="#FAF7F0" />
          <path d="M48 51v6" stroke="#FAF7F0" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'appearance':
      return (
        <svg viewBox="0 0 96 84" className="h-20 w-24 shrink-0" aria-hidden="true">
          <rect x="22" y="16" width="32" height="52" rx="7" fill="#FAF7F0" stroke="#174F4B" strokeWidth="2.2" />
          <rect x="26" y="23" width="24" height="6" rx="2" fill="#DCE7DF" />
          <rect x="26" y="33" width="24" height="10" rx="3" fill="#174F4B" />
          <rect x="44" y="12" width="34" height="56" rx="7" fill="#1B2527" stroke="#2A7E77" strokeWidth="2" transform="rotate(7 61 40)" />
          <rect x="50" y="23" width="22" height="6" rx="2" fill="#2A7E77" transform="rotate(7 61 26)" />
          <rect x="50" y="34" width="22" height="14" rx="3" fill="#253437" transform="rotate(7 61 41)" />
        </svg>
      );
    case 'preferences':
      return (
        <svg viewBox="0 0 96 84" className="h-20 w-24 shrink-0" aria-hidden="true">
          <rect x="18" y="22" width="60" height="4.5" rx="2.2" fill="#48565C" opacity="0.4" />
          <rect x="18" y="22" width="36" height="4.5" rx="2.2" fill="#174F4B" />
          <circle cx="56" cy="24.2" r="6" fill="#FAF7F0" stroke="#174F4B" strokeWidth="3" />

          <rect x="18" y="40" width="60" height="4.5" rx="2.2" fill="#48565C" opacity="0.4" />
          <rect x="18" y="40" width="20" height="4.5" rx="2.2" fill="#174F4B" />
          <circle cx="38" cy="42.2" r="6" fill="#FAF7F0" stroke="#174F4B" strokeWidth="3" />

          <rect x="18" y="58" width="60" height="4.5" rx="2.2" fill="#48565C" opacity="0.4" />
          <rect x="18" y="58" width="46" height="4.5" rx="2.2" fill="#174F4B" />
          <circle cx="64" cy="60.2" r="6" fill="#FAF7F0" stroke="#174F4B" strokeWidth="3" />
        </svg>
      );
    case 'habits':
      return (
        <svg viewBox="0 0 96 84" className="h-20 w-24 shrink-0" aria-hidden="true">
          <circle cx="48" cy="44" r="24" fill="#FAF7F0" stroke="#174F4B" strokeWidth="5" />
          <circle cx="48" cy="44" r="15" fill="#DCE7DF" stroke="#174F4B" strokeWidth="4.5" />
          <circle cx="48" cy="44" r="6.5" fill="#174F4B" />
          <path d="M51 41L74 18" stroke="#263746" strokeWidth="3" strokeLinecap="round" />
          <path d="M70 16l6 2-2 6-6-2z" fill="#174F4B" />
        </svg>
      );
    case 'storage':
      return (
        <svg viewBox="0 0 96 84" className="h-20 w-24 shrink-0" aria-hidden="true">
          <ellipse cx="48" cy="21" rx="23" ry="7.5" fill="#DCE7DF" stroke="#174F4B" strokeWidth="2.5" />
          <path d="M25 21v14c0 4.1 10.3 7.5 23 7.5s23-3.4 23-7.5V21" fill="#174F4B" />
          <ellipse cx="48" cy="21" rx="23" ry="7.5" fill="#2A7E77" />
          <path d="M25 38v13c0 4.1 10.3 7.5 23 7.5s23-3.4 23-7.5V38" fill="#1F635D" />
          <path d="M25 53v13c0 4.1 10.3 7.5 23 7.5s23-3.4 23-7.5V53" fill="#174F4B" />
          <circle cx="34" cy="45" r="2" fill="#FAF7F0" />
          <circle cx="34" cy="60" r="2" fill="#FAF7F0" />
        </svg>
      );
    case 'support':
      return (
        <svg viewBox="0 0 96 84" className="h-20 w-24 shrink-0" aria-hidden="true">
          <path d="M26 43V37a22 22 0 0144 0v6" fill="none" stroke="#174F4B" strokeWidth="5" strokeLinecap="round" />
          <rect x="20" y="37" width="11" height="20" rx="5" fill="#174F4B" />
          <rect x="65" y="37" width="11" height="20" rx="5" fill="#174F4B" />
          <path d="M70 57c0 8-7 13-16 13h-4" fill="none" stroke="#263746" strokeWidth="3" strokeLinecap="round" />
          <rect x="43" y="67" width="10" height="6" rx="3" fill="#174F4B" />
        </svg>
      );
  }
};

export const SettingsBanner: React.FC<SettingsBannerProps> = ({
  section,
  title,
  description,
}) => {
  return (
    <div
      data-testid={`settings-banner-${section}`}
      className="relative overflow-hidden rounded-3xl border border-[#E3DDD0] dark:border-[#273437] bg-gradient-to-br from-[#FAF7F0] via-[#F2F5F1] to-[#DCE7DF]/85 dark:from-[#172022] dark:via-[#192627] dark:to-[#1E2E2E] px-5 py-4 sm:px-6 sm:py-5 shadow-xs"
    >
      {/* Subtle layered misted mountain silhouettes matching reference composition in Soft Sage */}
      <svg
        viewBox="0 0 400 90"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full opacity-40 dark:opacity-20"
        aria-hidden="true"
      >
        <path
          d="M0 90V58c55-22 108-18 164 4 58 22 118-8 176-26 24-8 44-4 60 8v46H0z"
          fill="#C5D8CB"
        />
        <path
          d="M0 90V72c65-16 135 6 205-8 66-13 125-28 195-10v36H0z"
          fill="#B3CCBC"
        />
      </svg>

      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="text-[17px] sm:text-xl font-extrabold text-[#263746] dark:text-[#F2EEE6] leading-tight">
            {title}
          </h2>
          <p className="text-xs sm:text-[13px] text-[#48565C] dark:text-[#A7B5B7] leading-relaxed max-w-md">
            {description}
          </p>
        </div>
        <BannerIllustration section={section} />
      </div>
    </div>
  );
};
