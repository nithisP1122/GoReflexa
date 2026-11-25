import mongoose from 'mongoose';
import { Notification, NotificationType } from '../models/Notification';
import { User } from '../models/User';
import { realtimeEngine } from './realtimeEngine';
import { sendPushToUser } from './pushService';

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
    } = options;

    // 0. Deduplication guard: prevent duplicate notifications within dedupeWindowMs
    if (dedupeKey) {
      const cutoff = new Date(Date.now() - dedupeWindowMs);
      const existing = await Notification.findOne({
        user: userId,
        dedupeKey,
        createdAt: { $gte: cutoff },
      }).populate('sender', 'name username avatar');

      if (existing) {
        return existing;
      }
    }

    // 1. Create persistent MongoDB notification document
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

    const populated = await Notification.findById(created._id)
      .populate('sender', 'name username avatar')
      .lean();

    const unreadCount = await Notification.countDocuments({ user: userId, isRead: false });

    // 2. Real-time dispatch (Pusher private channel / SSE fallback)
    try {
      realtimeEngine.sendToUser(userId.toString(), 'new_notification', {
        notification: populated || created,
        unreadCount,
      });
    } catch (e: any) {
      console.warn('[Dispatcher] Realtime send error:', e.message);
    }

    // 3. Push Notification to background / closed tab (strictly respecting recipient preferences)
    const pushEligibleTypes: NotificationType[] = [
      'habit',
      'alarm',
      'proof_approved',
      'proof_rejected',
      'friend_request',
      'friend_accepted',
      'huddle_invite',
      'community',
      'message',
    ];
    const shouldPush =
      !skipPush &&
      (forcePush ||
        pushEligibleTypes.includes(type) ||
        metadata?.isHabitReminder === true);

    if (shouldPush) {
      try {
        const recipient = await User.findById(userId)
          .select('isActive notificationSettings')
          .lean();

        if (!recipient || !recipient.isActive) {
          return populated || created;
        }

        const prefs = recipient.notificationSettings;
        let allowPush = true;
        let pushBody = message;

        if (!forcePush && prefs) {
          if (type === 'message') {
            if (prefs.messages === false) allowPush = false;
            const convId = metadata?.conversationId ? String(metadata.conversationId) : '';
            if (
              convId &&
              Array.isArray(prefs.mutedConversations) &&
              prefs.mutedConversations.some((id: any) => id.toString() === convId)
            ) {
              allowPush = false;
            }
            if (prefs.messagePreview === false) {
              pushBody = 'You received a new message on GoReflexa.';
            }
          }
        }

        if (allowPush) {
          const isAlarm = type === 'alarm';
          await sendPushToUser(userId, {
            title,
            body: pushBody,
            tag: tag || `goreflexa-${type}-${created._id}`,
            sound: sound || (isAlarm ? metadata?.sound || 'chime' : undefined),
            requireInteraction: requireInteraction ?? isAlarm,
            silent: silent ?? (prefs?.sound === false && !isAlarm),
            vibrate: isAlarm ? [400, 200, 400, 200, 600] : undefined,
            channelId: isAlarm ? 'goreflexa_alarms_v2' : undefined,
            data: {
              url,
              type,
              notificationType: type,
              notificationId: created._id.toString(),
              recipientId: userId.toString(),
              ...metadata,
            },
          });
        }
      } catch (err: any) {
        console.warn('[Dispatcher] Push non-fatal dispatch error:', err.message);
      }
    }

    return populated || created;
  } catch (err: any) {
    console.error('[Dispatcher] Error dispatching notification:', err.message);
    return null;
  }
};
