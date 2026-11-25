'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getCompanionAvatar, isCompanionActive, getRandomMotivation } from '../../utils/companionUtils';
import { AvatarMessageBubble } from './AvatarMessageBubble';
import { Sparkles, Camera, Plus, Heart, ShieldCheck } from 'lucide-react';
import Image from 'next/image';

interface HabitAvatarCompanionProps {
  totalHabits: number;
  pendingHabitsCount: number;
  isProofWindowOpen: boolean;
  onOpenCreateHabit?: () => void;
  onOpenProofModal?: () => void;
  className?: string;
}

export const HabitAvatarCompanion: React.FC<HabitAvatarCompanionProps> = ({
  totalHabits,
  pendingHabitsCount,
  isProofWindowOpen,
  onOpenCreateHabit,
  onOpenProofModal,
  className = '',
}) => {
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  const [motivationText, setMotivationText] = useState<string>('');

  useEffect(() => {
    setMotivationText(getRandomMotivation());
  }, []);

  if (dismissed || !isCompanionActive(user)) {
    return null;
  }

  const companion = getCompanionAvatar(user);

  // Determine state & message
  let messageTitle = companion.name;
  let messageText = "Hey there! 💚 Welcome back! Ready to make today amazing? Let's grow together!";
  let actionLabel: string | undefined = undefined;
  let onAction: (() => void) | undefined = undefined;
  let actionIcon: React.ReactNode = undefined;
  let variant: 'normal' | 'celebration' | 'alert' | 'unlocked' = 'normal';

  if (totalHabits === 0) {
    messageText = "Hey! 🥰 Let's start your journey! Create your first habit. I'll cheer you on!";
    actionLabel = 'Create First Habit 🌟';
    onAction = onOpenCreateHabit;
    actionIcon = <Plus className="h-3.5 w-3.5" />;
    variant = 'celebration';
  } else if (isProofWindowOpen) {
    messageText =
      "It's 6 PM! 🌟 Your proof upload is now open! Proof please! 🥺📸 Come on! Show me what you accomplished today. I'm cheering for you! 💚";
    if (pendingHabitsCount > 0 && onOpenProofModal) {
      actionLabel = 'Upload Proof 📸';
      onAction = onOpenProofModal;
      actionIcon = <Camera className="h-3.5 w-3.5" />;
    }
    variant = 'unlocked';
  } else {
    // Before 6 PM motivational state
    messageText = motivationText || 'Keep going! Your proof time is getting closer! 💚';
    variant = 'normal';
  }

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border border-[#2C2D31] dark:border-[#2C2D31] bg-gradient-to-r from-[#F8FAFD] via-[#FFFFFF] to-[#F7FAFE] dark:from-[#111C38] dark:via-[#152244] dark:to-[#111C38] p-4 sm:p-6 shadow-sm transition-all duration-300 ${className}`}
    >
      {/* Decorative subtle background sparkles & glow */}
      <div className="absolute top-0 right-0 -mr-8 -mt-8 h-32 w-32 rounded-full bg-[#A63D46]/15 dark:bg-[#A63D46]/10 blur-2xl pointer-events-none" />
      <div className="absolute bottom-0 left-12 -mb-6 h-24 w-24 rounded-full bg-[#141416]/50 dark:bg-[#A63D46]/20 blur-xl pointer-events-none" />

      <div className="relative flex flex-col md:flex-row items-center md:items-start gap-4 md:gap-6">
        {/* Companion Character Presentation on Left */}
        <div className="flex flex-col items-center flex-shrink-0 group">
          <div className="relative w-28 h-36 sm:w-32 sm:h-40 md:w-36 md:h-44 flex items-center justify-center">
            {/* Soft backdrop glow behind character */}
            <div className="absolute inset-2 rounded-2xl bg-gradient-to-t from-[#A63D46]/10 to-transparent dark:from-[#A63D46]/10 -z-10" />

            {/* Float & Wave animated container */}
            <div className="w-full h-full animate-companion-float">
              <div className="w-full h-full animate-companion-wave flex items-center justify-center">
                <img
                  src={companion.avatarSrc}
                  alt={`${companion.name} Avatar Companion`}
                  className="max-h-full max-w-full object-contain drop-shadow-md select-none pointer-events-none"
                  style={{
                    filter: 'drop-shadow(0 6px 12px rgba(166, 61, 70, 0.15))',
                  }}
                />
              </div>
            </div>

            {/* Sparkle badge floating nearby */}
            <div className="absolute -top-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#A63D46] text-[#A63D46] shadow-sm animate-sparkle-twinkle border border-white dark:border-[#A63D46]">
              <Sparkles className="h-3.5 w-3.5" />
            </div>
          </div>

          <div className="text-center mt-1">
            <span className="font-serif font-extrabold text-xs text-[#A63D46] dark:text-[#A63D46] block">
              {companion.name}
            </span>
            <span className="text-[10px] text-[#8A8D93] dark:text-[#8A8D93] font-medium flex items-center justify-center gap-1">
              <ShieldCheck className="h-2.5 w-2.5 text-[#A63D46] dark:text-[#A63D46]" />
              GoReflexa Companion
            </span>
          </div>
        </div>

        {/* Speech Bubble on Right */}
        <div className="flex-1 w-full flex flex-col justify-center">
          <AvatarMessageBubble
            speakerName={companion.name}
            badge={isProofWindowOpen ? 'Proof Time 📸' : 'Daily Guide'}
            message={messageText}
            actionLabel={actionLabel}
            onAction={onAction}
            actionIcon={actionIcon}
            onDismiss={() => setDismissed(true)}
            variant={variant}
          />
        </div>
      </div>
    </div>
  );
};
