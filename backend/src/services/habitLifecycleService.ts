import mongoose from 'mongoose';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { ProofSubmission } from '../models/ProofSubmission';
import { User } from '../models/User';
import { cancelHabitReminders } from '../utils/habitReminderService';
import { getTimeInfo, TimeInfo } from '../utils/timeUtils';
import { formatLocalDateStr } from '../utils/streakCalculator';
import { logUserActivity } from './activityService';

const DEFAULT_TIMEZONE = 'Asia/Kolkata';

/**
 * Resolves the YYYY-MM-DD calendar date bounds for a habit in the user's IANA timezone (default Asia/Kolkata).
 * Preserves explicit YYYY-MM-DD strings without UTC day-shift.
 */
export function resolveDateOnlyStr(input: unknown, timezone: string = DEFAULT_TIMEZONE): string | null {
  if (!input) return null;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return formatLocalDateStr(parsed, timezone) || null;
    }
    return null;
  }
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return formatLocalDateStr(input, timezone) || null;
  }
  const parsed = new Date(input as any);
  if (!Number.isNaN(parsed.getTime())) {
    return formatLocalDateStr(parsed, timezone) || null;
  }
  return null;
}

/**
 * Returns the canonical target YYYY-MM-DD date for one-day or finite endDate habits.
 * Recurring habits (`daily`, `weekly`, `monthly` with no `endDate`) return `null` so they never auto-expire.
 */
export function resolveFiniteHabitEndDateStr(
  habit: any,
  timezone: string = DEFAULT_TIMEZONE
): string | null {
  if (!habit?.schedule) return null;
  const freq = habit.schedule.frequency;

  if (freq === 'one_day') {
    return (
      resolveDateOnlyStr(habit.schedule.scheduledDate, timezone) ||
      resolveDateOnlyStr(habit.schedule.endDate, timezone) ||
      resolveDateOnlyStr(habit.schedule.startDate, timezone) ||
      resolveDateOnlyStr(habit.createdAt, timezone)
    );
  }

  // Only finite custom-bounded recurring habits with explicit endDate expire
  if (habit.schedule.endDate) {
    return resolveDateOnlyStr(habit.schedule.endDate, timezone);
  }

  return null;
}

/**
 * Idempotently transitions overdue one-day (and explicitly finite endDate) habits past their selected
 * calendar day in the user's timezone (default Asia/Kolkata):
 * - Same calendar day (`todayStr <= targetDateStr`): stays `active` for the whole day.
 * - Next day or later (`todayStr > targetDateStr`):
 *   - If completed/approved on `targetDateStr` -> `lifecycleStatus: 'completed'`
 *   - Otherwise -> `lifecycleStatus: 'expired'`
 * - Never deletes any habit, completion, proof, or Honor Score history.
 * - Never expires normal recurring (`daily`, `weekly`, `monthly`) habits without an explicit `endDate`.
 */
export async function reconcileExpiredHabitsForUser(
  userId: string | mongoose.Types.ObjectId,
  timezone: string = DEFAULT_TIMEZONE,
  timeInfoOverride?: Pick<TimeInfo, 'dateStr' | 'timezone'>
): Promise<{ checkedCount: number; completedCount: number; expiredCount: number }> {
  const tz = timezone || DEFAULT_TIMEZONE;
  const todayStr = timeInfoOverride?.dateStr || getTimeInfo(tz).dateStr;

  const candidates = await Habit.find({
    user: userId,
    isArchived: false,
    $and: [
      { $or: [{ lifecycleStatus: 'active' }, { lifecycleStatus: { $exists: false } }] },
      {
        $or: [
          { 'schedule.frequency': 'one_day' },
          { 'schedule.endDate': { $ne: null } },
        ],
      },
    ],
  })
    .select('_id user name schedule lifecycleStatus createdAt')
    .lean();

  if (candidates.length === 0) {
    return { checkedCount: 0, completedCount: 0, expiredCount: 0 };
  }

  const now = new Date();
  let completedCount = 0;
  let expiredCount = 0;

  for (const habit of candidates) {
    const endDateStr = resolveFiniteHabitEndDateStr(habit, tz);
    if (!endDateStr || todayStr <= endDateStr) {
      continue;
    }

    const [completion, approvedProof] = await Promise.all([
      HabitCompletion.findOne({ habit: habit._id, date: endDateStr })
        .select('completedAt')
        .lean(),
      ProofSubmission.findOne({
        habit: habit._id,
        occurrenceDate: endDateStr,
        status: 'approved',
      })
        .select('reviewedAt')
        .lean(),
    ]);

    const isCompleted = Boolean(completion || approvedProof);
    const nextStatus = isCompleted ? 'completed' : 'expired';
    const updateSet: Record<string, any> = isCompleted
      ? {
          lifecycleStatus: 'completed',
          completedAt: completion?.completedAt || approvedProof?.reviewedAt || now,
          expiredAt: null,
        }
      : {
          lifecycleStatus: 'expired',
          expiredAt: now,
        };

    const res = await Habit.updateOne(
      {
        _id: habit._id,
        $or: [{ lifecycleStatus: 'active' }, { lifecycleStatus: { $exists: false } }],
      },
      { $set: updateSet }
    );

    if (res.modifiedCount > 0) {
      if (isCompleted) {
        completedCount++;
      } else {
        expiredCount++;
      }

      await cancelHabitReminders(habit._id);

      logUserActivity({
        userId: habit.user,
        category: 'habit',
        actionType: isCompleted ? 'one_day_habit_archived_completed' : 'one_day_habit_expired',
        title: isCompleted ? 'One-day habit completed' : 'One-day habit expired',
        description: isCompleted
          ? `"${habit.name}" for ${endDateStr} was completed and archived to history.`
          : `"${habit.name}" scheduled for ${endDateStr} expired at midnight (${tz}).`,
        badgeText: endDateStr,
        url: '/habits',
        dedupeKey: `habit-lifecycle-${habit._id}-${endDateStr}`,
        occurredAt: now,
        timezone: tz,
        metadata: { habitId: habit._id, scheduledDate: endDateStr, lifecycleStatus: nextStatus },
      }).catch(() => {});
    }
  }

  return {
    checkedCount: candidates.length,
    completedCount,
    expiredCount,
  };
}

/**
 * Reconciles overdue one-day / finite habits across all users having active finite habits.
 * Safe and idempotent to invoke at server startup, hourly, at midnight IST, and via Vercel Cron.
 */
export async function reconcileAllExpiredHabits(forcedTimezone?: string): Promise<{
  usersProcessed: number;
  completedCount: number;
  expiredCount: number;
}> {
  const distinctUserIds = await Habit.distinct('user', {
    isArchived: false,
    $and: [
      { $or: [{ lifecycleStatus: 'active' }, { lifecycleStatus: { $exists: false } }] },
      {
        $or: [
          { 'schedule.frequency': 'one_day' },
          { 'schedule.endDate': { $ne: null } },
        ],
      },
    ],
  });

  if (!distinctUserIds || distinctUserIds.length === 0) {
    return { usersProcessed: 0, completedCount: 0, expiredCount: 0 };
  }

  const users = await User.find({ _id: { $in: distinctUserIds } })
    .select('_id timezone')
    .lean();
  const tzMap = new Map<string, string>();
  for (const u of users) {
    tzMap.set(u._id.toString(), u.timezone || DEFAULT_TIMEZONE);
  }

  let completedCount = 0;
  let expiredCount = 0;

  for (const uid of distinctUserIds) {
    const tz = forcedTimezone || tzMap.get(uid.toString()) || DEFAULT_TIMEZONE;
    const result = await reconcileExpiredHabitsForUser(uid, tz);
    completedCount += result.completedCount;
    expiredCount += result.expiredCount;
  }

  return {
    usersProcessed: distinctUserIds.length,
    completedCount,
    expiredCount,
  };
}
