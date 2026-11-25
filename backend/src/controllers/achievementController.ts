import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Achievement } from '../models/Achievement';
import { UserAchievement } from '../models/UserAchievement';
import { Reward } from '../models/Reward';
import { User } from '../models/User';
import { Notification } from '../models/Notification';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { ProofSubmission } from '../models/ProofSubmission';
import { getNextLevelThreshold } from '../services/xpService';
import { sendSuccess, sendError } from '../utils/responseHandler';

export const getGamificationStats = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.user!._id);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const currentLevel = user.level || 1;
    const currentXp = user.xp || 0;
    const nextLevelXp = getNextLevelThreshold(currentLevel);
    const prevLevelXp = currentLevel === 1 ? 0 : getNextLevelThreshold(currentLevel - 1);

    const levelSpan = Math.max(1, nextLevelXp - prevLevelXp);
    const progressInCurrentLevel = Math.max(0, currentXp - prevLevelXp);
    const progressPercentage = Math.min(100, Math.round((progressInCurrentLevel / levelSpan) * 100));

    const totalCompletions = await HabitCompletion.countDocuments({ user: user._id });
    const totalProofs = await ProofSubmission.countDocuments({ user: user._id });
    const habits = await Habit.find({ user: user._id, isArchived: false });
    const maxStreak = habits.reduce((max, h) => Math.max(max, h.longestStreak || 0), 0);
    const earnedAchievementsCount = await UserAchievement.countDocuments({ user: user._id });

    sendSuccess(res, 'Gamification stats retrieved', {
      xp: currentXp,
      level: currentLevel,
      honorPoints: user.honorPoints || 0,
      nextLevelXp,
      prevLevelXp,
      progressPercentage,
      totalCompletions,
      totalProofs,
      maxStreak,
      earnedAchievementsCount,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve stats', 500);
  }
};

export const getAchievements = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    // Achievements feature retired - safe backward-compatible response
    sendSuccess(res, 'Achievements feature retired', {
      achievements: [],
      earnedCount: 0,
      totalCount: 0,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch achievements', 500);
  }
};

export const getRewards = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rewards = await Reward.find({ isActive: true }).sort({ costXP: 1 });
    const user = await User.findById(req.user!._id);

    sendSuccess(res, 'Rewards fetched', {
      rewards,
      userHonorPoints: user?.honorPoints || 0,
      userLevel: user?.level || 1,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch rewards', 500);
  }
};

export const claimReward = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { rewardId } = req.body;
    const user = await User.findById(req.user!._id);
    const reward = await Reward.findById(rewardId);

    if (!user || !reward) {
      sendError(res, 'User or reward not found', 404);
      return;
    }

    if ((user.honorPoints || 0) < reward.costXP) {
      sendError(res, `Insufficient Honor Points. You need ${reward.costXP} Honor Points to claim this reward.`, 400);
      return;
    }

    user.honorPoints -= reward.costXP;
    await user.save();

    await Notification.create({
      user: user._id,
      title: `🎁 Reward Claimed: ${reward.title}`,
      message: `You successfully redeemed "${reward.title}" for ${reward.costXP} Honor Points!`,
      type: 'reward',
      metadata: { rewardId: reward._id },
    });

    sendSuccess(res, `Successfully claimed ${reward.title}!`, {
      remainingHonorPoints: user.honorPoints,
      reward,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to claim reward', 500);
  }
};
