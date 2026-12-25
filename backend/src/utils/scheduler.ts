/**
 * GoReflexa Background Notification & Expiry Scheduler
 * Manages:
 * - Exact 2-reminder smart habit notifications (1 hour before + 10 minutes before each scheduled habit)
 * - Due habit alarms (with atomic duplicate prevention)
 * - 12:00 AM midnight expiry for unsubmitted occurrences
 * Dispatches via persistent MongoDB Notification documents, real-time events, FCM, and Web Push.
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
import { getTimeInfo, computeZonedNextOccurrence } from './timeUtils';
import { dispatchNotification } from './notificationDispatcher';
import { realtimeEngine } from './realtimeEngine';
import {
  processDueHabitReminders,
  generateAllUpcomingHabitReminders,
} from './habitReminderService';
import { reconcileAllExpiredHabits } from '../services/habitLifecycleService';

let schedulerInterval: NodeJS.Timeout | null = null;
let lastExecutedSlot: string = '';

/**
 * Legacy 5:00 PM – 5:50 PM every-10-minute broadcast reminder loop is disabled.
 * Habit reminders are strictly delivered by `habitReminderService` at ONLY TWO times per habit:
 * 1 hour before and 10 minutes before the scheduled habit start time.
 */
export async function dispatchReminderNotifications(
  _dateStr: string,
  _minuteSlot: number,
  _userIdsFilter?: string[]
): Promise<number> {
  return 0;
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

      // Advance repeat alarms in the alarm's IANA timezone (DST-safe) or disable one-shot alarms after firing
      if (alarm.repeatDays && alarm.repeatDays.length > 0) {
        const nextOcc = computeZonedNextOccurrence({
          timeStr: alarm.time || '08:00',
          repeatDays: alarm.repeatDays,
          timezone: alarm.timezone || 'Asia/Kolkata',
          now,
          minFutureMs: Math.max(now.getTime(), originalScheduledAt.getTime()) + 60_000,
        });
        nextScheduledAt = nextOcc.scheduledAt;
        nextDate = nextOcc.dateStr;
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

      const resolvedAlarmSound = alarm.sound || 'morning_horizon';
      const resolvedVolume = typeof alarm.volume === 'number' ? alarm.volume : 1.0;
      const resolvedVibrate = alarm.vibrate !== false;

      realtimeEngine.sendToUser(alarm.user.toString(), 'alarm_triggered', {
        alarmId: alarm._id.toString(),
        title: alarm.title,
        note: alarm.note,
        time: alarm.time,
        scheduledAt: originalScheduledAt.toISOString(),
        timezone: alarm.timezone || 'Asia/Kolkata',
        sound: resolvedAlarmSound,
        volume: resolvedVolume,
        vibrate: resolvedVibrate,
        triggeredAt: now.toISOString(),
      });

      await dispatchNotification({
        userId: alarm.user,
        title: alarm.title ? `Habit Alarm: ${alarm.title}` : 'Habit Alarm',
        message: alarm.note || `It's time for your scheduled habit (${alarm.time}).`,
        type: 'alarm',
        url: `/habits?panel=alarms&alarmId=${alarm._id.toString()}`,
        tag: `alarm-${alarm._id}-${originalScheduledAt.getTime()}`,
        sound: resolvedAlarmSound,
        requireInteraction: true,
        silent: false,
        metadata: {
          alarmId: alarm._id.toString(),
          time: alarm.time,
          scheduledAt: originalScheduledAt.toISOString(),
          timezone: alarm.timezone || 'Asia/Kolkata',
          sound: resolvedAlarmSound,
          alarmSound: resolvedAlarmSound,
          volume: String(resolvedVolume),
          vibrate: String(resolvedVibrate),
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

  // Reconcile overdue one-day / finite habits across users (catches missed midnight runs too)
  try {
    const expiryRes = await reconcileAllExpiredHabits(forcedTimezone);
    expiriesProcessed += expiryRes.expiredCount + expiryRes.completedCount;
  } catch (err: any) {
    console.error('[Scheduler] Error reconciling expired one-day habits:', err.message);
  }

  // Process due user alarms & exact 2-reminder smart habit notifications (1 hour & 10 minutes before)
  try {
    await processDueAlarms();
    habitRemindersProcessed = await processDueHabitReminders();
    remindersSent += habitRemindersProcessed;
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

      // Per-habit reminders are strictly handled by processDueHabitReminders()
      // (exactly 1 hour before and 10 minutes before each scheduled habit).
      // 1. 12:00 AM Midnight Expiry for unsubmitted habits from yesterday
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

  // Catch up any missed one-day habit expiries & pre-generate pending reminders on startup
  reconcileAllExpiredHabits()
    .catch((e) => console.warn('[Scheduler] Startup habit expiry reconcile error:', e.message))
    .finally(() => {
      generateAllUpcomingHabitReminders().catch((e) =>
        console.warn('[Scheduler] Startup habit reminders generation error:', e.message)
      );
    });

  // Check every 15 seconds for local development (alarms + exact 1h/10m habit reminders)
  schedulerInterval = setInterval(async () => {
    // 0. Process due alarms & exact 1-hour / 10-minute habit reminders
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

    // Refresh upcoming reminders once per hour & catch up any expired one-day habits
    if (minute === 0) {
      lastExecutedSlot = currentSlotKey;
      await reconcileAllExpiredHabits().catch(() => {});
      generateAllUpcomingHabitReminders().catch((e) =>
        console.warn('[Scheduler] Hourly habit reminders generation error:', e.message)
      );
    }

    if (hour === 0 && minute === 0) {
      lastExecutedSlot = currentSlotKey;
      await reconcileAllExpiredHabits().catch(() => {});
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
