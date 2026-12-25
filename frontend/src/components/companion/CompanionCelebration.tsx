'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  getCompanionAvatar,
  CompanionAction,
  CompanionCharacter,
  COMPANION_AVATARS,
} from '../../utils/companionUtils';
import { CharacterAnimation } from './CharacterAnimation';
import { Sparkles, X, Heart, Award, CheckCircle2, AlertCircle } from 'lucide-react';
import confetti from 'canvas-confetti';

export type CompanionCelebrationType =
  | 'welcome'
  | 'habit_created'
  | 'proof_submitted'
  | 'approval'
  | 'rejection';

interface CompanionCelebrationProps {
  isOpen: boolean;
  type: CompanionCelebrationType;
  habitName?: string;
  points?: number;
  reason?: string;
  character?: CompanionCharacter;
  onClose: () => void;
  autoDismissMs?: number;
}

export const CompanionCelebration: React.FC<CompanionCelebrationProps> = ({
  isOpen,
  type,
  habitName = 'Daily Habit',
  points = 10,
  reason,
  character,
  onClose,
  autoDismissMs = 6500,
}) => {
  const { user } = useAuth();
  const companion = character ? COMPANION_AVATARS[character] : getCompanionAvatar(user);
  const getInitialAction = (t: CompanionCelebrationType): CompanionAction => {
    switch (t) {
      case 'welcome':
        return 'wave';
      case 'habit_created':
      case 'approval':
        return 'jump';
      case 'proof_submitted':
        return 'thumbs_up';
      case 'rejection':
        return 'gentle';
      default:
        return 'celebrate';
    }
  };

  const [currentAction, setCurrentAction] = useState<CompanionAction>(getInitialAction(type));

  useEffect(() => {
    if (!isOpen) return;

    setCurrentAction(getInitialAction(type));

    // Trigger confetti on milestone events only (never on routine welcome)
    if (type !== 'rejection' && type !== 'welcome') {
      try {
        confetti({
          particleCount: 65,
          spread: 75,
          origin: { y: 0.6 },
          colors: ['#174F4B', '#174F4B', '#48565C', '#EDF4FE', '#D4AF37'],
        });
      } catch {
        // Fallback
      }
    }

    // Set animation pose sequence based on event
    if (type === 'welcome') {
      setCurrentAction('wave');
      const timer = setTimeout(() => setCurrentAction('kiss'), 2200);
      return () => clearTimeout(timer);
    } else if (type === 'habit_created') {
      setCurrentAction('jump');
      const timer = setTimeout(() => setCurrentAction('dance'), 2000);
      return () => clearTimeout(timer);
    } else if (type === 'approval') {
      setCurrentAction('jump');
      const timer = setTimeout(() => setCurrentAction('dance'), 2000);
      return () => clearTimeout(timer);
    } else if (type === 'proof_submitted') {
      setCurrentAction('thumbs_up');
    } else if (type === 'rejection') {
      setCurrentAction('gentle');
    }

    if (autoDismissMs > 0) {
      const dismissTimer = setTimeout(() => {
        onClose();
      }, autoDismissMs);
      return () => clearTimeout(dismissTimer);
    }
  }, [isOpen, type, autoDismissMs, onClose]);

  if (!isOpen) return null;

  const getContent = () => {
    switch (type) {
      case 'welcome':
        return {
          badge: 'Welcome Back!',
          badgeColor: 'bg-[#174F4B] text-[#174F4B]',
          title: 'Heyyy! Welcome back!',
          message: 'Missed you! Ready to make today amazing?',
          subtext: 'Your daily disciplines and streaks are ready for today.',
          accentIcon: <Heart className="h-5 w-5 text-[#174F4B] fill-current" />,
        };
      case 'habit_created':
        return {
          badge: 'Habit Ready 🎉',
          badgeColor: 'bg-[#174F4B] text-[#D4AF37]',
          title: 'Yayyy! Your new habit is ready! 🎉',
          message: `One more step towards your goals! I'm proud of you! "${habitName}" is now active in your daily routines.`,
          subtext: 'Upload proof between 6:00 PM and midnight to maintain your consistency.',
          accentIcon: <Sparkles className="h-5 w-5 text-[#D4AF37]" />,
        };
      case 'proof_submitted':
        return {
          badge: 'Proof Submitted 📸',
          badgeColor: 'bg-[#965A18] text-white',
          title: 'Wow! You did it! 🥰',
          message: `Your proof for "${habitName}" has been submitted! Let's wait for the admin review. I'm proud of you! 💚`,
          subtext: 'Pending admin review. +10 HP Points will be awarded upon approval.',
          accentIcon: <CheckCircle2 className="h-5 w-5 text-[#174F4B]" />,
        };
      case 'approval':
        return {
          badge: `+${points} HP Points Earned! 🌟`,
          badgeColor: 'bg-[#174F4B] text-[#D4AF37]',
          title: 'You did it! 🎉 Your habit is approved!',
          message: `You earned +${points} HP Points! 💚 Consistency is your superpower!`,
          subtext: `"${habitName}" has been verified by admin and recorded to your streak.`,
          accentIcon: <Award className="h-5 w-5 text-[#D4AF37]" />,
        };
      case 'rejection':
        return {
          badge: 'Gentle Support 💚',
          badgeColor: 'bg-[#C25447] text-white',
          title: "It's okay! Don't feel bad. 💚",
          message: 'Take a little step and try again. I believe in you!',
          subtext: reason
            ? `Admin note: "${reason}"`
            : 'You can submit a revised photo, note, or video proof during the upload window.',
          accentIcon: <AlertCircle className="h-5 w-5 text-[#C25447]" />,
        };
    }
  };

  const content = getContent();

  // Keep welcome greeting subtle and non-intrusive
  if (type === 'welcome') {
    return (
      <div className="fixed bottom-5 right-5 z-40 max-w-xs rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] px-4 py-3 shadow-xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-[#263746] truncate">
            Welcome back, {user?.name || 'friend'}
          </p>
          <p className="text-[11px] text-[#48565C] truncate">
            Your habits and schedule are ready.
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close welcome notice"
          className="rounded-lg p-1 text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#263746] transition shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14213D]/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg rounded-3xl bg-white dark:bg-[#FAF7F0] p-6 sm:p-8 shadow-2xl border border-[#E3DDD0] dark:border-[#E3DDD0] text-center overflow-hidden">
        {/* Ambient Top Glow */}
        <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-48 h-48 bg-[#174F4B]/25 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close celebration"
          className="absolute top-4 right-4 rounded-xl p-2 text-[#48565C] hover:bg-[#FAF7F0] dark:hover:bg-[#DCE7DF]/55 hover:text-[#263746] dark:hover:text-[#263746] transition"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Animated 3D Chibi Character */}
        <div className="relative mx-auto mb-3 flex items-center justify-center">
          <CharacterAnimation
            character={companion.character}
            action={currentAction}
            size="lg"
            showParticles={true}
          />
        </div>

        {/* Badge */}
        <div className="inline-flex items-center space-x-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider mb-2 shadow-xs">
          <span className={`px-2.5 py-0.5 rounded-full ${content.badgeColor}`}>
            {content.badge}
          </span>
        </div>

        {/* Title */}
        <h3 className="text-xl sm:text-2xl font-extrabold font-serif text-[#263746] dark:text-[#263746]">
          {content.title}
        </h3>

        {/* Speech Card */}
        <div className="mt-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#F5F0E6] border border-[#E3DDD0] dark:border-[#E3DDD0] p-4 text-left shadow-xs">
          <div className="flex items-center space-x-1.5 mb-1 text-xs font-bold text-[#174F4B] dark:text-[#174F4B]">
            <Heart className="h-3.5 w-3.5 fill-current text-[#174F4B] dark:text-[#174F4B]" />
            <span>{companion.name} says:</span>
          </div>
          <p className="text-sm font-semibold text-[#263746] dark:text-[#E7EDF5] leading-relaxed">
            {content.message}
          </p>
          {content.subtext && (
            <p className="text-xs text-[#48565C] dark:text-[#48565C] mt-2 pt-2 border-t border-[#E3DDD0] dark:border-[#E3DDD0]">
              {content.subtext}
            </p>
          )}
        </div>

        {/* Action Button */}
        <button
          onClick={onClose}
          className="mt-6 w-full rounded-2xl bg-[#174F4B] hover:bg-[#1F635D] py-3 text-sm font-bold text-white shadow-card transition transform active:scale-98"
        >
          Thank You, {companion.name}! 💚
        </button>
      </div>
    </div>
  );
};
