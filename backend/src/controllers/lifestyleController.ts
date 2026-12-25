import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { LifestyleGoal } from '../models/LifestyleGoal';
import { MoodLog } from '../models/MoodLog';
import { JournalEntry } from '../models/JournalEntry';
import { CalendarEvent } from '../models/CalendarEvent';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { getTimeInfo } from '../utils/timeUtils';

/**
 * GET /api/lifestyle/overview
 * Comprehensive personal lifestyle dashboard snapshot.
 */
export const getLifestyleOverview = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const timeInfo = getTimeInfo('Asia/Kolkata');
    const todayStr = timeInfo.dateStr;

    // 1. Habits for today (exclude expired/archived habits)
    const habits = await Habit.find({
      user: userId,
      isArchived: false,
      $or: [{ lifecycleStatus: 'active' }, { lifecycleStatus: { $exists: false } }],
    }).lean();
    const completions = await HabitCompletion.find({ user: userId, date: todayStr }).lean();
    const completedHabitIds = new Set(completions.map((c) => c.habit.toString()));

    const totalHabits = habits.length;
    const completedToday = completions.length;

    // 2. Active Fitness & Daily Goals
    const goals = await LifestyleGoal.find({ user: userId, isArchived: false }).lean();

    // 3. Today's Mood Check-in
    const todayMood = await MoodLog.findOne({ user: userId, date: todayStr }).lean();

    // 4. Recent Private Journal Entries
    const recentJournals = await JournalEntry.find({ user: userId })
      .sort({ date: -1, createdAt: -1 })
      .limit(3)
      .lean();

    // 5. Calendar events for today and upcoming 7 days
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfWeek = new Date();
    endOfWeek.setDate(endOfWeek.getDate() + 7);

    const upcomingEvents = await CalendarEvent.find({
      user: userId,
      startDate: { $gte: startOfToday, $lte: endOfWeek },
    })
      .sort({ startDate: 1 })
      .lean();

    sendSuccess(res, 'Lifestyle overview retrieved', {
      todayDate: todayStr,
      habits: {
        total: totalHabits,
        completed: completedToday,
        pending: Math.max(0, totalHabits - completedToday),
        completionRate: totalHabits > 0 ? Math.round((completedToday / totalHabits) * 100) : 0,
      },
      goals,
      todayMood: todayMood || null,
      recentJournals,
      upcomingEvents,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve lifestyle overview', 500);
  }
};

/* =========================================================================
   FITNESS & LIFESTYLE GOALS
   ========================================================================= */

export const createGoal = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { title, category, targetValue, unit, frequency = 'daily' } = req.body;

    if (!title || !targetValue || !unit) {
      sendError(res, 'Title, target value, and unit are required', 400);
      return;
    }

    const goal = await LifestyleGoal.create({
      user: userId,
      title: title.trim(),
      category: category || 'fitness',
      targetValue: Number(targetValue),
      currentValue: 0,
      unit: unit.trim(),
      frequency,
    });

    sendSuccess(res, 'Goal created successfully', { goal }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create goal', 500);
  }
};

export const getGoals = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const goals = await LifestyleGoal.find({ user: userId, isArchived: false }).sort({ createdAt: -1 });
    sendSuccess(res, 'Goals retrieved', { goals });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve goals', 500);
  }
};

export const updateGoalProgress = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const goalId = req.params.id;
    const { increment, value } = req.body;

    const goal = await LifestyleGoal.findOne({ _id: goalId, user: userId });
    if (!goal) {
      sendError(res, 'Goal not found', 404);
      return;
    }

    if (typeof value === 'number') {
      goal.currentValue = Math.max(0, value);
    } else if (typeof increment === 'number') {
      goal.currentValue = Math.max(0, goal.currentValue + increment);
    }

    const timeInfo = getTimeInfo('Asia/Kolkata');
    const todayStr = timeInfo.dateStr;

    // Record in history
    const existingIndex = goal.history.findIndex((h) => h.date === todayStr);
    const completed = goal.currentValue >= goal.targetValue;

    if (existingIndex >= 0) {
      goal.history[existingIndex].value = goal.currentValue;
      goal.history[existingIndex].completed = completed;
    } else {
      goal.history.push({
        date: todayStr,
        value: goal.currentValue,
        completed,
      });
    }

    await goal.save();
    sendSuccess(res, 'Goal progress updated', { goal });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update goal progress', 500);
  }
};

export const deleteGoal = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const goalId = req.params.id;

    await LifestyleGoal.findOneAndUpdate({ _id: goalId, user: userId }, { $set: { isArchived: true } });
    sendSuccess(res, 'Goal deleted');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete goal', 500);
  }
};

/* =========================================================================
   MOOD & REFLECTION TRACKING
   ========================================================================= */

export const logMood = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { mood, energy, sleepHours, waterGlasses, tags, note, date } = req.body;

    const timeInfo = getTimeInfo('Asia/Kolkata');
    const targetDate = date || timeInfo.dateStr;

    if (!mood || typeof mood !== 'number') {
      sendError(res, 'Mood rating (1-5) is required', 400);
      return;
    }

    const moodLog = await MoodLog.findOneAndUpdate(
      { user: userId, date: targetDate },
      {
        $set: {
          mood,
          energy: energy || 3,
          sleepHours: sleepHours || 7,
          waterGlasses: waterGlasses || 8,
          tags: Array.isArray(tags) ? tags : [],
          note: note ? note.trim() : '',
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    sendSuccess(res, 'Daily mood recorded successfully', { moodLog }, 200);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to log mood', 500);
  }
};

export const getMoodHistory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const days = Math.min(60, parseInt(req.query.days as string) || 14);

    const history = await MoodLog.find({ user: userId })
      .sort({ date: -1 })
      .limit(days)
      .lean();

    sendSuccess(res, 'Mood history retrieved', { history: history.reverse() });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve mood history', 500);
  }
};

/* =========================================================================
   PRIVATE PERSONAL JOURNAL (STRICT PRIVACY - ONLY AUTHENTICATED USER)
   ========================================================================= */

export const createJournalEntry = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { title, content, date, mood, tags } = req.body;

    if (!title || !content) {
      sendError(res, 'Title and journal content are required', 400);
      return;
    }

    const timeInfo = getTimeInfo('Asia/Kolkata');
    const targetDate = date || timeInfo.dateStr;

    const entry = await JournalEntry.create({
      user: userId,
      title: title.trim(),
      content: content.trim(),
      date: targetDate,
      mood: mood || '',
      tags: Array.isArray(tags) ? tags : [],
    });

    sendSuccess(res, 'Private journal entry saved', { entry }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to save journal entry', 500);
  }
};

export const getJournalEntries = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(30, parseInt(req.query.limit as string) || 15);

    const entries = await JournalEntry.find({ user: userId })
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const total = await JournalEntry.countDocuments({ user: userId });

    sendSuccess(res, 'Journal entries retrieved', {
      entries,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve journal entries', 500);
  }
};

export const getJournalEntryById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const entryId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!entryId || !mongoose.Types.ObjectId.isValid(entryId)) {
      sendError(res, 'Invalid journal entry ID', 400);
      return;
    }

    const entry = await JournalEntry.findOne({ _id: entryId, user: userId });
    if (!entry) {
      sendError(res, 'Journal entry not found', 404);
      return;
    }

    sendSuccess(res, 'Journal entry retrieved', { entry });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve journal entry', 500);
  }
};

export const updateJournalEntry = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const entryId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!entryId || !mongoose.Types.ObjectId.isValid(entryId)) {
      sendError(res, 'Invalid journal entry ID', 400);
      return;
    }
    const { title, content, mood, tags } = req.body;

    const entry = await JournalEntry.findOne({ _id: entryId, user: userId });
    if (!entry) {
      sendError(res, 'Journal entry not found', 404);
      return;
    }

    if (title) entry.title = title.trim();
    if (content) entry.content = content.trim();
    if (mood !== undefined) entry.mood = mood;
    if (Array.isArray(tags)) entry.tags = tags;

    await entry.save();
    sendSuccess(res, 'Journal entry updated', { entry });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update journal entry', 500);
  }
};

export const deleteJournalEntry = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const entryId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!entryId || !mongoose.Types.ObjectId.isValid(entryId)) {
      sendError(res, 'Invalid journal entry ID', 400);
      return;
    }

    const entry = await JournalEntry.findOneAndDelete({ _id: entryId, user: userId });
    if (!entry) {
      sendError(res, 'Journal entry not found', 404);
      return;
    }

    sendSuccess(res, 'Journal entry deleted');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete journal entry', 500);
  }
};

/* =========================================================================
   CALENDAR & EVENTS
   ========================================================================= */

export const createCalendarEvent = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { title, description, category = 'event', startDate, endDate, isAllDay = false, color = '#203D30' } = req.body;

    if (!title || !startDate) {
      sendError(res, 'Title and start date are required', 400);
      return;
    }

    const event = await CalendarEvent.create({
      user: userId,
      title: title.trim(),
      description: description ? description.trim() : '',
      category,
      startDate: new Date(startDate),
      endDate: endDate ? new Date(endDate) : new Date(startDate),
      isAllDay: Boolean(isAllDay),
      color,
    });

    sendSuccess(res, 'Calendar event created', { event }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create calendar event', 500);
  }
};

export const getCalendarEvents = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { start, end } = req.query;

    const query: any = { user: userId };
    if (start && end) {
      query.startDate = {
        $gte: new Date(start as string),
        $lte: new Date(end as string),
      };
    }

    const events = await CalendarEvent.find(query).sort({ startDate: 1 }).lean();
    sendSuccess(res, 'Calendar events retrieved', { events });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve calendar events', 500);
  }
};

export const deleteCalendarEvent = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const eventId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!eventId || !mongoose.Types.ObjectId.isValid(eventId)) {
      sendError(res, 'Invalid calendar event ID', 400);
      return;
    }

    await CalendarEvent.findOneAndDelete({ _id: eventId, user: userId });
    sendSuccess(res, 'Calendar event deleted');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete event', 500);
  }
};
