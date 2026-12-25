import mongoose from 'mongoose';
import { Notification, NotificationType } from '../models/Notification';
import { User } from '../models/User';
import { realtimeEngine } from './realtimeEngine';
import { sendPushToUser } from './pushService';

/**
 * Only habit reminders, alarms, goals, proofs, and achievements are stored in
 * the Notifications history center and counted toward the notification badge.
 * Messages, calls, and social events do not clutter notification history.
 */
export const HABIT_HISTORY_NOTIFICATION_TYPES: NotificationType[] = [
  'habit',
  'alarm',
  'goal',
  'proof_submitted',
  'proof_approved',
  'proof_rejected',
  'achievement',
  'level_up',
  'friend_request',
  'friend_accepted',
  'huddle_invite',
  'social',
  'like',
  'comment',
  'story_reaction',
  'system',
];

export const isHabitHistoryNotification = (
  type?: string,
  metadata?: any
): boolean => {
  if (metadata?.isHabitReminder === true) return true;
  if (!type) return false;
  return (HABIT_HISTORY_NOTIFICATION_TYPES as string[]).includes(type);
};

export interface DispatchNotificationOptions {
  userId: string | mongoose.Types.ObjectId;
  senderId?: string | mongoose.Types.ObjectId | null;
  title: string;
  message: string;
  type?: NotificationType;
  metadata?: any;
  url?: string;
  tag?: string;
  sound?: string;
  requireInteraction?: boolean;
  silent?: boolean;
  dedupeKey?: string;
  dedupeWindowMs?: number;
  forcePush?: boolean;
  skipPush?: boolean;
  /** Optional preloaded recipient to avoid a redundant User.findById query */
  preloadedRecipient?: {
    isActive?: boolean;
    notificationSettings?: any;
  } | null;
  /** Optional preloaded sender summary to avoid a redundant Notification.findById().populate('sender') query */
  preloadedSender?: {
    _id: string | mongoose.Types.ObjectId;
    name: string;
    username?: string;
    avatar?: string;
  } | null;
}

/**
 * Centrally creates a persistent in-app notification (with deduplication),
 * persists navigation URL + sender, dispatches via realtime (Pusher / SSE) with live unreadCount,
 * and pushes via Web Push when applicable.
 */
export const dispatchNotification = async (options: DispatchNotificationOptions) => {
  try {
    const {
      userId,
      senderId = null,
      title,
      message,
      type = 'system',
      metadata = {},
      url = '/notifications',
      tag,
      sound,
      requireInteraction,
      silent,
      dedupeKey,
      dedupeWindowMs = 15000,
      forcePush = false,
      skipPush = false,
      preloadedRecipient = null,
      preloadedSender = null,
    } = options;

    // Determine whether this event belongs in Notifications history (habit reminders/alarms/proofs only)
    // vs live phone push popups only (direct messages, calls, friend requests, Huddle invites still pop up live).
    const persistInHistory = isHabitHistoryNotification(type, metadata);

    const pushEligibleTypes: NotificationType[] = [
      'habit',
      'alarm',
      'proof_approved',
      'proof_rejected',
      'message',
      'friend_request',
      'friend_accepted',
      'huddle_invite',
      'community',
      'social',
      'like',
      'comment',
      'story_reaction',
    ];
    const isMutedMessage = type === 'message' && metadata?.isMuted === true;
    const shouldPush =
      !skipPush &&
      !isMutedMessage &&
      (forcePush ||
        pushEligibleTypes.includes(type) ||
        metadata?.isHabitReminder === true);

    const dispatchPush = async (notificationId?: string) => {
      if (!shouldPush) return;
      try {
        const recipient =
          preloadedRecipient ??
          (await User.findById(userId)
            .select('isActive notificationSettings')
            .lean());

        if (!recipient || !recipient.isActive) {
          return;
        }

        const prefs = recipient.notificationSettings;
        if (prefs?.pushEnabled === false && !forcePush) {
          return;
        }
        if (type === 'message' && prefs?.messages === false) {
          return;
        }
        if ((type === 'habit' || metadata?.isHabitReminder === true) && prefs?.habitReminders === false) {
          return;
        }
        if ((type === 'alarm' || type === 'goal') && prefs?.taskAlerts === false) {
          return;
        }
        if (
          (type === 'social' || type === 'like' || type === 'comment' || type === 'story_reaction') &&
          prefs?.activityMentions === false
        ) {
          return;
        }

        const isAlarm = type === 'alarm';
        const isHabitReminder =
          type === 'habit' ||
          type === 'proof_approved' ||
          type === 'proof_rejected' ||
          metadata?.isHabitReminder === true;
        const resolvedAlarmSound = isAlarm
          ? sound || metadata?.alarmSound || metadata?.sound || 'morning_horizon'
          : undefined;
        const resolvedChannelId = isAlarm
          ? 'goreflexa_alarms_v3'
          : isHabitReminder
          ? 'goreflexa_reminders_v2'
          : 'goreflexa_messages_v2';
        await sendPushToUser(userId, {
          title,
          body: message,
          tag: tag || `goreflexa-${type}-${notificationId || Date.now()}`,
          sound: isAlarm ? resolvedAlarmSound : sound,
          requireInteraction: requireInteraction ?? isAlarm,
          silent: silent ?? (prefs?.sound === false && !isAlarm),
          vibrate: isAlarm ? [400, 200, 400, 200, 600] : undefined,
          channelId: resolvedChannelId,
          actions: isAlarm
            ? [
                { action: 'snooze', title: 'Snooze 5m' },
                { action: 'dismiss', title: 'Dismiss' },
              ]
            : undefined,
          data: {
            url,
            type,
            notificationType: type,
            ...(notificationId ? { notificationId } : {}),
            ...(isAlarm && resolvedAlarmSound ? { alarmSound: resolvedAlarmSound } : {}),
            recipientId: userId.toString(),
            ...metadata,
          },
        });
      } catch (err: any) {
        console.warn('[Dispatcher] Push non-fatal dispatch error:', err?.message || err);
      }
    };

    // Non-habit notifications (messages, calls, social, etc.): never save to Notification history
    // and never increment the notification bell badge — live phone push popup only when eligible.
    if (!persistInHistory) {
      await dispatchPush();
      return null;
    }

    // 0. Deduplication guard: prevent duplicate habit notifications within dedupeWindowMs
    if (dedupeKey) {
      const cutoff = new Date(Date.now() - dedupeWindowMs);
      const existing = await Notification.findOne({
        user: userId,
        dedupeKey,
        createdAt: { $gte: cutoff },
      })
        .populate('sender', 'name username avatar')
        .lean();

      if (existing) {
        return existing;
      }
    }

    // 1. Create persistent MongoDB notification document (Habit reminders/alarms/proofs only)
    const created = await Notification.create({
      user: userId,
      sender: senderId || metadata?.senderId || metadata?.sender || null,
      title,
      message,
      type,
      url,
      dedupeKey: dedupeKey || '',
      metadata: { ...metadata, url },
      isRead: false,
    });

    const habitUnreadFilter = {
      user: userId,
      isRead: false,
      type: { $in: HABIT_HISTORY_NOTIFICATION_TYPES },
    };

    // Build populated payload in memory when sender summary is already loaded; otherwise hydrate once in parallel with unreadCount
    let populated: any;
    let unreadCount: number;
    if (preloadedSender) {
      populated = {
        ...created.toObject(),
        sender: preloadedSender,
      };
      unreadCount = await Notification.countDocuments(habitUnreadFilter);
    } else {
      const [hydrated, count] = await Promise.all([
        Notification.findById(created._id)
          .populate('sender', 'name username avatar')
          .lean(),
        Notification.countDocuments(habitUnreadFilter),
      ]);
      populated = hydrated || created;
      unreadCount = count;
    }

    // 2. Real-time dispatch (Pusher private channel / SSE fallback) + 3. Push notification in parallel
    const realtimeTask = realtimeEngine
      .sendToUserAsync(
        userId.toString(),
        'new_notification',
        {
          notification: populated || created,
          unreadCount,
        },
        1500
      )
      .catch((e: any) => {
        console.warn('[Dispatcher] Realtime send error:', e?.message || e);
      });

    const pushTask = dispatchPush(created._id.toString());

    await Promise.allSettled([realtimeTask, pushTask]);

    return populated || created;
  } catch (err: any) {
    console.error('[Dispatcher] Error dispatching notification:', err.message);
    return null;
  }
};
