'use client';

import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { getCompanionAvatar, isCompanionActive } from '../../utils/companionUtils';
import { CharacterAnimation } from './CharacterAnimation';
import { CompanionSpeechBubble } from './CompanionSpeechBubble';
import { Camera, Clock, X, Sparkles } from 'lucide-react';

interface ProofPleaseReminderProps {
  isProofWindowOpen: boolean;
  pendingHabitsCount: number;
  onOpenProofModal: () => void;
  onDismiss?: () => void;
  className?: string;
}

export const ProofPleaseReminder: React.FC<ProofPleaseReminderProps> = ({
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
          aria-label="Dismiss 6 PM reminder"
          className="absolute top-3 right-3 rounded-full p-1.5 text-[#48565C] dark:text-[#48565C] hover:bg-white/80 dark:hover:bg-[#FAF7F0] hover:text-[#263746] transition z-10"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      <div className="flex flex-col md:flex-row items-center md:items-start gap-4 md:gap-6">
        {/* Animated Chibi Character holding exact signboard */}
        <div className="flex flex-col items-center flex-shrink-0">
          <CharacterAnimation
            character={companion.character}
            action="pleading"
            size="md"
            showParticles={true}
          />
          <div className="mt-1 text-center">
            <span className="text-xs font-serif font-extrabold text-[#174F4B] dark:text-[#174F4B] block">
              {companion.name}
            </span>
            <span className="text-[10px] text-[#48565C] dark:text-[#48565C] font-medium flex items-center justify-center gap-1">
              <Sparkles className="h-2.5 w-2.5 text-[#D4AF37]" />
              Proof Upload Open
            </span>
          </div>
        </div>

        {/* Speech Bubble */}
        <div className="flex-1 w-full">
          <CompanionSpeechBubble
            speakerName={companion.name}
            badge="It's 6 PM! 🌟"
            title="Proof pleaseee! 🥺📸"
            message="Show me what you accomplished today! I'm waiting for you! 💚"
            subMessage={`${pendingHabitsCount} habit${
              pendingHabitsCount > 1 ? 's' : ''
            } awaiting your authentic proof before midnight (11:59 PM).`}
            actionLabel="Upload Proof 📸"
            onAction={onOpenProofModal}
            actionIcon={<Camera className="h-3.5 w-3.5" />}
            onDismiss={onDismiss}
            variant="unlocked"
          />
        </div>
      </div>
    </div>
  );
};
