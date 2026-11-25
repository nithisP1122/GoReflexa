/**
 * GoReflexa Background Notification & Expiry Scheduler
 * Manages:
 * - 5:00 PM – 5:50 PM reminders (every 10 minutes: :00, :10, :20, :30, :40, :50)
 * - 6:00 PM proof upload window opened announcement
 * - 12:00 AM midnight expiry for unsubmitted occurrences
 * Dispatches via persistent MongoDB Notification documents, real-time events, and Web Push.
 * Supports timezone-aware grouping per user (default Asia/Kolkata).
 * Fully compatible with Vercel Cron Jobs and local in-process fallback.
 * Guarantees zero duplicate notifications via MongoDB deduplication keys.
 */

import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { ProofSubmission } from '../models/ProofSubmission';
import { Notification } from '../models/Notification';
import { User } from '../models/User';
import { Alarm } from '../models/Alarm';
import { getTimeInfo } from './timeUtils';
import { dispatchNotification } from './notificationDispatcher';
import { realtimeEngine } from './realtimeEngine';
import {
  processDueHabitReminders,
  generateAllUpcomingHabitReminders,
} from './habitReminderService';

let schedulerInterval: NodeJS.Timeout | null = null;
let lastExecutedSlot: string = '';

const getReminderTitleAndMessage = (minuteSlot: number): { title: string; message: string } => {
  const reminderIndex = Math.floor(minuteSlot / 10) + 1;
  const minutesLeft = 60 - minuteSlot;
  return {
    title: `⏰ Habit Reminder #${reminderIndex}: Proof Window in ${minutesLeft}m`,
    message: `Your daily habit proof upload window opens at 6:00 PM (${minutesLeft} minutes left). Prepare your photo or video!`,
  };
};

export async function dispatchReminderNotifications(
  dateStr: string,
  minuteSlot: number,
  userIdsFilter?: string[]
): Promise<number> {
  let count = 0;
  try {
    const currentDayOfMonth = parseInt(dateStr.split('-')[2], 10);
    const query: any = { isArchived: false };
    if (userIdsFilter && userIdsFilter.length > 0) {
      query.user = { $in: userIdsFilter };
    }

    const allHabits = await Habit.find(query);

    // Filter to habits scheduled for today
    const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const currentWeekday = WEEKDAYS[new Date(`${dateStr}T12:00:00Z`).getUTCDay()];

    const habits = allHabits.filter((h) => {
      if (h.schedule.frequency === 'monthly') {
        const dates =
          h.schedule.monthlyDates && h.schedule.monthlyDates.length > 0 ? h.schedule.monthlyDates : [1];
        return dates.includes(currentDayOfMonth);
      }
      if (h.schedule.frequency === 'weekly') {
        const days = (h.schedule.daysOfWeek && h.schedule.daysOfWeek.length > 0
          ? h.schedule.daysOfWeek
          : ['Monday']
        ).map((d) => d.toLowerCase());
        return days.some((d) => currentWeekday.toLowerCase().startsWith(d.slice(0, 3)));
      }
      return true;
    });

    const userHabitsMap = new Map<string, string[]>();

    for (const habit of habits) {
      const uId = habit.user.toString();
      if (!userHabitsMap.has(uId)) {
        userHabitsMap.set(uId, []);
      }
      userHabitsMap.get(uId)!.push(habit._id.toString());
    }

    const { title, message } = getReminderTitleAndMessage(minuteSlot);

    for (const [userId, habitIds] of userHabitsMap.entries()) {
      // Deduplication: check if already notified for this date & slot
      const existingNotif = await Notification.findOne({
        user: userId,
        'metadata.reminderDate': dateStr,
        'metadata.minuteSlot': minuteSlot,
      });

      if (existingNotif) continue;

      // Check if any habits are still pending submission or completion
      const completedCount = await HabitCompletion.countDocuments({
        user: userId,
        date: dateStr,
        habit: { $in: habitIds },
      });

      const submittedCount = await ProofSubmission.countDocuments({
        user: userId,
        occurrenceDate: dateStr,
        habit: { $in: habitIds },
        status: { $in: ['pending', 'approved'] },
      });

      // Only notify if there are pending unsubmitted habits
      if (completedCount + submittedCount < habitIds.length) {
        await dispatchNotification({
          userId,
          title,
          message,
          type: 'habit',
          metadata: { reminderDate: dateStr, minuteSlot },
          url: '/habits',
          tag: `habit-reminder-${dateStr}-${minuteSlot}`,
        });
        count++;
      }
    }
  } catch (err: any) {
    console.error('[Scheduler] Error dispatching reminders:', err.message);
  }
  return count;
}

export async function dispatchWindowOpenedNotifications(
  dateStr: string,
  userIdsFilter?: string[]
): Promise<number> {
  let count = 0;
  try {
    const query: any = { isArchived: false };
    if (userIdsFilter && userIdsFilter.length > 0) {
      query.user = { $in: userIdsFilter };
    }

    const habits = await Habit.find(query);
    const userIds = Array.from(new Set(habits.map((h) => h.user.toString())));

    for (const userId of userIds) {
      const existingNotif = await Notification.findOne({
        user: userId,
        'metadata.windowOpenDate': dateStr,
      });

      if (existingNotif) continue;

      await dispatchNotification({
        userId,
        title: '🚀 Proof Upload Window is Now Open!',
        message: `The 6:00 PM daily proof upload window is open! Submit proof for your habits until 11:59:59 PM tonight.`,
        type: 'habit',
        metadata: { windowOpenDate: dateStr },
        url: '/habits',
        tag: `proof-window-${dateStr}`,
      });
      count++;
    }
  } catch (err: any) {
    console.error('[Scheduler] Error dispatching window opened notification:', err.message);
  }
  return count;
}

export async function dispatchMidnightExpiryNotifications(
  yesterdayDateStr: string,
  userIdsFilter?: string[]
): Promise<number> {
  let count = 0;
  try {
    const yesterdayDayOfMonth = parseInt(yesterdayDateStr.split('-')[2], 10);
    const query: any = { isArchived: false };
    if (userIdsFilter && userIdsFilter.length > 0) {
      query.user = { $in: userIdsFilter };
    }

    const allHabits = await Habit.find(query);

    const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const yesterdayDateObj = new Date(`${yesterdayDateStr}T12:00:00Z`);
    const yesterdayWeekday = WEEKDAYS[yesterdayDateObj.getUTCDay()];

    const habits = allHabits.filter((h) => {
      if (h.schedule.frequency === 'monthly') {
        const dates =
          h.schedule.monthlyDates && h.schedule.monthlyDates.length > 0 ? h.schedule.monthlyDates : [1];
        return dates.includes(yesterdayDayOfMonth);
      }
      if (h.schedule.frequency === 'weekly') {
        const days = (h.schedule.daysOfWeek && h.schedule.daysOfWeek.length > 0
          ? h.schedule.daysOfWeek
          : ['Monday']
        ).map((d) => d.toLowerCase());
        return days.some((d) => yesterdayWeekday.toLowerCase().startsWith(d.slice(0, 3)));
      }
      return true;
    });

    const userHabitsMap = new Map<string, string[]>();

    for (const habit of habits) {
      const uId = habit.user.toString();
      if (!userHabitsMap.has(uId)) {
        userHabitsMap.set(uId, []);
      }
      userHabitsMap.get(uId)!.push(habit._id.toString());
    }

    for (const [userId, habitIds] of userHabitsMap.entries()) {
      const existingNotif = await Notification.findOne({
        user: userId,
        'metadata.expiredDate': yesterdayDateStr,
      });

      if (existingNotif) continue;

      const completedCount = await HabitCompletion.countDocuments({
        user: userId,
        date: yesterdayDateStr,
        habit: { $in: habitIds },
      });

      const submittedCount = await ProofSubmission.countDocuments({
        user: userId,
        occurrenceDate: yesterdayDateStr,
        habit: { $in: habitIds },
      });

      if (completedCount + submittedCount < habitIds.length) {
        await dispatchNotification({
          userId,
          title: '🌙 Habit Occurrence Expired',
          message: `The proof submission window for ${yesterdayDateStr} closed at 12:00 AM midnight. Today is a fresh start!`,
          type: 'habit',
          metadata: { expiredDate: yesterdayDateStr },
          url: '/habits',
          tag: `habit-expired-${yesterdayDateStr}`,
        });
        count++;
      }
    }
  } catch (err: any) {
    console.error('[Scheduler] Error dispatching midnight expiry notification:', err.message);
  }
  return count;
}

/**
 * Checks for enabled user alarms whose scheduledAt has arrived and triggers
 * realtime alerts + persistent notifications.
 */
export async function processDueAlarms(): Promise<number> {
  let triggeredCount = 0;
  try {
    const now = new Date();
    const dueAlarms = await Alarm.find({
      isEnabled: true,
      scheduledAt: { $lte: now },
    }).limit(100);

    for (const alarm of dueAlarms) {
      // Skip if already triggered for this scheduledAt timestamp
      if (alarm.lastTriggeredAt && alarm.lastTriggeredAt.getTime() >= alarm.scheduledAt.getTime()) {
        continue;
      }

      const originalScheduledAt = alarm.scheduledAt;
      let nextScheduledAt = alarm.scheduledAt;
      let nextDate = alarm.date;
      let nextEnabled = alarm.isEnabled;

      // Advance repeat alarms or disable one-shot alarms after firing
      if (alarm.repeatDays && alarm.repeatDays.length > 0) {
        const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const normalizedRepeat = alarm.repeatDays.map((d) => String(d).slice(0, 3).toLowerCase());
        const next = new Date(originalScheduledAt.getTime() + 24 * 60 * 60 * 1000);
        for (let i = 0; i < 8; i++) {
          const dayName = DAY_NAMES[next.getDay()].toLowerCase();
          if (normalizedRepeat.includes(dayName) && next.getTime() > now.getTime()) {
            break;
          }
          next.setDate(next.getDate() + 1);
        }
        nextScheduledAt = next;
        nextDate = next.toISOString().split('T')[0];
        nextEnabled = true;
      } else {
        nextEnabled = false;
      }

      // Atomic claim prevents duplicate alarm firing across overlapping cron/interval ticks
      const claimed = await Alarm.findOneAndUpdate(
        {
          _id: alarm._id,
          isEnabled: true,
          scheduledAt: originalScheduledAt,
          $or: [{ lastTriggeredAt: null }, { lastTriggeredAt: { $lt: originalScheduledAt } }],
        },
        {
          $set: {
            lastTriggeredAt: now,
            scheduledAt: nextScheduledAt,
            date: nextDate,
            isEnabled: nextEnabled,
          },
        },
        { new: true }
      );

      if (!claimed) continue;

      realtimeEngine.sendToUser(alarm.user.toString(), 'alarm_triggered', {
        alarmId: alarm._id.toString(),
        title: alarm.title,
        note: alarm.note,
        time: alarm.time,
        timezone: alarm.timezone || 'Asia/Kolkata',
        sound: alarm.sound,
        triggeredAt: now.toISOString(),
      });

      await dispatchNotification({
        userId: alarm.user,
        title: `⏰ Alarm: ${alarm.title}`,
        message: alarm.note || `Your scheduled alarm for ${alarm.time} is ringing.`,
        type: 'alarm',
        url: '/habits?panel=alarms',
        tag: `alarm-${alarm._id}-${originalScheduledAt.getTime()}`,
        sound: alarm.sound || 'chime',
        requireInteraction: true,
        silent: false,
        metadata: {
          alarmId: alarm._id.toString(),
          time: alarm.time,
          timezone: alarm.timezone || 'Asia/Kolkata',
          sound: alarm.sound || 'chime',
        },
        dedupeKey: `alarm-${alarm._id}-${originalScheduledAt.getTime()}`,
        dedupeWindowMs: 120000,
        forcePush: true,
      });

      triggeredCount++;
    }
  } catch (err: any) {
    console.warn('[Scheduler] Error processing due alarms:', err.message);
  }
  return triggeredCount;
}

/**
 * Executes a scheduler tick across all registered users and their respective timezones.
 * Used directly by Vercel Cron route (/api/cron/habit-scheduler).
 */
export async function executeSchedulerTick(forcedTimezone?: string): Promise<{
  remindersSent: number;
  windowsOpened: number;
  expiriesProcessed: number;
  timezonesProcessed: string[];
}> {
  let remindersSent = 0;
  let windowsOpened = 0;
  let expiriesProcessed = 0;
  let habitRemindersProcessed = 0;

  // Process due user alarms & pending 1-hour / 30-minute habit reminders
  try {
    await processDueAlarms();
    habitRemindersProcessed = await processDueHabitReminders();
  } catch (err: any) {
    console.error('[Scheduler] Error executing habit reminders tick:', err.message);
  }

  // Find all active users with their timezones
  const users = await User.find({ isActive: true }).select('_id timezone');
  const timezoneGroups = new Map<string, string[]>();

  for (const u of users) {
    const tz = forcedTimezone || u.timezone || 'Asia/Kolkata';
    if (!timezoneGroups.has(tz)) {
      timezoneGroups.set(tz, []);
    }
    timezoneGroups.get(tz)!.push(u._id.toString());
  }

  // If no users registered, test fallback with Asia/Kolkata
  if (timezoneGroups.size === 0) {
    timezoneGroups.set(forcedTimezone || 'Asia/Kolkata', []);
  }

  for (const [tz, userIds] of timezoneGroups.entries()) {
    try {
      const timeInfo = getTimeInfo(tz);
      const { dateStr, yesterdayStr, hour, minute } = timeInfo;

      // 1. Reminders: 5:00 PM to 5:50 PM every 10 min
      if (hour === 17) {
        const nearestSlot = Math.floor(minute / 10) * 10;
        const count = await dispatchReminderNotifications(dateStr, nearestSlot, userIds);
        remindersSent += count;
      }

      // 2. 6:00 PM Window Open Announcement
      if (hour === 18 && minute < 15) {
        const count = await dispatchWindowOpenedNotifications(dateStr, userIds);
        windowsOpened += count;
      }

      // 3. 12:00 AM Midnight Expiry for unsubmitted habits from yesterday
      if (hour === 0 && minute < 15) {
        const count = await dispatchMidnightExpiryNotifications(yesterdayStr, userIds);
        expiriesProcessed += count;
      }
    } catch (e: any) {
      console.error(`[Scheduler] Error evaluating timezone ${tz}:`, e.message);
    }
  }

  return {
    remindersSent,
    windowsOpened,
    expiriesProcessed,
    timezonesProcessed: Array.from(timezoneGroups.keys()),
  };
}

export function startScheduler(): void {
  if (schedulerInterval) return;

  console.log('⏰ [GoReflexa Scheduler] In-process fallback initialized for local development.');

  // Pre-generate pending reminders on startup
  generateAllUpcomingHabitReminders().catch((e) =>
    console.warn('[Scheduler] Startup habit reminders generation error:', e.message)
  );

  // Check every 15 seconds for local development (alarms + habit reminders)
  schedulerInterval = setInterval(async () => {
    // 0. Process due alarms & 1-hour / 30-minute habit reminders
    try {
      await processDueAlarms();
      await processDueHabitReminders();
    } catch (e: any) {
      console.warn('[Scheduler] Error processing due reminders/alarms:', e.message);
    }

    const timeInfo = getTimeInfo('Asia/Kolkata');
    const { dateStr, yesterdayStr, hour, minute } = timeInfo;
    const currentSlotKey = `${dateStr}-${hour}:${minute}`;

    if (currentSlotKey === lastExecutedSlot) return;

    // Refresh upcoming reminders once per hour
    if (minute === 0) {
      generateAllUpcomingHabitReminders().catch((e) =>
        console.warn('[Scheduler] Hourly habit reminders generation error:', e.message)
      );
    }

    if (hour === 17 && [0, 10, 20, 30, 40, 50].includes(minute)) {
      lastExecutedSlot = currentSlotKey;
      await dispatchReminderNotifications(dateStr, minute);
    }

    if (hour === 18 && minute === 0) {
      lastExecutedSlot = currentSlotKey;
      await dispatchWindowOpenedNotifications(dateStr);
    }

    if (hour === 0 && minute === 0) {
      lastExecutedSlot = currentSlotKey;
      await dispatchMidnightExpiryNotifications(yesterdayStr);
    }
  }, 15000);
}

export function stopScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }
}
