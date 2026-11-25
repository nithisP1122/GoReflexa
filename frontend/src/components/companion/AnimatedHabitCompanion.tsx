'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  getCompanionAvatar,
  isCompanionActive,
  getRandomMotivation,
  CompanionAction,
} from '../../utils/companionUtils';
import { CharacterAnimation } from './CharacterAnimation';
import { CompanionSpeechBubble } from './CompanionSpeechBubble';
import { Camera, Plus, Sparkles, Heart } from 'lucide-react';

interface AnimatedHabitCompanionProps {
  totalHabits: number;
  pendingHabitsCount: number;
  isProofWindowOpen: boolean;
  onOpenCreateHabit?: () => void;
  onOpenProofModal?: () => void;
  className?: string;
}

export const AnimatedHabitCompanion: React.FC<AnimatedHabitCompanionProps> = ({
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
  const [actionState, setActionState] = useState<CompanionAction>('wave');

  useEffect(() => {
    setMotivationText(getRandomMotivation());
  }, []);

  // Determine initial action state and cycle welcome experience
  useEffect(() => {
    if (totalHabits === 0) {
      setActionState('point');
    } else if (isProofWindowOpen && pendingHabitsCount > 0) {
      setActionState('pleading');
    } else {
      // Welcome sequence: wave for 3s then blow a kiss
      setActionState('wave');
      const timer = setTimeout(() => {
        setActionState('kiss');
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [totalHabits, isProofWindowOpen, pendingHabitsCount]);

  if (dismissed || !isCompanionActive(user)) {
    return null;
  }

  const companion = getCompanionAvatar(user);

  let badge = 'Guide';
  let title: string | undefined = undefined;
  let message = 'Heyyy! Welcome back!';
  let subMessage: string | undefined = 'Missed you! Ready to make today amazing?';
  let actionLabel: string | undefined = undefined;
  let onAction: (() => void) | undefined = undefined;
  let actionIcon: React.ReactNode = undefined;
  let variant: 'normal' | 'celebration' | 'alert' | 'unlocked' = 'normal';

  if (totalHabits === 0) {
    badge = 'Start Here';
    title = 'Welcome to GoReflexa! 🥰';
    message = "Let's start your journey! Create your first habit.";
    subMessage = "I'll cheer you on every single day!";
    actionLabel = 'Create Your First Habit 🌟';
    onAction = onOpenCreateHabit;
    actionIcon = <Plus className="h-3.5 w-3.5" />;
    variant = 'celebration';
  } else if (isProofWindowOpen && pendingHabitsCount > 0) {
    badge = "It's 6 PM! 🌟";
    title = 'Proof pleaseee! 🥺📸';
    message = "Show me what you accomplished today! I'm waiting for you! 💚";
    subMessage = `${pendingHabitsCount} habit${
      pendingHabitsCount > 1 ? 's' : ''
    } pending proof before midnight.`;
    if (onOpenProofModal) {
      actionLabel = 'Upload Proof 📸';
      onAction = onOpenProofModal;
      actionIcon = <Camera className="h-3.5 w-3.5" />;
    }
    variant = 'unlocked';
  } else if (isProofWindowOpen && pendingHabitsCount === 0) {
    badge = 'Completed! 🌟';
    title = "All Caught Up! 🎉";
    message = 'You completed all your scheduled disciplines for today! Outstanding consistency.';
    subMessage = 'Rest well and see you tomorrow morning!';
    variant = 'celebration';
  } else {
    // Before 6 PM motivational state
    badge = 'Daily Focus';
    message = motivationText || 'Keep going! Your proof time is getting closer! 💚';
    subMessage = 'Proof upload window unlocks at 6:00 PM.';
    variant = 'normal';
  }

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border border-[#2C2D31] dark:border-[#2C2D31] bg-gradient-to-r from-[#F8FAFD] via-[#FFFFFF] to-[#F7FAFE] dark:from-[#111C38] dark:via-[#152244] dark:to-[#111C38] p-4 sm:p-6 shadow-sm transition-all duration-300 ${className}`}
    >
      {/* Decorative ambient background accents */}
      <div className="absolute top-0 right-0 -mr-8 -mt-8 h-32 w-32 rounded-full bg-[#A63D46]/15 dark:bg-[#A63D46]/10 blur-2xl pointer-events-none" />
      <div className="absolute bottom-0 left-12 -mb-6 h-24 w-24 rounded-full bg-[#141416]/50 dark:bg-[#A63D46]/20 blur-xl pointer-events-none" />

      <div className="relative flex flex-col md:flex-row items-center md:items-start gap-4 md:gap-6">
        {/* Animated 3D Chibi Character */}
        <div className="flex flex-col items-center flex-shrink-0 group">
          <CharacterAnimation
            character={companion.character}
            action={actionState}
            size="md"
            showParticles={true}
            onClick={() => {
              // Click cycles to blowing kiss or dancing!
              setActionState((prev) => (prev === 'kiss' ? 'dance' : 'kiss'));
            }}
          />
          <div className="text-center mt-1">
            <span className="font-serif font-extrabold text-xs text-[#A63D46] dark:text-[#A63D46] block">
              {companion.name}
            </span>
            <span className="text-[10px] text-[#8A8D93] dark:text-[#8A8D93] font-medium flex items-center justify-center gap-1">
              <Sparkles className="h-2.5 w-2.5 text-[#A63D46] dark:text-[#A63D46]" />
              GoReflexa Companion
            </span>
          </div>
        </div>

        {/* Speech Bubble */}
        <div className="flex-1 w-full flex flex-col justify-center">
          <CompanionSpeechBubble
            speakerName={companion.name}
            badge={badge}
            title={title}
            message={message}
            subMessage={subMessage}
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
