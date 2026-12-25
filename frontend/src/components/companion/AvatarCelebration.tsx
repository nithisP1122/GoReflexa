'use client';

import React, { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getCompanionAvatar } from '../../utils/companionUtils';
import { Sparkles, X, Heart, Award, CheckCircle2, AlertCircle } from 'lucide-react';
import confetti from 'canvas-confetti';

export type CelebrationType = 'habit_created' | 'proof_submitted' | 'approval' | 'rejection';

interface AvatarCelebrationProps {
  isOpen: boolean;
  type: CelebrationType;
  habitName: string;
  points?: number;
  reason?: string;
  onClose: () => void;
  autoDismissMs?: number;
}

export const AvatarCelebration: React.FC<AvatarCelebrationProps> = ({
  isOpen,
  type,
  habitName,
  points = 10,
  reason,
  onClose,
  autoDismissMs = 6000,
}) => {
  const { user } = useAuth();
  const companion = getCompanionAvatar(user);

  useEffect(() => {
    if (!isOpen) return;

    // Confetti effect on positive celebrations
    if (type !== 'rejection') {
      try {
        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#174F4B', '#174F4B', '#174F4B', '#EDF4FE', '#D4AF37'],
        });
      } catch (e) {
        // Confetti fallback
      }
    }

    if (autoDismissMs > 0) {
      const timer = setTimeout(() => {
        onClose();
      }, autoDismissMs);
      return () => clearTimeout(timer);
    }
  }, [isOpen, type, autoDismissMs, onClose]);

  if (!isOpen) return null;

  const getContent = () => {
    switch (type) {
      case 'habit_created':
        return {
          title: 'New Habit Created! 🎉',
          badge: 'Consistency Unlocked',
          badgeColor: 'bg-[#174F4B] text-[#174F4B]',
          message: `Yay! Your new habit "${habitName}" is ready! 🎉 Every small step makes you stronger. You've got this!`,
          subtext: 'Your journey to building durable daily rituals begins today.',
          accentIcon: <Sparkles className="h-6 w-6 text-[#174F4B]" />,
        };
      case 'proof_submitted':
        return {
          title: 'Proof Submitted! 🥰',
          badge: 'Pending Review',
          badgeColor: 'bg-[#965A18] text-white',
          message: `Wow! You did it! 🥰 Your proof for "${habitName}" has been submitted! Let's wait for the admin review. I'm proud of you! 💚`,
          subtext: 'Review in progress. +10 HP Points will be awarded once verified by admin.',
          accentIcon: <CheckCircle2 className="h-6 w-6 text-[#174F4B]" />,
        };
      case 'approval':
        return {
          title: 'Habit Approved! 🌟',
          badge: `+${points} HP Points Earned!`,
          badgeColor: 'bg-[#174F4B] text-[#D4AF37]',
          message: `You're amazing! 🎉 Your habit "${habitName}" has been approved! You earned +${points} HP Points! 💚`,
          subtext: 'Your streak and consistency points have been credited to your profile.',
          accentIcon: <Award className="h-6 w-6 text-[#D4AF37]" />,
        };
      case 'rejection':
        return {
          title: 'Keep Going! 💚',
          badge: 'Need Another Attempt',
          badgeColor: 'bg-[#C25447] text-white',
          message: `It's okay! Don't feel bad. 💚 Take a little step and try again. I believe in you!`,
          subtext: reason
            ? `Admin feedback: "${reason}"`
            : 'Review your submission notes and try submitting authentic proof next time.',
          accentIcon: <AlertCircle className="h-6 w-6 text-[#C25447]" />,
        };
    }
  };

  const content = getContent();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14213D]/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg rounded-3xl bg-white dark:bg-[#FAF7F0] p-6 sm:p-8 shadow-2xl border border-[#E3DDD0] dark:border-[#E3DDD0] text-center overflow-hidden">
        {/* Top glowing ambient effect */}
        <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-48 h-48 bg-[#174F4B]/25 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 rounded-xl p-2 text-[#48565C] hover:bg-[#FAF7F0] dark:hover:bg-[#DCE7DF]/55 hover:text-[#263746] dark:hover:text-[#263746] transition"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Animated Avatar Character Presentation */}
        <div className="relative mx-auto mb-4 w-32 h-44 flex items-center justify-center">
          <div className="w-full h-full animate-companion-float">
            <div className="w-full h-full animate-companion-wave flex items-center justify-center">
              <img
                src={companion.avatarSrc}
                alt={`${companion.name} Avatar`}
                className="max-h-full max-w-full object-contain select-none pointer-events-none"
                style={{
                  filter: 'drop-shadow(0 8px 16px rgba(23, 79, 75, 0.14))',
                }}
              />
            </div>
          </div>

          <div className="absolute -bottom-1 -right-2 flex h-8 w-8 items-center justify-center rounded-full bg-white dark:bg-[#FAF7F0] shadow-md border border-[#E3DDD0] dark:border-[#E3DDD0]">
            {content.accentIcon}
          </div>
        </div>

        {/* Badge */}
        <div className="inline-flex items-center space-x-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider mb-2 shadow-xs">
          <span className={`px-2.5 py-0.5 rounded-full ${content.badgeColor}`}>
            {content.badge}
          </span>
        </div>

        {/* Main Title */}
        <h3 className="text-xl sm:text-2xl font-extrabold font-serif text-[#263746] dark:text-[#263746]">
          {content.title}
        </h3>

        {/* Speech Bubble Card */}
        <div className="mt-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#F5F0E6] border border-[#E3DDD0] dark:border-[#E3DDD0] p-4 text-left shadow-xs">
          <div className="flex items-center space-x-1.5 mb-1.5 text-xs font-bold text-[#174F4B] dark:text-[#174F4B]">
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
