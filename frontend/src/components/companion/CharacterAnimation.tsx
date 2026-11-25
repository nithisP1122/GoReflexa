'use client';

import React, { useEffect, useState } from 'react';
import {
  CompanionCharacter,
  CompanionAction,
  getCharacterPoseUrl,
  COMPANION_AVATARS,
} from '../../utils/companionUtils';
import { Heart, Sparkles, Star } from 'lucide-react';

interface CharacterAnimationProps {
  character: CompanionCharacter;
  action?: CompanionAction;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showParticles?: boolean;
  className?: string;
  onClick?: () => void;
}

export const CharacterAnimation: React.FC<CharacterAnimationProps> = ({
  character,
  action = 'idle',
  size = 'md',
  showParticles = true,
  className = '',
  onClick,
}) => {
  const [currentAction, setCurrentAction] = useState<CompanionAction>(action);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    setCurrentAction(action);
  }, [action]);

  const companion = COMPANION_AVATARS[character] || COMPANION_AVATARS.girl;
  const poseUrl = getCharacterPoseUrl(character, currentAction);

  // Size configurations maintaining strict full-body aspect ratio
  const sizeClasses = {
    xs: 'w-14 h-22 sm:w-16 sm:h-24',
    sm: 'w-20 h-32',
    md: 'w-28 h-44 sm:w-32 sm:h-48',
    lg: 'w-36 h-56 sm:w-44 sm:h-64',
    xl: 'w-48 h-72 sm:w-56 sm:h-84',
  };

  // Determine CSS animation class based on action
  const getAnimationClass = () => {
    switch (currentAction) {
      case 'jump':
      case 'celebrate':
        return 'animate-chibi-jump';
      case 'dance':
      case 'clapping':
        return 'animate-chibi-dance';
      case 'pleading':
        return 'animate-chibi-sign';
      case 'kiss':
      case 'wave':
      case 'idle':
      case 'gentle':
      case 'point':
      case 'thumbs_up':
      default:
        return 'animate-chibi-idle';
    }
  };

  const handlePointerEnter = () => {
    setIsHovered(true);
    // Interactive wave or smile on hover if in idle
    if (currentAction === 'idle') {
      setCurrentAction('wave');
    }
  };

  const handlePointerLeave = () => {
    setIsHovered(false);
    if (action === 'idle') {
      setCurrentAction('idle');
    }
  };

  return (
    <div
      onClick={onClick}
      onMouseEnter={handlePointerEnter}
      onMouseLeave={handlePointerLeave}
      className={`relative select-none flex items-center justify-center ${sizeClasses[size]} ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {/* Floating Hearts Particle Effect for Kiss / Gentle Actions */}
      {showParticles && (currentAction === 'kiss' || currentAction === 'gentle') && (
        <div className="absolute inset-0 pointer-events-none overflow-visible z-20">
          <Heart className="absolute top-2 right-1 h-4 w-4 text-[#A63D46] fill-current animate-float-heart-1 drop-shadow-xs" />
          <Heart className="absolute top-6 right-6 h-3.5 w-3.5 text-[#A63D46] fill-current animate-float-heart-2 drop-shadow-xs" />
          <Heart className="absolute top-1 right-8 h-4 w-4 text-[#A63D46] fill-current animate-float-heart-3 drop-shadow-xs" />
        </div>
      )}

      {/* Floating Sparkles Particle Effect for Celebrate / Jump / Thumbs Up */}
      {showParticles &&
        (currentAction === 'jump' ||
          currentAction === 'celebrate' ||
          currentAction === 'dance' ||
          currentAction === 'thumbs_up') && (
          <div className="absolute inset-0 pointer-events-none overflow-visible z-20">
            <Sparkles className="absolute -top-2 left-2 h-4 w-4 text-[#D4AF37] animate-sparkle-twinkle drop-shadow-xs" />
            <Star className="absolute top-4 -right-2 h-3.5 w-3.5 text-[#E6C65A] fill-current animate-sparkle-twinkle drop-shadow-xs" />
            <Sparkles className="absolute -bottom-1 right-2 h-4 w-4 text-[#A63D46] animate-sparkle-twinkle drop-shadow-xs" />
          </div>
        )}

      {/* Soft Ground Shadow */}
      <div className="absolute bottom-1 w-3/4 h-3 bg-[#A63D46]/15 dark:bg-black/30 rounded-full blur-[3px] pointer-events-none transition-all duration-300" />

      {/* Animated 3D Chibi Character Body */}
      <div
        className={`w-full h-full flex items-end justify-center transition-transform duration-300 ${getAnimationClass()} ${
          isHovered ? 'scale-105' : 'scale-100'
        }`}
      >
        <img
          src={poseUrl}
          alt={`${companion.name} (${character}) - ${currentAction}`}
          className="max-h-full max-w-full object-contain pointer-events-none drop-shadow-md select-none"
          style={{
            filter: 'drop-shadow(0 6px 12px rgba(166, 61, 70, 0.18))',
          }}
          loading="eager"
        />
      </div>
    </div>
  );
};
