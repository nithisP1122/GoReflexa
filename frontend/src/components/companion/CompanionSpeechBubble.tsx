'use client';

import React from 'react';
import { Sparkles, X, Heart } from 'lucide-react';

interface CompanionSpeechBubbleProps {
  speakerName: string;
  badge?: string;
  title?: string;
  message: string;
  subMessage?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: React.ReactNode;
  onDismiss?: () => void;
  variant?: 'normal' | 'celebration' | 'alert' | 'unlocked';
  className?: string;
}

export const CompanionSpeechBubble: React.FC<CompanionSpeechBubbleProps> = ({
  speakerName,
  badge = 'Guide',
  title,
  message,
  subMessage,
  actionLabel,
  onAction,
  actionIcon,
  onDismiss,
  variant = 'normal',
  className = '',
}) => {
  const getVariantStyles = () => {
    switch (variant) {
      case 'unlocked':
        return {
          container:
            'bg-[#141416] dark:bg-[#141416] border-[#CBE0F8] dark:border-[#2C2D31] shadow-sm',
          badge:
            'bg-[#A63D46] text-[#A63D46] dark:bg-[#23335A] dark:text-[#CBE0F8]',
          btn: 'bg-[#A63D46] hover:bg-[#8A3038] text-white shadow-xs',
        };
      case 'celebration':
        return {
          container:
            'bg-gradient-to-br from-[#F8FAFD] via-[#F7FAFE] to-[#F7FAFE] dark:from-[#152244] dark:to-[#111C38] border-[#A63D46] dark:border-[#A63D46] shadow-md',
          badge: 'bg-[#A63D46] text-[#EDF4FE]',
          btn: 'bg-[#A63D46] hover:bg-[#8A3038] text-white shadow-xs',
        };
      case 'alert':
        return {
          container:
            'bg-[#FDF8EC] dark:bg-[#2B2317] border-[#F0D5A3] dark:border-[#5C4826] shadow-xs',
          badge: 'bg-[#965A18] text-white',
          btn: 'bg-[#965A18] hover:bg-[#7D4810] text-white',
        };
      default:
        return {
          container:
            'bg-white dark:bg-[#141416] border-[#2C2D31] dark:border-[#2C2D31] shadow-xs',
          badge: 'bg-[#141416] dark:bg-[#1A1A1D] text-[#A63D46] dark:text-[#A63D46]',
          btn: 'bg-[#A63D46] hover:bg-[#8A3038] text-white',
        };
    }
  };

  const vStyles = getVariantStyles();

  return (
    <div
      className={`relative rounded-3xl border p-4 sm:p-5 transition-all duration-300 animate-bubble-pop ${vStyles.container} ${className}`}
    >
      {/* Speech bubble tail pointing left on md+ screens */}
      <div className="hidden md:block absolute -left-2.5 top-6 w-0 h-0 border-y-[9px] border-y-transparent border-r-[11px] border-r-white dark:border-r-[#152244]" />
      {/* Speech bubble tail pointing up on small screens */}
      <div className="md:hidden absolute left-8 -top-2.5 w-0 h-0 border-x-[9px] border-x-transparent border-b-[11px] border-b-white dark:border-b-[#152244]" />

      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center space-x-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#141416] dark:bg-[#1A1A1D] text-[#A63D46] dark:text-[#A63D46]">
            <Sparkles className="h-3 w-3 animate-sparkle-twinkle" />
          </span>
          <span className="font-extrabold text-xs sm:text-sm text-white dark:text-white font-serif">
            {speakerName}
          </span>
          {badge && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${vStyles.badge}`}
            >
              {badge}
            </span>
          )}
        </div>

        {onDismiss && (
          <button
            onClick={onDismiss}
            aria-label="Dismiss message"
            className="rounded-full p-1 text-[#8A8D93] dark:text-[#8A8D93] hover:bg-[#141416] dark:hover:bg-[#1A1A1D] hover:text-white dark:hover:text-white transition"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {title && (
        <h4 className="text-sm font-bold text-[#A63D46] dark:text-[#A63D46] mb-1 font-serif">
          {title}
        </h4>
      )}

      {/* Main Message Text */}
      <p className="text-xs sm:text-sm text-white dark:text-[#E7EDF5] leading-relaxed font-semibold">
        {message}
      </p>

      {/* Secondary Message Text */}
      {subMessage && (
        <p className="text-xs text-[#475569] dark:text-[#8A8D93] mt-1 leading-relaxed">
          {subMessage}
        </p>
      )}

      {/* Action Button */}
      {actionLabel && onAction && (
        <div className="mt-3.5 pt-2 border-t border-[#2C2D31]/60 dark:border-[#2C2D31]/60 flex items-center justify-between">
          <button
            onClick={onAction}
            className={`inline-flex items-center space-x-2 rounded-xl px-4 py-2 text-xs font-bold transition transform active:scale-98 ${vStyles.btn}`}
          >
            {actionIcon && <span>{actionIcon}</span>}
            <span>{actionLabel}</span>
          </button>

          <div className="flex items-center space-x-1 text-[11px] text-[#8A8D93] dark:text-[#8A8D93]">
            <Heart className="h-3 w-3 text-[#A63D46] fill-current" />
            <span>GoReflexa Companion</span>
          </div>
        </div>
      )}
    </div>
  );
};
