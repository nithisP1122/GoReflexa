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

export const createHabit = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const validated = createHabitSchema.parse(req.body);

    // Auto-assign current date in user timezone without requiring manual startDate/endDate
    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const timeInfo = getTimeInfo(userTimezone);
    const autoStartDate = validated.schedule.startDate ? new Date(validated.schedule.startDate) : new Date(timeInfo.dateStr);
    const autoEndDate = validated.schedule.endDate ? new Date(validated.schedule.endDate) : null;

    const habit = await Habit.create({
      user: req.user!._id,
      name: validated.name,
      description: validated.description,
      category: validated.category,
      schedule: {
        ...validated.schedule,
        startDate: autoStartDate,
        endDate: autoEndDate,
      },
      currentStreak: 0,
      longestStreak: 0,
      totalCompletions: 0,
    });

    // Schedule persistent push reminders: strictly 1 hour and 10 minutes before start time
    await syncHabitReminders(habit._id);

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
    const { category, search, status } = req.query;
    const query: any = { user: req.user!._id, isArchived: false };

    if (category && category !== 'All') {
      query.category = category;
    }

    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    // Time window evaluation
    const mockHourHeader = req.headers['x-mock-hour'] !== undefined ? Number(req.headers['x-mock-hour']) : undefined;
    const mockDateHeader = (req.headers['x-mock-date'] as string) || undefined;
    const mockMinuteHeader = req.headers['x-mock-minute'] !== undefined ? Number(req.headers['x-mock-minute']) : undefined;

    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const timeInfo = getTimeInfo(userTimezone, mockHourHeader, mockDateHeader, mockMinuteHeader);
    const todayStr = timeInfo.dateStr;

    // Fetch habits, today's completions, and today's proof submissions in parallel (lean for speed)
    const [habits, todayCompletions, todaySubmissions] = await Promise.all([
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

    sendSuccess(res, 'Habits fetched successfully', {
      habits: filtered,
      totalCount: habits.length,
      todayCompletedCount: enrichedHabits.filter((h) => h.isCompletedToday).length,
      todayPendingCount: enrichedHabits.filter((h) => !h.isCompletedToday && h.occurrenceStatus !== 'locked').length,
      monthlyFocusCount: enrichedHabits.filter((h) => h.isMonthly).length,
      weeklyFocusCount: enrichedHabits.filter((h) => h.isWeekly).length,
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

    sendSuccess(res, 'Habit deleted successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete habit', 500);
  }
};

export const getCalendarData = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { month, year } = req.query;
    const currentYear = year ? Number(year) : new Date().getFullYear();
    const currentMonth = month ? Number(month) : new Date().getMonth() + 1;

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
