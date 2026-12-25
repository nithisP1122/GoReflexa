import mongoose from 'mongoose';
import { HabitCompletion } from '../models/HabitCompletion';
import { Habit } from '../models/Habit';
import { User } from '../models/User';
import {
  calculateDailyHabitStreak,
  DailyStreakSummary,
  formatLocalDateStr,
  shiftCalendarDate,
} from '../utils/streakCalculator';
import { logUserActivity } from './activityService';
import { dispatchNotification } from '../utils/notificationDispatcher';

const MILESTONE_VALUES = new Set([3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365]);

/**
 * Updates an individual habit's own streak metrics (timezone-aware)
 * AND triggers the full daily calendar-day user streak recalculation.
 */
export const updateHabitStreak = async (
  habitId: string,
  userId: string
): Promise<{ currentStreak: number; longestStreak: number }> => {
  const [completions, habit, user] = await Promise.all([
    HabitCompletion.find({ habit: habitId, user: userId }).sort({ date: -1 }).lean(),
    Habit.findById(habitId),
    User.findById(userId).select('timezone').lean(),
  ]);

  if (completions.length === 0) {
    if (habit) {
      habit.currentStreak = 0;
      habit.totalCompletions = 0;
      await habit.save();
    }
    await recalculateUserDayStreak(userId);
    return { currentStreak: 0, longestStreak: habit?.longestStreak || 0 };
  }

  const tz = user?.timezone || 'Asia/Kolkata';
  const completionDates = new Set(completions.map((c: any) => c.date));
  const todayStr = formatLocalDateStr(new Date(), tz);
  const yesterdayStr = shiftCalendarDate(todayStr, -1);

  let streak = 0;
  let cursor = completionDates.has(todayStr) ? todayStr : yesterdayStr;

  while (completionDates.has(cursor)) {
    streak += 1;
    cursor = shiftCalendarDate(cursor, -1);
  }

  if (!habit) {
    await recalculateUserDayStreak(userId);
    return { currentStreak: streak, longestStreak: streak };
  }

  const longestStreak = Math.max(habit.longestStreak || 0, streak);
  habit.currentStreak = streak;
  habit.longestStreak = longestStreak;
  habit.totalCompletions = completions.length;
  await habit.save();

  await recalculateUserDayStreak(userId);

  return { currentStreak: streak, longestStreak };
};

/**
 * Recalculates and persists the user's true Daily Streak across ALL habits scheduled
 * on each local calendar day. Emits authentic Streak Activity & Notifications on
 * newly earned streak days, milestones, longest streak records, or broken streaks.
 * Strictly separate from Honor Score.
 */
export const recalculateUserDayStreak = async (
  userId: string | mongoose.Types.ObjectId,
  options?: { emitNotifications?: boolean; now?: Date }
): Promise<DailyStreakSummary> => {
  const uid = typeof userId === 'string' ? userId : userId.toString();
  const user = await User.findById(uid).select(
    'timezone currentDayStreak longestDayStreak lastCompletedStreakDate lastStreakBreakDate'
  );

  const timezone = user?.timezone || 'Asia/Kolkata';
  const now = options?.now || new Date();
  const todayStr = formatLocalDateStr(now, timezone);
  const lookbackStart = shiftCalendarDate(todayStr, -120);

  const [habits, completions] = await Promise.all([
    Habit.find({ user: uid, isArchived: false })
      .select('_id name isArchived createdAt schedule')
      .lean(),
    HabitCompletion.find({
      user: uid,
      date: { $gte: lookbackStart, $lte: todayStr },
    })
      .select('habit date completedAt')
      .lean(),
  ]);

  const summary = calculateDailyHabitStreak({
    habits: habits.map((h: any) => ({
      _id: h._id.toString(),
      name: h.name,
      isArchived: h.isArchived,
      createdAt: h.createdAt,
      schedule: h.schedule,
    })),
    completions: completions.map((c: any) => ({
      habit: c.habit.toString(),
      date: c.date,
      completedAt: c.completedAt,
    })),
    timezone,
    now,
    persistedLongestStreak: user?.longestDayStreak || 0,
  });

  if (user) {
    const prevCurrent = user.currentDayStreak || 0;
    const prevLongest = user.longestDayStreak || 0;
    const prevCompletedDate = user.lastCompletedStreakDate || '';
    const prevBreakDate = user.lastStreakBreakDate || '';

    const earnedTodayStreak =
      summary.isTodayComplete &&
      summary.currentStreak > 0 &&
      prevCompletedDate !== summary.todayDateStr;

    const brokeYesterday =
      summary.streakBrokenYesterday &&
      prevCurrent > 0 &&
      summary.currentStreak === 0 &&
      prevBreakDate !== summary.yesterdayDateStr;

    const updates: Record<string, any> = {
      currentDayStreak: summary.currentStreak,
      longestDayStreak: summary.longestStreak,
      lastCompletedStreakDate: summary.lastCompletedStreakDate,
    };
    if (brokeYesterday) {
      updates.lastStreakBreakDate = summary.yesterdayDateStr;
    }

    await User.findByIdAndUpdate(uid, { $set: updates });

    // Log genuine streak events safely (idempotent via dedupeKey)
    if (earnedTodayStreak) {
      await logUserActivity({
        userId: uid,
        category: 'streak',
        actionType: 'streak_continued',
        title: 'Streak continued',
        description: `All ${summary.todayScheduledCount} scheduled habit${
          summary.todayScheduledCount === 1 ? '' : 's'
        } completed for ${summary.todayDateStr}. Your streak is now ${summary.currentStreak} day${
          summary.currentStreak === 1 ? '' : 's'
        }.`,
        badgeText: `${summary.currentStreak} Day${summary.currentStreak === 1 ? '' : 's'}`,
        url: '/habits',
        dedupeKey: `streak-day-${summary.todayDateStr}`,
        occurredAt: now,
        timezone,
        metadata: { streak: summary.currentStreak, date: summary.todayDateStr },
      });

      if (summary.longestStreak > prevLongest && summary.longestStreak > 1) {
        await logUserActivity({
          userId: uid,
          category: 'streak',
          actionType: 'longest_streak',
          title: 'New Longest Streak Achieved!',
          description: `You reached a personal best streak of ${summary.longestStreak} consecutive days.`,
          badgeText: `${summary.longestStreak} Days Best`,
          url: '/profile',
          dedupeKey: `longest-streak-${summary.longestStreak}`,
          occurredAt: now,
          timezone,
          metadata: { longestStreak: summary.longestStreak },
        });
      }

      if (MILESTONE_VALUES.has(summary.currentStreak)) {
        await logUserActivity({
          userId: uid,
          category: 'streak',
          actionType: 'streak_milestone',
          title: `${summary.currentStreak}-Day Streak Milestone!`,
          description: `Consistency pays off — you hit a ${summary.currentStreak}-day habit streak.`,
          badgeText: `${summary.currentStreak} Days`,
          url: '/habits',
          dedupeKey: `streak-milestone-${summary.currentStreak}-${summary.todayDateStr}`,
          occurredAt: now,
          timezone,
          metadata: { milestone: summary.currentStreak },
        });

        if (options?.emitNotifications !== false) {
          await dispatchNotification({
            userId: uid,
            title: `${summary.currentStreak}-Day Streak Achieved!`,
            message: `Great work! You completed all scheduled habits today and reached a ${summary.currentStreak}-day streak.`,
            type: 'habit',
            url: '/habits',
            dedupeKey: `notif-streak-${summary.currentStreak}-${summary.todayDateStr}`,
            metadata: { streak: summary.currentStreak, date: summary.todayDateStr },
          });
        }
      }
    }

    if (brokeYesterday) {
      await logUserActivity({
        userId: uid,
        category: 'streak',
        actionType: 'streak_broken',
        title: 'Streak paused',
        description: `Not all scheduled tasks were completed on ${summary.yesterdayDateStr}. Start fresh today!`,
        url: '/habits',
        dedupeKey: `streak-broken-${summary.yesterdayDateStr}`,
        occurredAt: now,
        timezone,
        metadata: { brokenDate: summary.yesterdayDateStr, longestStreak: summary.longestStreak },
      });
    }
  }

  return summary;
};
