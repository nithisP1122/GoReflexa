import { User } from '../models/User';
import { Achievement } from '../models/Achievement';
import { UserAchievement } from '../models/UserAchievement';
import { Notification } from '../models/Notification';
import { ProofType } from '../models/ProofSubmission';

export interface XpAwardResult {
  xpAwarded: number;
  totalXp: number;
  oldLevel: number;
  newLevel: number;
  leveledUp: boolean;
  unlockedAchievements: Array<{ title: string; description: string; xpReward: number }>;
}

export const calculateLevel = (xp: number): number => {
  if (xp < 200) return 1;
  if (xp < 500) return 2;
  if (xp < 1000) return 3;
  if (xp < 2000) return 4;
  if (xp < 3500) return 5;
  return 5 + Math.floor((xp - 3500) / 1500);
};

export const getNextLevelThreshold = (level: number): number => {
  if (level === 1) return 200;
  if (level === 2) return 500;
  if (level === 3) return 1000;
  if (level === 4) return 2000;
  if (level === 5) return 3500;
  return 3500 + (level - 5) * 1500;
};

export const awardHabitCompletionXp = async (
  userId: string,
  proofType?: ProofType,
  isStreakBonus = false
): Promise<XpAwardResult> => {
  let basePoints = 50;

  if (proofType === 'photo' || proofType === 'video') {
    basePoints += 15;
  } else if (proofType === 'note') {
    basePoints += 10;
  }

  if (isStreakBonus) {
    basePoints += 20;
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new Error('User not found');
  }

  const oldLevel = user.level || 1;
  const newTotalXp = (user.xp || 0) + basePoints;
  const newLevel = calculateLevel(newTotalXp);
  const leveledUp = newLevel > oldLevel;

  user.xp = newTotalXp;
  user.level = newLevel;
  user.honorPoints = (user.honorPoints || 0) + basePoints;
  await user.save();

  // Create Level Up notification if applicable
  if (leveledUp) {
    await Notification.create({
      user: user._id,
      title: '🎉 Level Up Achieved!',
      message: `Congratulations! You reached Level ${newLevel}! Keep your habit momentum soaring.`,
      type: 'level_up',
      metadata: { oldLevel, newLevel },
    });
  }

  // Check achievements
  const unlockedAchievements: Array<{ title: string; description: string; xpReward: number }> = [];
  const achievements = await Achievement.find({ isActive: true });

  for (const ach of achievements) {
    const alreadyEarned = await UserAchievement.findOne({ user: user._id, achievement: ach._id });
    if (alreadyEarned) continue;

    let qualifies = false;
    if (ach.criteriaType === 'reach_level' && newLevel >= ach.targetValue) {
      qualifies = true;
    }

    if (qualifies) {
      await UserAchievement.create({
        user: user._id,
        achievement: ach._id,
        unlockedAt: new Date(),
        xpClaimed: true,
      });

      user.xp += ach.xpReward;
      user.honorPoints += ach.xpReward;
      await user.save();

      await Notification.create({
        user: user._id,
        title: `🏆 Achievement Unlocked: ${ach.title}`,
        message: `${ach.description} (+${ach.xpReward} XP)`,
        type: 'achievement',
        metadata: { achievementId: ach._id },
      });

      unlockedAchievements.push({
        title: ach.title,
        description: ach.description,
        xpReward: ach.xpReward,
      });
    }
  }

  return {
    xpAwarded: basePoints,
    totalXp: user.xp,
    oldLevel,
    newLevel: user.level,
    leveledUp,
    unlockedAchievements,
  };
};
