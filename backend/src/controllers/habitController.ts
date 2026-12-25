import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { ProofSubmission } from '../models/ProofSubmission';
import { createHabitSchema, updateHabitSchema } from '../validators/habitValidator';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { UserAchievement } from '../models/UserAchievement';
import { Achievement } from '../models/Achievement';
import { Notification } from '../models/Notification';
import { User } from '../models/User';
import { getTimeInfo, evaluateHabitStatus } from '../utils/timeUtils';
import { syncHabitReminders, cancelHabitReminders } from '../utils/habitReminderService';
import { recalculateUserDayStreak } from '../services/streakService';
import { logUserActivity } from '../services/activityService';
import {
  reconcileExpiredHabitsForUser,
  resolveDateOnlyStr,
} from '../services/habitLifecycleService';

export const createHabit = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const validated = createHabitSchema.parse(req.body);

    // Auto-assign current date in user timezone (Asia/Kolkata default) without UTC date shift
    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const timeInfo = getTimeInfo(userTimezone);
    const isOneDay = validated.schedule.frequency === 'one_day';

    const scheduledDateStr = isOneDay
      ? resolveDateOnlyStr(
          validated.schedule.scheduledDate || validated.schedule.startDate || validated.schedule.endDate,
          userTimezone
        ) || timeInfo.dateStr
      : null;

    const startDateStr =
      scheduledDateStr ||
      resolveDateOnlyStr(validated.schedule.startDate, userTimezone) ||
      timeInfo.dateStr;
    const endDateStr = scheduledDateStr || resolveDateOnlyStr(validated.schedule.endDate, userTimezone);

    // Store at 12:00 UTC on the calendar date so formatting in Asia/Kolkata or UTC never shifts +-1 day
    const autoStartDate = new Date(`${startDateStr}T12:00:00.000Z`);
    const autoEndDate = endDateStr ? new Date(`${endDateStr}T12:00:00.000Z`) : null;

    const habit = await Habit.create({
      user: req.user!._id,
      name: validated.name,
      description: validated.description,
      category: validated.category,
      schedule: {
        ...validated.schedule,
        startDate: autoStartDate,
        endDate: autoEndDate,
        scheduledDate: scheduledDateStr,
      },
      lifecycleStatus: 'active',
      currentStreak: 0,
      longestStreak: 0,
      totalCompletions: 0,
    });

    // Schedule persistent push reminders: strictly 1 hour and 10 minutes before start time
    await syncHabitReminders(habit._id);
    await recalculateUserDayStreak(req.user!._id, { emitNotifications: false });
    logUserActivity({
      userId: req.user!._id,
      category: 'habit',
      actionType: 'habit_created',
      title: 'Habit schedule created',
      description: `Added "${habit.name}" (${habit.schedule.frequency}) to your routine.`,
      url: '/habits',
      timezone: userTimezone,
      metadata: { habitId: habit._id },
    }).catch(() => {});

    // Check "first_habit" achievement (non-blocking)
    try {
      const totalHabits = await Habit.countDocuments({ user: req.user!._id });
      if (totalHabits === 1) {
        const firstHabitAch = await Achievement.findOne({ criteriaType: 'total_habits', targetValue: 1 });
        if (firstHabitAch) {
          const earned = await UserAchievement.findOne({ user: req.user!._id, achievement: firstHabitAch._id });
          if (!earned) {
            await UserAchievement.create({
              user: req.user!._id,
              achievement: firstHabitAch._id,
              unlockedAt: new Date(),
            });

            await User.findByIdAndUpdate(req.user!._id, {
              $inc: { xp: firstHabitAch.xpReward, honorPoints: firstHabitAch.xpReward },
            });

            await Notification.create({
              user: req.user!._id,
              title: `🏆 Achievement Unlocked: ${firstHabitAch.title}`,
              message: `${firstHabitAch.description} (+${firstHabitAch.xpReward} XP)`,
              type: 'achievement',
            });
          }
        }
      }
    } catch (achErr) {
      console.warn('Achievement grant non-fatal error:', achErr);
    }

    sendSuccess(res, 'Habit created successfully', habit, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create habit', 400);
  }
};

export const getMyHabits = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { category, search, status, includeHistory } = req.query;

    // Time window evaluation in Asia/Kolkata (or user timezone)
    const mockHourHeader = req.headers['x-mock-hour'] !== undefined ? Number(req.headers['x-mock-hour']) : undefined;
    const mockDateHeader = (req.headers['x-mock-date'] as string) || undefined;
    const mockMinuteHeader = req.headers['x-mock-minute'] !== undefined ? Number(req.headers['x-mock-minute']) : undefined;

    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const timeInfo = getTimeInfo(userTimezone, mockHourHeader, mockDateHeader, mockMinuteHeader);
    const todayStr = timeInfo.dateStr;

    // Lazily catch up and transition overdue one-day / finite habits past their selected day
    await reconcileExpiredHabitsForUser(req.user!._id, userTimezone, timeInfo);

    const wantsHistory =
      status === 'history' ||
      status === 'expired' ||
      includeHistory === 'true' ||
      includeHistory === '1';

    const query: any = { user: req.user!._id, isArchived: false };
    if (status === 'expired') {
      query.lifecycleStatus = 'expired';
    } else if (status === 'history') {
      query.lifecycleStatus = { $in: ['completed', 'expired'] };
    } else if (!wantsHistory) {
      query.$or = [{ lifecycleStatus: 'active' }, { lifecycleStatus: { $exists: false } }];
    }

    if (category && category !== 'All') {
      query.category = category;
    }

    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    // Fetch habits, today's completions, and today's proof submissions in parallel (lean for speed)
    const [rawHabits, todayCompletions, todaySubmissions] = await Promise.all([
      Habit.find(query).sort({ createdAt: -1 }).lean(),
      HabitCompletion.find({
        user: req.user!._id,
        date: todayStr,
      })
        .populate('proof')
        .lean(),
      ProofSubmission.find({
        user: req.user!._id,
        occurrenceDate: todayStr,
      })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    // Defensive filter: never allow expired/past one-day habits into active lists
    const habits = wantsHistory
      ? rawHabits
      : rawHabits.filter((h: any) => {
          if (h.lifecycleStatus === 'expired' || h.lifecycleStatus === 'completed') return false;
          if (h.schedule?.frequency === 'one_day') {
            const targetDate = resolveDateOnlyStr(
              h.schedule?.scheduledDate || h.schedule?.endDate || h.schedule?.startDate || h.createdAt,
              userTimezone
            );
            if (targetDate && todayStr > targetDate) return false;
          }
          return true;
        });

    const completionMap = new Map();
    todayCompletions.forEach((c: any) => {
      completionMap.set(c.habit.toString(), c);
    });

    const submissionMap = new Map();
    todaySubmissions.forEach((s: any) => {
      if (!submissionMap.has(s.habit.toString())) {
        submissionMap.set(s.habit.toString(), s);
      }
    });

    const enrichedHabits = habits.map((h: any) => {
      const completion = completionMap.get(h._id.toString());
      const submission = submissionMap.get(h._id.toString());
      const evaluation = evaluateHabitStatus(timeInfo, submission, completion, h);

      return {
        ...h,
        isCompletedToday: evaluation.status === 'approved',
        occurrenceStatus: evaluation.status,
        canSubmitProof: evaluation.canSubmitProof,
        proofWindowMessage: evaluation.message,
        badgeText: evaluation.badgeText,
        badgeVariant: evaluation.badgeVariant,
        windowHours: evaluation.windowHours,
        isMonthly: evaluation.isMonthly || false,
        isWeekly: evaluation.isWeekly || false,
        isFocusDay: evaluation.isFocusDay || false,
        focusDateLabel: evaluation.focusDateLabel || null,
        nextFocusDate: evaluation.nextFocusDate || null,
        nextFocusDayNum: evaluation.nextFocusDayNum || null,
        nextFocusMonth: evaluation.nextFocusMonth || null,
        nextFocusDayName: evaluation.nextFocusDayName || null,
        weeklyDays: evaluation.weeklyDays || h.schedule?.daysOfWeek || [],
        todaySubmission: submission || null,
        todayCompletion: completion || null,
      };
    });

    let filtered = enrichedHabits;
    if (status === 'completed') {
      filtered = enrichedHabits.filter((h) => h.isCompletedToday);
    } else if (status === 'pending') {
      filtered = enrichedHabits.filter((h) => !h.isCompletedToday && h.occurrenceStatus !== 'locked');
    }

    const streakSummary = await recalculateUserDayStreak(req.user!._id, { emitNotifications: false });

    sendSuccess(res, 'Habits fetched successfully', {
      habits: filtered,
      totalCount: habits.length,
      todayCompletedCount: enrichedHabits.filter((h) => h.isCompletedToday).length,
      todayPendingCount: enrichedHabits.filter((h) => !h.isCompletedToday && h.occurrenceStatus !== 'locked').length,
      monthlyFocusCount: enrichedHabits.filter((h) => h.isMonthly).length,
      weeklyFocusCount: enrichedHabits.filter((h) => h.isWeekly).length,
      streakSummary,
      timeInfo: {
        currentDate: timeInfo.dateStr,
        currentHour: timeInfo.hour,
        isProofWindowOpen: timeInfo.isProofWindowOpen,
        isUpcoming: timeInfo.isUpcoming,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch habits', 500);
  }
};

export const getHabitById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const habit = await Habit.findOne({ _id: req.params.id, user: req.user!._id });
    if (!habit) {
      sendError(res, 'Habit not found', 404);
      return;
    }

    const completions = await HabitCompletion.find({ habit: habit._id })
      .populate('proof')
      .sort({ date: -1 })
      .limit(30);

    sendSuccess(res, 'Habit details retrieved', { habit, completions });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch habit details', 500);
  }
};

export const updateHabit = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const validated = updateHabitSchema.parse(req.body);

    const habit = await Habit.findOneAndUpdate(
      { _id: req.params.id, user: req.user!._id },
      { $set: validated },
      { new: true, runValidators: true }
    );

    if (!habit) {
      sendError(res, 'Habit not found', 404);
      return;
    }

    // Reschedule push reminders with updated start time / frequency
    await syncHabitReminders(habit._id);
    await recalculateUserDayStreak(req.user!._id, { emitNotifications: false });
    logUserActivity({
      userId: req.user!._id,
      category: 'habit',
      actionType: 'habit_schedule_updated',
      title: 'Habit schedule updated',
      description: `You updated your routine for "${habit.name}".`,
      url: '/habits',
      timezone: req.user?.timezone || 'Asia/Kolkata',
      metadata: { habitId: habit._id },
    }).catch(() => {});

    sendSuccess(res, 'Habit updated successfully', habit);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update habit', 400);
  }
};

export const deleteHabit = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const habit = await Habit.findOneAndUpdate(
      { _id: req.params.id, user: req.user!._id },
      { $set: { isArchived: true } },
      { new: true }
    );

    if (!habit) {
      sendError(res, 'Habit not found', 404);
      return;
    }

    // Cancel pending push reminders for archived habit
    await cancelHabitReminders(habit._id);
    await recalculateUserDayStreak(req.user!._id, { emitNotifications: false });
    logUserActivity({
      userId: req.user!._id,
      category: 'habit',
      actionType: 'habit_deleted',
      title: 'Habit removed from schedule',
      description: `Archived "${habit.name}" from active daily routines.`,
      url: '/habits',
      timezone: req.user?.timezone || 'Asia/Kolkata',
      metadata: { habitId: habit._id },
    }).catch(() => {});

    sendSuccess(res, 'Habit deleted successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete habit', 500);
  }
};

export const getCalendarData = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { month, year } = req.query;
    const tz = req.user?.timezone || 'Asia/Kolkata';
    const timeInfo = getTimeInfo(tz);
    const [tzYearStr, tzMonthStr] = timeInfo.dateStr.split('-');
    const currentYear = year ? Number(year) : parseInt(tzYearStr, 10);
    const currentMonth = month ? Number(month) : parseInt(tzMonthStr, 10);

    const monthStr = currentMonth < 10 ? `0${currentMonth}` : `${currentMonth}`;
    const prefix = `${currentYear}-${monthStr}`;

    const completions = await HabitCompletion.find({
      user: req.user!._id,
      date: { $gte: `${prefix}-01`, $lte: `${prefix}-31` },
    })
      .populate('habit', 'name category')
      .lean();

    sendSuccess(res, 'Calendar completions retrieved', {
      year: currentYear,
      month: currentMonth,
      completions,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve calendar data', 500);
  }
};
