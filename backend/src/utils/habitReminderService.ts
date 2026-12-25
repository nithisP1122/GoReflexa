import mongoose from 'mongoose';
import { Habit, IHabit } from '../models/Habit';
import { HabitReminder, ActiveReminderType } from '../models/HabitReminder';
import { HabitCompletion } from '../models/HabitCompletion';
import { ProofSubmission } from '../models/ProofSubmission';
import { Notification } from '../models/Notification';
import { User } from '../models/User';
import { sendPushToUser } from './pushService';
import { realtimeEngine } from './realtimeEngine';
import { getTimeInfo } from './timeUtils';
import { formatLocalDateStr } from './streakCalculator';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Strictly TWO smart reminders per scheduled habit occurrence:
 * 1) 1 hour (60 minutes) before the habit start time
 * 2) 10 minutes before the habit start time
 * No every-10-minute spam or extra reminders.
 */
export const SMART_HABIT_REMINDER_OFFSETS: ReadonlyArray<{
  type: ActiveReminderType;
  offsetMinutes: number;
}> = [
  { type: '1_hour', offsetMinutes: -60 },
  { type: '10_mins', offsetMinutes: -10 },
];

/**
 * Adds `days` calendar days to a YYYY-MM-DD date string without local-timezone drift.
 */
export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Pure deterministic helper: given a habit date (YYYY-MM-DD), start time (HH:mm), and IANA timezone,
 * returns strictly the TWO reminder UTC timestamps: 60 minutes before and 10 minutes before.
 */
export function computeSmartReminderSchedule(
  dateStr: string,
  startTime: string,
  timezone: string = 'Asia/Kolkata'
): Array<{ type: ActiveReminderType; offsetMinutes: number; scheduledTime: Date }> {
  return SMART_HABIT_REMINDER_OFFSETS.map(({ type, offsetMinutes }) => ({
    type,
    offsetMinutes,
    scheduledTime: calculateReminderUtcDate(dateStr, startTime, offsetMinutes, timezone),
  }));
}

/**
 * Given a local date (YYYY-MM-DD), a local time (HH:mm), an offset in minutes (e.g. -60 or -30),
 * and an IANA timezone (e.g. 'Asia/Kolkata'), calculates the exact UTC Date.
 */
export function calculateReminderUtcDate(
  dateStr: string,
  timeStr: string,
  offsetMinutes: number,
  timezone: string = 'Asia/Kolkata'
): Date {
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const [hourStr, minStr] = (timeStr || '08:00').split(':');

  let year = parseInt(yearStr, 10);
  let month = parseInt(monthStr, 10);
  let day = parseInt(dayStr, 10);
  let hour = parseInt(hourStr, 10);
  let minute = parseInt(minStr, 10);

  minute += offsetMinutes;
  while (minute < 0) {
    minute += 60;
    hour -= 1;
  }
  while (minute >= 60) {
    minute -= 60;
    hour += 1;
  }

  if (hour < 0) {
    hour += 24;
    const prevDate = new Date(Date.UTC(year, month - 1, day - 1));
    year = prevDate.getUTCFullYear();
    month = prevDate.getUTCMonth() + 1;
    day = prevDate.getUTCDate();
  } else if (hour >= 24) {
    hour -= 24;
    const nextDate = new Date(Date.UTC(year, month - 1, day + 1));
    year = nextDate.getUTCFullYear();
    month = nextDate.getUTCMonth() + 1;
    day = nextDate.getUTCDate();
  }

  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));

  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const parts = formatter.formatToParts(utcGuess);
    const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '00';

    const tzYear = parseInt(getPart('year'), 10);
    const tzMonth = parseInt(getPart('month'), 10);
    const tzDay = parseInt(getPart('day'), 10);
    const tzHour = parseInt(getPart('hour'), 10) % 24;
    const tzMinute = parseInt(getPart('minute'), 10);

    const asLocalFromTz = new Date(Date.UTC(tzYear, tzMonth - 1, tzDay, tzHour, tzMinute, 0));
    const offsetMs = asLocalFromTz.getTime() - utcGuess.getTime();

    return new Date(utcGuess.getTime() - offsetMs);
  } catch (e) {
    return utcGuess;
  }
}

/**
 * Checks if a habit is scheduled for a specific date in the user's timezone (without UTC date drift).
 */
function isHabitScheduledForDate(habit: IHabit, dateStr: string, timezone: string = 'Asia/Kolkata'): boolean {
  const dObj = new Date(`${dateStr}T12:00:00Z`);
  const dayOfMonth = parseInt(dateStr.split('-')[2], 10);
  const weekday = WEEKDAYS[dObj.getUTCDay()];

  if (habit.lifecycleStatus === 'expired' || habit.lifecycleStatus === 'completed') {
    return false;
  }

  if (habit.schedule.frequency === 'one_day') {
    const schedStr =
      (habit.schedule.scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(habit.schedule.scheduledDate)
        ? habit.schedule.scheduledDate
        : '') ||
      (habit.schedule.endDate ? formatLocalDateStr(habit.schedule.endDate, timezone) : '') ||
      (habit.schedule.startDate ? formatLocalDateStr(habit.schedule.startDate, timezone) : '');
    return Boolean(schedStr && dateStr === schedStr);
  }

  // Check habit start & end date bounds in user timezone
  if (habit.schedule.startDate) {
    const startStr = formatLocalDateStr(habit.schedule.startDate, timezone);
    if (startStr && dateStr < startStr) return false;
  }
  if (habit.schedule.endDate) {
    const endStr = formatLocalDateStr(habit.schedule.endDate, timezone);
    if (endStr && dateStr > endStr) return false;
  }

  if (habit.schedule.frequency === 'daily') {
    return true;
  }

  if (habit.schedule.frequency === 'weekly') {
    const days = (habit.schedule.daysOfWeek || []).map((d) => d.toLowerCase());
    return days.some((d) => weekday.toLowerCase().startsWith(d.slice(0, 3)));
  }

  if (habit.schedule.frequency === 'monthly') {
    const dates = habit.schedule.monthlyDates && habit.schedule.monthlyDates.length > 0
      ? habit.schedule.monthlyDates
      : [1];
    return dates.includes(dayOfMonth);
  }

  return true;
}

/**
 * Synchronizes and updates scheduled HabitReminder documents for a habit.
 * Schedules reminders for today and tomorrow.
 * If habit is archived, cancels pending reminders.
 */
export async function syncHabitReminders(habitId: string | mongoose.Types.ObjectId): Promise<void> {
  try {
    const habit = await Habit.findById(habitId);
    if (!habit) return;

    if (habit.isArchived) {
      await cancelHabitReminders(habit._id);
      return;
    }

    const user = await User.findById(habit.user).select('timezone').lean();
    const timezone = user?.timezone || 'Asia/Kolkata';

    // Cancel existing pending reminders for this habit so updated schedule/time replaces them
    await HabitReminder.updateMany(
      { habit: habit._id, status: 'pending' },
      { $set: { status: 'cancelled' } }
    );

    // Generate upcoming dates in the user's IANA timezone (today, tomorrow, and day after tomorrow)
    const timeInfo = getTimeInfo(timezone);
    const todayStr = timeInfo.dateStr;

    const datesToEvaluate: string[] = [
      todayStr,
      addDaysToDateStr(todayStr, 1),
      addDaysToDateStr(todayStr, 2),
    ];

    const now = new Date();
    const startTime = habit.schedule.startTime || '08:00';

    for (const dateStr of datesToEvaluate) {
      if (!isHabitScheduledForDate(habit, dateStr, timezone)) {
        continue;
      }

      // Check if habit is already completed or proof already submitted for dateStr
      const [isCompleted, hasProof] = await Promise.all([
        HabitCompletion.exists({ habit: habit._id, date: dateStr }),
        ProofSubmission.exists({
          habit: habit._id,
          occurrenceDate: dateStr,
          status: { $in: ['pending', 'approved'] },
        }),
      ]);
      if (isCompleted || hasProof) {
        continue;
      }

      const remindersToSchedule = computeSmartReminderSchedule(dateStr, startTime, timezone);

      for (const { type, scheduledTime } of remindersToSchedule) {
        // Only schedule if the reminder time is in the future
        if (scheduledTime.getTime() > now.getTime()) {
          const dedupKey = `${habit._id}_${dateStr}_${type}`;

          await HabitReminder.findOneAndUpdate(
            { dedupKey },
            {
              $set: {
                habit: habit._id,
                user: habit.user,
                occurrenceDate: dateStr,
                reminderType: type,
                scheduledTime,
                habitStartTime: startTime,
                status: 'pending',
              },
            },
            { upsert: true, new: true }
          );
        }
      }
    }
  } catch (err: any) {
    console.error('[HabitReminderService] Error syncing reminders:', err.message);
  }
}

/**
 * Cancels all pending reminders for a given habit (e.g. upon habit deletion or archive).
 */
export async function cancelHabitReminders(habitId: string | mongoose.Types.ObjectId): Promise<void> {
  try {
    await HabitReminder.updateMany(
      { habit: habitId, status: 'pending' },
      { $set: { status: 'cancelled' } }
    );
  } catch (err: any) {
    console.error('[HabitReminderService] Error cancelling reminders:', err.message);
  }
}

/**
 * Marks pending reminders for a specific date as skipped (e.g. upon habit completion).
 */
export async function markHabitRemindersSkipped(
  habitId: string | mongoose.Types.ObjectId,
  dateStr: string
): Promise<void> {
  try {
    await HabitReminder.updateMany(
      { habit: habitId, occurrenceDate: dateStr, status: 'pending' },
      { $set: { status: 'skipped' } }
    );
  } catch (err: any) {
    console.error('[HabitReminderService] Error skipping reminders:', err.message);
  }
}

/**
 * Formats 24h time "HH:mm" into user-friendly "h:mm A" (e.g. "08:00" -> "8:00 AM", "19:30" -> "7:30 PM")
 */
function formatTime12h(timeStr: string): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  let h = parseInt(hStr, 10);
  const m = mStr || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

/**
 * Process all due habit reminders:
 * Finds pending reminders where scheduledTime <= now,
 * validates habit active state and completion status,
 * dispatches phone push notification, creates in-app notification,
 * and marks reminder as sent.
 */
export async function processDueHabitReminders(): Promise<number> {
  let count = 0;
  try {
    const now = new Date();
    const dueReminders = await HabitReminder.find({
      status: 'pending',
      scheduledTime: { $lte: now },
    })
      .populate('habit')
      .populate('user', 'name username timezone')
      .limit(50);

    for (const reminder of dueReminders) {
      const habit = reminder.habit as any;
      const user = reminder.user as any;

      // 0. Cancel any legacy non-standard reminder types (e.g., old '30_mins' rows)
      if (reminder.reminderType !== '1_hour' && reminder.reminderType !== '10_mins') {
        await HabitReminder.updateOne({ _id: reminder._id, status: 'pending' }, { $set: { status: 'cancelled' } });
        continue;
      }

      // 1. If habit deleted, not found, archived, or expired/completed: cancel
      if (!habit || habit.isArchived || habit.lifecycleStatus === 'expired' || habit.lifecycleStatus === 'completed') {
        await HabitReminder.updateOne({ _id: reminder._id, status: 'pending' }, { $set: { status: 'cancelled' } });
        continue;
      }

      // 1b. Skip stale reminders whose habit start time has already passed (e.g. after extended offline downtime)
      const userTz = user?.timezone || 'Asia/Kolkata';
      const habitStartUtc = calculateReminderUtcDate(
        reminder.occurrenceDate,
        reminder.habitStartTime,
        0,
        userTz
      );
      if (now.getTime() > habitStartUtc.getTime() + 10 * 60 * 1000) {
        await HabitReminder.updateOne({ _id: reminder._id, status: 'pending' }, { $set: { status: 'skipped' } });
        continue;
      }

      // 2. If habit already completed or proof already submitted for occurrence date: skip
      const [isCompleted, hasProof] = await Promise.all([
        HabitCompletion.exists({ habit: habit._id, date: reminder.occurrenceDate }),
        ProofSubmission.exists({
          habit: habit._id,
          occurrenceDate: reminder.occurrenceDate,
          status: { $in: ['pending', 'approved'] },
        }),
      ]);
      if (isCompleted || hasProof) {
        await HabitReminder.updateOne({ _id: reminder._id, status: 'pending' }, { $set: { status: 'skipped' } });
        continue;
      }

      // 2b. Atomic claim prevents duplicate notifications across concurrent cron ticks or multi-instance workers
      const claimed = await HabitReminder.findOneAndUpdate(
        { _id: reminder._id, status: 'pending' },
        { $set: { status: 'sent', sentAt: now } },
        { new: true }
      );
      if (!claimed) {
        continue;
      }

      // 3. Prepare notification copy (exact 1 hour before or 10 minutes before)
      const formattedTime = formatTime12h(reminder.habitStartTime);
      const is1Hour = reminder.reminderType === '1_hour';

      const title = `Habit Reminder: ${habit.name}`;

      const message = is1Hour
        ? `"${habit.name}" starts in 1 hour at ${formattedTime}.`
        : `"${habit.name}" starts in 10 minutes at ${formattedTime}.`;

      const tag = `habit-reminder-${habit._id}-${reminder.occurrenceDate}-${reminder.reminderType}`;
      const targetUserId = user?._id || reminder.user;

      // 4. Create in-app Notification record
      const notifDoc = await Notification.create({
        user: targetUserId,
        title,
        message,
        type: 'habit',
        url: '/habits',
        dedupeKey: tag,
        metadata: {
          habitId: habit._id,
          occurrenceDate: reminder.occurrenceDate,
          reminderType: reminder.reminderType,
          isHabitReminder: true,
        },
        isRead: false,
      });

      // 5. Real-time SSE dispatch to open tabs
      try {
        realtimeEngine.sendToUser(targetUserId.toString(), 'new_notification', {
          notification: notifDoc,
        });
      } catch (e: any) {
        console.warn('[HabitReminder] SSE send error:', e.message);
      }

      // 6. Direct Phone Push Notification (FCM Lock-Screen + Web Push via Service Worker)
      try {
        await sendPushToUser(targetUserId, {
          title,
          body: message,
          tag,
          icon: '/icons/icon-192x192.png',
          badge: '/icons/badge-72x72.png',
          data: {
            url: '/habits',
            type: 'habit_reminder',
            notificationType: 'habit_reminder',
            channelId: 'goreflexa_reminders_v2',
            habitId: habit._id.toString(),
            slotIndex: is1Hour ? '0' : '1',
            occurrenceDate: reminder.occurrenceDate,
            reminderType: reminder.reminderType,
            notificationId: notifDoc._id.toString(),
          },
        });
      } catch (pushErr: any) {
        console.warn('[HabitReminder] Push dispatch warning:', pushErr.message);
      }

      count++;
    }
  } catch (err: any) {
    console.error('[HabitReminderService] Error processing due reminders:', err.message);
  }
  return count;
}

/**
 * Scans all active habits and generates upcoming reminders for today & tomorrow.
 * Runs on server boot and hourly.
 */
export async function generateAllUpcomingHabitReminders(): Promise<void> {
  try {
    const activeHabits = await Habit.find({
      isArchived: false,
      $or: [{ lifecycleStatus: 'active' }, { lifecycleStatus: { $exists: false } }],
    }).select('_id');
    for (const h of activeHabits) {
      await syncHabitReminders(h._id);
    }
  } catch (err: any) {
    console.error('[HabitReminderService] Error generating all upcoming reminders:', err.message);
  }
}
