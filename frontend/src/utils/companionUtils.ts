import { User } from '../types';

export type CompanionCharacter = 'girl' | 'boy';

export type CompanionAction =
  | 'idle'
  | 'wave'
  | 'kiss'
  | 'jump'
  | 'dance'
  | 'clapping'
  | 'point'
  | 'thumbs_up'
  | 'gentle'
  | 'pleading'
  | 'celebrate';

export interface CompanionPoseMap {
  idle: string;
  wave: string;
  kiss: string;
  jump: string;
  dance: string;
  clapping: string;
  point: string;
  thumbs_up: string;
  gentle: string;
  pleading: string;
  celebrate: string;
}

export interface CompanionInfo {
  character: CompanionCharacter;
  name: string;
  title: string;
  role: string;
  badge: string;
  description: string;
  avatarSrc: string; // Default main asset
  poses: CompanionPoseMap;
}

export const COMPANION_AVATARS: Record<CompanionCharacter, CompanionInfo> = {
  girl: {
    character: 'girl',
    name: 'Rosie',
    title: 'Mindfulness & Discipline Guide',
    role: 'Mindfulness Guide',
    badge: 'Forest Sage',
    description:
      'Brown hairstyle, warm eyes, cheerful expression, royal forest-green outfit with gold accessories.',
    avatarSrc: '/images/avatars/girl-companion.png',
    poses: {
      idle: '/images/avatars/girl-idle.png',
      wave: '/images/avatars/girl-idle.png',
      kiss: '/images/avatars/girl-kiss.png',
      jump: '/images/avatars/girl-jump.png',
      dance: '/images/avatars/girl-jump.png',
      clapping: '/images/avatars/girl-jump.png',
      point: '/images/avatars/girl-thumbsup.png',
      thumbs_up: '/images/avatars/girl-thumbsup.png',
      gentle: '/images/avatars/girl-gentle.png',
      pleading: '/images/avatars/girl-proof.png',
      celebrate: '/images/avatars/girl-jump.png',
    },
  },
  boy: {
    character: 'boy',
    name: 'Leo',
    title: 'Focus & Habit Companion',
    role: 'Focus Companion',
    badge: 'Forest Sage',
    description:
      'Stylish dark brown hair, confident warm smile, royal forest-green outfit with gold accessories.',
    avatarSrc: '/images/avatars/boy-companion.png',
    poses: {
      idle: '/images/avatars/boy-idle.png',
      wave: '/images/avatars/boy-wave.png',
      kiss: '/images/avatars/boy-kiss.png',
      jump: '/images/avatars/boy-jump.png',
      dance: '/images/avatars/boy-jump.png',
      clapping: '/images/avatars/boy-jump.png',
      point: '/images/avatars/boy-point.png',
      thumbs_up: '/images/avatars/boy-point.png',
      gentle: '/images/avatars/boy-idle.png',
      pleading: '/images/avatars/boy-proof.png',
      celebrate: '/images/avatars/boy-jump.png',
    },
  },
};

/**
 * Determine which companion avatar to display.
 * Strict rules:
 * 1. Read user's existing saved avatarPreference ('girl' or 'boy') from database/user object.
 * 2. Check localStorage cached preference to prevent client-side navigation flicker.
 * 3. Never infer from user's name.
 * 4. Never default to Boy during loading or when preference is missing.
 * 5. Default fallback is strictly 'girl' (Rosie).
 * Never randomly switch characters.
 */
export function getCompanionAvatar(user?: Partial<User> | null): CompanionInfo {
  // 1. Explicit database avatarPreference from user object
  if (user?.avatarPreference === 'boy') {
    return COMPANION_AVATARS.boy;
  }
  if (user?.avatarPreference === 'girl') {
    return COMPANION_AVATARS.girl;
  }

  // 2. Synchronous cached client-side preference to eliminate navigation flicker
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem('goreflexa_avatar_preference');
      if (cached === 'boy') {
        return COMPANION_AVATARS.boy;
      }
      if (cached === 'girl') {
        return COMPANION_AVATARS.girl;
      }
    } catch (e) {
      // Ignore storage errors
    }
  }

  // 3. Fallback to profile gender only if explicitly set and no explicit avatarPreference
  const g = (user?.gender || '').toLowerCase().trim();
  if (g === 'male' || g === 'boy' || g === 'man') {
    return COMPANION_AVATARS.boy;
  }
  if (g === 'female' || g === 'girl' || g === 'woman') {
    return COMPANION_AVATARS.girl;
  }

  // 4. Default fallback is strictly 'girl' (Rosie) - NEVER default to Boy
  return COMPANION_AVATARS.girl;
}

/**
 * Get the exact image asset URL for a specific character and action.
 */
export function getCharacterPoseUrl(
  character: CompanionCharacter,
  action: CompanionAction
): string {
  const companion = COMPANION_AVATARS[character] || COMPANION_AVATARS.girl;
  return companion.poses[action] || companion.avatarSrc;
}

/**
 * Check whether motivational companion prompts are enabled by the user.
 */
export function isCompanionActive(user?: Partial<User> | null): boolean {
  if (!user) return true;
  if (user.companionSettings && user.companionSettings.enabled === false) {
    return false;
  }
  return true;
}

/**
 * Rotating motivational messages before 6 PM
 */
export const BEFORE_PROOF_MOTIVATIONS = [
  'Keep going! Your proof time is getting closer! 💚',
  'Every disciplined moment counts! You are on track! 🌱',
  'Stay mindful today. Your evening proof window opens at 6:00 PM! ✨',
  'Consistency is your superpower. I believe in you! 🌸',
  'Small daily efforts lead to monumental growth. You got this! 🌟',
];

export function getRandomMotivation(): string {
  const index = Math.floor(Math.random() * BEFORE_PROOF_MOTIVATIONS.length);
  return BEFORE_PROOF_MOTIVATIONS[index];
}
