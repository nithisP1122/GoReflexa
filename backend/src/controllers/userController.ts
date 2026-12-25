import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { User } from '../models/User';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { ProofSubmission } from '../models/ProofSubmission';
import { UserAchievement } from '../models/UserAchievement';
import { Message } from '../models/Message';
import { Notification } from '../models/Notification';
import { Story } from '../models/Story';
import { Alarm } from '../models/Alarm';
import { HABIT_HISTORY_NOTIFICATION_TYPES } from '../utils/notificationDispatcher';
import { getTimeInfo } from '../utils/timeUtils';
import { shiftCalendarDate } from '../utils/streakCalculator';
import { reconcileExpiredHabitsForUser } from '../services/habitLifecycleService';
import { sendSuccess, sendError } from '../utils/responseHandler';

export const getUserDashboardStats = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const user = req.user || (await User.findById(userId));

    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const userTimezone = user.timezone || 'Asia/Kolkata';
    const timeInfo = getTimeInfo(userTimezone);
    const todayStr = timeInfo.dateStr;
    const sevenDaysAgoStr = shiftCalendarDate(todayStr, -6);
    const currentMonthPrefix = todayStr.substring(0, 7); // e.g. "2026-12"

    // Ensure overdue one-day habits transition before computing dashboard counts
    await reconcileExpiredHabitsForUser(userId, userTimezone, timeInfo);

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
      Habit.countDocuments({
        user: userId,
        isArchived: false,
        $or: [{ lifecycleStatus: 'active' }, { lifecycleStatus: { $exists: false } }],
      }),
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

    // Past 7 days daily trend in user timezone (Asia/Kolkata default)
    const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const last7DaysData: Array<{ date: string; dayName: string; completed: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const dStr = shiftCalendarDate(todayStr, -i);
      const dayIdx = new Date(`${dStr}T12:00:00Z`).getUTCDay();
      last7DaysData.push({
        date: dStr,
        dayName: WEEKDAY_SHORT[dayIdx],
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

/**
 * GET /api/users/shell-bootstrap
 * Consolidated single-RTT bootstrap payload for app shell providers, navbar, bottom nav, and alarms.
 */
export const getShellBootstrap = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = req.user;
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const userId = user._id;
    const now = new Date();
    const userTimezone = user.timezone || 'Asia/Kolkata';

    await reconcileExpiredHabitsForUser(userId, userTimezone).catch(() => {});

    const [unreadMessagesCount, unreadNotificationsCount, ownStoryDoc, alarms] = await Promise.all([
      Message.countDocuments({
        receiver: userId,
        isRead: false,
        deletedFor: { $ne: userId },
        isDeletedForEveryone: { $ne: true },
      }),
      Notification.countDocuments({
        user: userId,
        isRead: false,
        type: { $in: HABIT_HISTORY_NOTIFICATION_TYPES },
      }),
      Story.exists({
        user: userId,
        expiresAt: { $gt: now },
        isDeleted: { $ne: true },
      }),
      Alarm.find({ user: userId }).sort({ scheduledAt: 1 }).lean(),
    ]);

    const userObj = typeof (user as any).toObject === 'function' ? (user as any).toObject() : { ...user };
    delete userObj.password;

    sendSuccess(res, 'Shell bootstrap retrieved', {
      user: {
        ...userObj,
        id: user._id.toString(),
      },
      unreadMessagesCount,
      unreadNotificationsCount,
      hasOwnMoment: Boolean(ownStoryDoc),
      alarms,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch shell bootstrap', 500);
  }
};
