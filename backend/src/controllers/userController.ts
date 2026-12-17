import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { User } from '../models/User';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { ProofSubmission } from '../models/ProofSubmission';
import { UserAchievement } from '../models/UserAchievement';
import { sendSuccess, sendError } from '../utils/responseHandler';

export const getUserDashboardStats = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const user = req.user || (await User.findById(userId));

    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const sevenDaysAgoStr = sevenDaysAgo.toISOString().split('T')[0];
    const currentMonthPrefix = todayStr.substring(0, 7); // e.g. "2026-11"

    const currentMonthStart = `${currentMonthPrefix}-01`;
    const currentMonthEnd = `${currentMonthPrefix}-31`;

    // Execute all independent database queries in parallel with lean projections & index-backed ranges
    const [
      totalHabits,
      weeklyCompletions,
      monthlyCompletionsCount,
      recentCompletions,
      totalProofs,
      earnedAchievementsCount,
    ] = await Promise.all([
      Habit.countDocuments({ user: userId, isArchived: false }),
      HabitCompletion.find({
        user: userId,
        date: { $gte: sevenDaysAgoStr, $lte: todayStr },
      })
        .select('date')
        .lean(),
      HabitCompletion.countDocuments({
        user: userId,
        date: { $gte: currentMonthStart, $lte: currentMonthEnd },
      }),
      HabitCompletion.find({ user: userId })
        .populate('habit', 'name category')
        .populate('proof', 'proofType mediaUrl')
        .sort({ completedAt: -1 })
        .limit(6)
        .lean(),
      ProofSubmission.countDocuments({ user: userId }),
      UserAchievement.countDocuments({ user: userId }),
    ]);

    const weeklyDateCountMap = new Map<string, number>();
    for (const c of weeklyCompletions as Array<{ date: string }>) {
      weeklyDateCountMap.set(c.date, (weeklyDateCountMap.get(c.date) || 0) + 1);
    }

    const completedTodayCount = weeklyDateCountMap.get(todayStr) || 0;
    const pendingTodayCount = Math.max(0, totalHabits - completedTodayCount);
    const todayProgressPercent = totalHabits > 0 ? Math.round((completedTodayCount / totalHabits) * 100) : 0;

    // Past 7 days daily trend
    const last7DaysData: Array<{ date: string; dayName: string; completed: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dStr = d.toISOString().split('T')[0];
      last7DaysData.push({
        date: dStr,
        dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
        completed: weeklyDateCountMap.get(dStr) || 0,
      });
    }

    sendSuccess(res, 'Dashboard statistics retrieved', {
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        xp: user.xp,
        level: user.level,
        honorPoints: user.honorPoints,
      },
      stats: {
        totalHabits,
        completedTodayCount,
        pendingTodayCount,
        todayProgressPercent,
        weeklyCompletionsCount: weeklyCompletions.length,
        monthlyCompletionsCount,
        totalProofs,
        earnedAchievementsCount,
      },
      chartData: last7DaysData,
      recentActivity: recentCompletions,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch dashboard stats', 500);
  }
};
