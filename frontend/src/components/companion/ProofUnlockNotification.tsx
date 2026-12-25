'use client';

import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { getCompanionAvatar, isCompanionActive } from '../../utils/companionUtils';
import { Camera, Sparkles, X, Clock, Heart } from 'lucide-react';

interface ProofUnlockNotificationProps {
  isProofWindowOpen: boolean;
  pendingHabitsCount: number;
  onOpenProofModal: () => void;
  onDismiss?: () => void;
  className?: string;
}

export const ProofUnlockNotification: React.FC<ProofUnlockNotificationProps> = ({
  isProofWindowOpen,
  pendingHabitsCount,
  onOpenProofModal,
  onDismiss,
  className = '',
}) => {
  const { user } = useAuth();

  if (!isProofWindowOpen || pendingHabitsCount <= 0 || !isCompanionActive(user)) {
    return null;
  }

  const companion = getCompanionAvatar(user);

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border-2 border-[#174F4B] dark:border-[#174F4B] bg-gradient-to-r from-[#F8FAFD] via-[#F7FAFE] to-[#F8FAFD] dark:from-[#111C38] dark:via-[#152244] dark:to-[#111C38] p-5 sm:p-6 shadow-md transition-all duration-300 ${className}`}
    >
      {/* Decorative ambient background accents */}
      <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-[#174F4B]/20 blur-xl pointer-events-none" />

      {onDismiss && (
        <button
          onClick={onDismiss}
          className="absolute top-3 right-3 rounded-full p-1.5 text-[#48565C] dark:text-[#48565C] hover:bg-white/80 dark:hover:bg-[#FAF7F0] hover:text-[#263746] transition z-10"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-6">
        {/* Companion avatar */}
        <div className="relative w-24 h-32 sm:w-28 sm:h-36 flex-shrink-0 flex items-center justify-center">
          <div className="w-full h-full animate-companion-float">
            <div className="w-full h-full animate-companion-wave flex items-center justify-center">
              <img
                src={companion.avatarSrc}
                alt={`${companion.name} Avatar`}
                className="max-h-full max-w-full object-contain drop-shadow-sm select-none pointer-events-none"
              />
            </div>
          </div>
          <div className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#174F4B] text-[#174F4B] shadow-xs">
            <Camera className="h-3 w-3" />
          </div>
        </div>

        {/* Message and Call to Action */}
        <div className="flex-1 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1.5">
            <span className="inline-flex items-center space-x-1 rounded-full bg-[#174F4B] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#174F4B]">
              <Clock className="h-3 w-3 mr-1" />
              Evening Window Open
            </span>
            <span className="text-xs font-serif font-extrabold text-[#174F4B] dark:text-[#174F4B]">
              {companion.name} wants to see your progress!
            </span>
          </div>

          <h3 className="text-base sm:text-lg font-extrabold text-[#263746] dark:text-[#263746] font-serif">
            Proof please! 🥺📸
          </h3>

          <p className="mt-1 text-xs sm:text-sm font-medium text-[#263746] dark:text-[#48565C] leading-relaxed">
            It&apos;s 6 PM! 🌟 Your proof upload is now open! Proof please! 🥺📸 Come on! Show me what
            you accomplished today. I&apos;m cheering for you! 💚
          </p>

          <div className="mt-3.5 flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <button
              onClick={onOpenProofModal}
              className="inline-flex items-center space-x-2 rounded-2xl bg-[#174F4B] hover:bg-[#1F635D] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-card transition transform active:scale-98"
            >
              <Camera className="h-4 w-4 text-[#174F4B]" />
              <span>Upload Proof 📸</span>
            </button>
            <span className="text-[11px] text-[#48565C] dark:text-[#48565C]">
              {pendingHabitsCount} habit{pendingHabitsCount > 1 ? 's' : ''} awaiting proof today
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
