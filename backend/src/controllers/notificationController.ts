import { Response, Request } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Notification } from '../models/Notification';
import { PushSubscription } from '../models/PushSubscription';
import { User } from '../models/User';
import { sendSuccess, sendError } from '../utils/responseHandler';
import {
  getVapidPublicKey,
  getVapidConfigStatus,
  sendPushToUser,
  sendPushToUserDetailed,
} from '../utils/pushService';
import {
  dispatchNotification,
  HABIT_HISTORY_NOTIFICATION_TYPES,
} from '../utils/notificationDispatcher';
import { dispatchReminderNotifications } from '../utils/scheduler';
import { getTimeInfo } from '../utils/timeUtils';
import { maskToken, getFirebaseConfigStatus } from '../utils/firebaseAdmin';

export const getNotifications = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const filterType = (req.query.type as string)?.toLowerCase();
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));

    // Notifications center exclusively displays Habit Reminders, Alarms, and Habit Proof updates
    // (never message history or call history).
    const baseHabitFilter: any = {
      user: userId,
      type: { $in: HABIT_HISTORY_NOTIFICATION_TYPES },
    };
    const query: any = { ...baseHabitFilter };

    if (filterType === 'unread') {
      query.isRead = false;
    } else if (filterType === 'reminders' || filterType === 'habit' || filterType === 'habits') {
      query.type = { $in: ['habit', 'goal'] };
    } else if (filterType === 'alarms' || filterType === 'alarm') {
      query.type = 'alarm';
    } else if (filterType === 'activity') {
      query.type = {
        $in: [
          'friend_request',
          'friend_accepted',
          'huddle_invite',
          'social',
          'like',
          'comment',
          'story_reaction',
          'proof_submitted',
          'proof_approved',
          'proof_rejected',
          'achievement',
          'level_up',
          'system',
        ],
      };
    } else if (filterType === 'proofs' || filterType === 'proof') {
      query.type = { $in: ['proof_submitted', 'proof_approved', 'proof_rejected', 'achievement'] };
    }

    const [rawNotifications, unreadCount] = await Promise.all([
      Notification.find(query)
        .select('title message type isRead url metadata sender createdAt')
        .populate('sender', 'name username avatar')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit + 1)
        .lean(),
      Notification.countDocuments({ ...baseHabitFilter, isRead: false }),
    ]);

    const hasMore = rawNotifications.length > limit;
    const notifications = hasMore ? rawNotifications.slice(0, limit) : rawNotifications;

    sendSuccess(res, 'Notifications fetched', {
      notifications,
      unreadCount,
      hasMore,
      nextPage: hasMore ? page + 1 : null,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch notifications', 500);
  }
};

export const getUnreadNotificationCount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const unreadCount = await Notification.countDocuments({
      user: userId,
      isRead: false,
      type: { $in: HABIT_HISTORY_NOTIFICATION_TYPES },
    });
    sendSuccess(res, 'Unread notification count retrieved', { unreadCount });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to get unread notification count', 500);
  }
};

export const markAsRead = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user!._id },
      { $set: { isRead: true } },
      { new: true }
    );

    if (!notification) {
      sendError(res, 'Notification not found', 404);
      return;
    }

    const unreadCount = await Notification.countDocuments({
      user: req.user!._id,
      isRead: false,
      type: { $in: HABIT_HISTORY_NOTIFICATION_TYPES },
    });
    sendSuccess(res, 'Notification marked as read', { notification, unreadCount });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update notification', 500);
  }
};

export const markAllAsRead = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    await Notification.updateMany({ user: req.user!._id, isRead: false }, { $set: { isRead: true } });
    sendSuccess(res, 'All notifications marked as read', { unreadCount: 0 });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to mark all as read', 500);
  }
};

export const deleteNotification = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    await Notification.findOneAndDelete({ _id: req.params.id, user: req.user!._id });
    const unreadCount = await Notification.countDocuments({
      user: req.user!._id,
      isRead: false,
      type: { $in: HABIT_HISTORY_NOTIFICATION_TYPES },
    });
    sendSuccess(res, 'Notification deleted', { unreadCount });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete notification', 500);
  }
};

export const clearAllNotifications = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    await Notification.deleteMany({ user: req.user!._id });
    sendSuccess(res, 'All notifications cleared successfully', { unreadCount: 0 });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to clear notifications', 500);
  }
};

const VALID_TONE_IDS = [
  'reflexa_pulse',
  'cherry_bloom',
  'morning_horizon',
  'velvet_chime',
  'crystal_cascade',
  'focus_beacon',
  'zen_gong',
  'crimson_echo',
  'sunrise_anthem',
  'classic_bell',
];

// GET /api/notifications/settings - Get user's notification, ringtone & alarm sound settings
export const getNotificationSettings = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.user!._id).select('notificationSettings').lean();
    const raw = user?.notificationSettings || ({} as any);
    const settings = {
      pushEnabled: raw.pushEnabled !== false,
      habitReminders: raw.habitReminders !== false,
      taskAlerts: raw.taskAlerts !== false,
      messages: raw.messages !== false,
      activityMentions: raw.activityMentions !== false,
      productUpdates: raw.productUpdates !== false,
      habitReminderLeadMinutes:
        typeof raw.habitReminderLeadMinutes === 'number' ? raw.habitReminderLeadMinutes : 10,
      voiceCalls: raw.voiceCalls !== false,
      videoCalls: raw.videoCalls !== false,
      sound: raw.sound !== false,
      messagePreview: raw.messagePreview !== false,
      mutedConversations: raw.mutedConversations || [],
      audioCallRingtone: VALID_TONE_IDS.includes(raw.audioCallRingtone) ? raw.audioCallRingtone : 'reflexa_pulse',
      videoCallRingtone: VALID_TONE_IDS.includes(raw.videoCallRingtone) ? raw.videoCallRingtone : 'cherry_bloom',
      ringtoneVolume: typeof raw.ringtoneVolume === 'number' ? Math.max(0, Math.min(1, raw.ringtoneVolume)) : 0.85,
      ringtoneVibrate: raw.ringtoneVibrate !== false,
      alarmSound: VALID_TONE_IDS.includes(raw.alarmSound) ? raw.alarmSound : 'morning_horizon',
      alarmVolume: typeof raw.alarmVolume === 'number' ? Math.max(0.1, Math.min(1, raw.alarmVolume)) : 1.0,
      alarmVibrate: raw.alarmVibrate !== false,
    };
    sendSuccess(res, 'Notification settings fetched', { settings });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to get notification settings', 500);
  }
};

// PUT /api/notifications/settings - Update notification, ringtone & alarm sound settings
export const updateNotificationSettings = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const {
      pushEnabled,
      habitReminders,
      taskAlerts,
      messages,
      activityMentions,
      productUpdates,
      habitReminderLeadMinutes,
      voiceCalls,
      videoCalls,
      sound,
      messagePreview,
      audioCallRingtone,
      videoCallRingtone,
      ringtoneVolume,
      ringtoneVibrate,
      alarmSound,
      alarmVolume,
      alarmVibrate,
    } = req.body;
    const user = await User.findById(req.user!._id);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (!user.notificationSettings) {
      user.notificationSettings = {
        pushEnabled: true,
        habitReminders: true,
        taskAlerts: true,
        messages: true,
        activityMentions: true,
        productUpdates: true,
        habitReminderLeadMinutes: 10,
        voiceCalls: true,
        videoCalls: true,
        sound: true,
        messagePreview: true,
        mutedConversations: [],
        audioCallRingtone: 'reflexa_pulse',
        videoCallRingtone: 'cherry_bloom',
        ringtoneVolume: 0.85,
        ringtoneVibrate: true,
        alarmSound: 'morning_horizon',
        alarmVolume: 1.0,
        alarmVibrate: true,
      };
    }

    if (typeof pushEnabled === 'boolean') user.notificationSettings.pushEnabled = pushEnabled;
    if (typeof habitReminders === 'boolean') user.notificationSettings.habitReminders = habitReminders;
    if (typeof taskAlerts === 'boolean') user.notificationSettings.taskAlerts = taskAlerts;
    if (typeof messages === 'boolean') user.notificationSettings.messages = messages;
    if (typeof activityMentions === 'boolean') user.notificationSettings.activityMentions = activityMentions;
    if (typeof productUpdates === 'boolean') user.notificationSettings.productUpdates = productUpdates;
    if (typeof habitReminderLeadMinutes === 'number' && !Number.isNaN(habitReminderLeadMinutes)) {
      user.notificationSettings.habitReminderLeadMinutes = Math.max(5, Math.min(120, habitReminderLeadMinutes));
    }
    if (typeof voiceCalls === 'boolean') user.notificationSettings.voiceCalls = voiceCalls;
    if (typeof videoCalls === 'boolean') user.notificationSettings.videoCalls = videoCalls;
    if (typeof sound === 'boolean') user.notificationSettings.sound = sound;
    if (typeof messagePreview === 'boolean') user.notificationSettings.messagePreview = messagePreview;
    if (typeof audioCallRingtone === 'string' && VALID_TONE_IDS.includes(audioCallRingtone)) {
      user.notificationSettings.audioCallRingtone = audioCallRingtone;
    }
    if (typeof videoCallRingtone === 'string' && VALID_TONE_IDS.includes(videoCallRingtone)) {
      user.notificationSettings.videoCallRingtone = videoCallRingtone;
    }
    if (typeof ringtoneVolume === 'number' && !Number.isNaN(ringtoneVolume)) {
      user.notificationSettings.ringtoneVolume = Math.max(0, Math.min(1, ringtoneVolume));
    }
    if (typeof ringtoneVibrate === 'boolean') user.notificationSettings.ringtoneVibrate = ringtoneVibrate;
    if (typeof alarmSound === 'string' && VALID_TONE_IDS.includes(alarmSound)) {
      user.notificationSettings.alarmSound = alarmSound;
    }
    if (typeof alarmVolume === 'number' && !Number.isNaN(alarmVolume)) {
      user.notificationSettings.alarmVolume = Math.max(0.1, Math.min(1, alarmVolume));
    }
    if (typeof alarmVibrate === 'boolean') user.notificationSettings.alarmVibrate = alarmVibrate;

    await user.save();
    sendSuccess(res, 'Notification settings updated', { settings: user.notificationSettings });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update notification settings', 500);
  }
};

// POST /api/notifications/register-token - Register native Android/iOS/Web device token
export const registerDeviceToken = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { token, platform = 'android' } = req.body;

    if (!token || typeof token !== 'string' || token.trim().length === 0) {
      sendError(res, 'A valid device token is required', 400);
      return;
    }

    const cleanToken = token.trim();
    const masked = maskToken(cleanToken);

    console.log(`[NotificationController] Device token registration request: user=${userId} (@${req.user?.username}), platform=${platform}, token=[${masked}]`);

    // Reassign or update token to ensure it belongs to the current authenticated user
    const sub = await PushSubscription.findOneAndUpdate(
      {
        $or: [
          { deviceToken: cleanToken },
          { endpoint: `fcm:${cleanToken}` },
          { endpoint: `device:${cleanToken}` },
        ],
      },
      {
        user: userId,
        endpoint: `fcm:${cleanToken}`,
        deviceToken: cleanToken,
        platform,
        userAgent: req.headers['user-agent'] || '',
        keys: { p256dh: 'fcm_native_token', auth: 'fcm_native_token' },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    console.log(`[NotificationController] Device token saved to pushsubscriptions: subId=${sub._id}, user=${userId}, token=[${masked}]`);

    sendSuccess(res, 'Device token registered successfully', {
      subscriptionId: sub._id,
      deviceTokenMasked: masked,
      platform,
    });
  } catch (error: any) {
    console.error('[NotificationController] Failed to register device token:', error.message);
    sendError(res, error.message || 'Failed to register device token', 500);
  }
};

// POST /api/notifications/unregister-token - Unregister native device token (on logout)
export const unregisterDeviceToken = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { token } = req.body;

    if (!token || typeof token !== 'string') {
      sendError(res, 'Device token is required', 400);
      return;
    }

    const cleanToken = token.trim();
    const masked = maskToken(cleanToken);

    console.log(`[NotificationController] Unregistering device token: user=${userId}, token=[${masked}]`);

    const result = await PushSubscription.deleteMany({
      user: userId,
      $or: [
        { deviceToken: cleanToken },
        { endpoint: `fcm:${cleanToken}` },
        { endpoint: `device:${cleanToken}` },
      ],
    });

    console.log(`[NotificationController] Unregister complete: deleted ${result.deletedCount} subscription record(s) for user=${userId}.`);
    sendSuccess(res, 'Device token unregistered successfully');
  } catch (error: any) {
    console.error('[NotificationController] Failed to unregister device token:', error.message);
    sendError(res, error.message || 'Failed to unregister device token', 500);
  }
};

// GET /api/notifications/diagnostic-status - Diagnostic inspect of FCM, VAPID & registered devices
export const getNotificationDiagnosticStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const requestedEndpoint = typeof req.query.endpoint === 'string' ? req.query.endpoint.trim() : '';
    const firebaseStatus = getFirebaseConfigStatus();
    const subscriptions = await PushSubscription.find({ user: userId });

    const androidTokens = subscriptions
      .filter((s) => s.platform === 'android' || (s.deviceToken && s.deviceToken.length > 0))
      .map((s) => maskToken(s.deviceToken || s.endpoint));

    const webSubs = subscriptions.filter(
      (s) => typeof s.endpoint === 'string' && s.endpoint.startsWith('http')
    );

    const currentDeviceRegistered = requestedEndpoint
      ? webSubs.some((s) => s.endpoint === requestedEndpoint)
      : false;

    sendSuccess(res, 'Notification diagnostic status retrieved', {
      userId: req.user!._id,
      username: req.user!.username,
      schedulerMode: process.env.VERCEL ? 'serverless_cron' : 'in_process_interval',
      reminderOffsetsMinutes: [60, 10],
      firebase: firebaseStatus,
      webPushVapid: getVapidConfigStatus(),
      currentDeviceRegistered,
      registeredDevices: {
        total: subscriptions.length,
        androidCount: androidTokens.length,
        androidMaskedTokens: androidTokens,
        webCount: webSubs.length,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to get diagnostic status', 500);
  }
};

// GET /api/notifications/vapid-public-key - Get server's VAPID public key
export const getVapidPublicKeyHandler = async (req: Request, res: Response): Promise<void> => {
  try {
    const vapidStatus = getVapidConfigStatus();
    if (!vapidStatus.configured) {
      sendError(
        res,
        `Web Push VAPID keys are not properly configured on the server. ${vapidStatus.reason}`,
        503
      );
      return;
    }
    const publicKey = getVapidPublicKey();
    sendSuccess(res, 'VAPID public key retrieved', { publicKey, configured: true });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to get VAPID key', 500);
  }
};

// POST /api/notifications/push-subscribe - Register Web Push Subscription
export const subscribePush = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { endpoint, keys, userAgent } = req.body;

    if (!endpoint || !keys || !keys.p256dh || !keys.auth) {
      sendError(res, 'Invalid push subscription payload', 400);
      return;
    }

    // Upsert subscription for this endpoint
    const subscription = await PushSubscription.findOneAndUpdate(
      { endpoint },
      {
        user: userId,
        endpoint,
        keys: {
          p256dh: keys.p256dh,
          auth: keys.auth,
        },
        userAgent: userAgent || req.headers['user-agent'] || '',
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    sendSuccess(res, 'Push subscription registered successfully', {
      subscriptionId: subscription._id,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to register push subscription', 500);
  }
};

// POST /api/notifications/push-unsubscribe - Remove Web Push Subscription
export const unsubscribePush = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { endpoint } = req.body;
    if (!endpoint) {
      sendError(res, 'Endpoint is required', 400);
      return;
    }

    await PushSubscription.findOneAndDelete({ endpoint, user: req.user!._id });
    sendSuccess(res, 'Push subscription removed successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to remove push subscription', 500);
  }
};

// POST /api/notifications/test-push - Send a real test push notification and return exact delivery result
export const testPushNotification = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user!._id;
    const vapidStatus = getVapidConfigStatus();
    const {
      title = 'GoReflexa Notifications',
      message = 'Notifications are active on this device.',
    } = req.body || {};

    await dispatchNotification({
      userId,
      title,
      message,
      type: 'system',
      url: '/settings',
      skipPush: true,
    });

    const delivery = await sendPushToUserDetailed(userId, {
      title,
      body: message,
      tag: `goreflexa-test-push-${Date.now()}`,
      silent: false,
      data: {
        url: '/settings',
        type: 'system',
        notificationType: 'system',
        recipientId: userId.toString(),
      },
    });

    if (delivery.totalSuccess === 0) {
      const reason = !vapidStatus.configured
        ? vapidStatus.reason
        : delivery.webAttempted === 0 && delivery.nativeAttempted === 0
        ? 'No push subscription is registered for this account on this device.'
        : delivery.lastError ||
          'Push delivery did not succeed (subscription may be expired or blocked).';
      sendError(res, reason, 422);
      return;
    }

    sendSuccess(res, `Push notification delivered to ${delivery.totalSuccess} registered device(s).`, {
      verified: true,
      deliveredCount: delivery.totalSuccess,
      webAttempted: delivery.webAttempted,
      webDelivered: delivery.webDelivered,
      webExpiredRemoved: delivery.webExpiredRemoved,
      nativeDelivered: delivery.nativeDelivered,
      vapidConfigured: vapidStatus.configured,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to test push notification', 500);
  }
};

// POST /api/notifications/test-reminder - Manually trigger habit reminder check
export const triggerTestReminder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { minuteSlot = 0 } = req.body;
    const timeInfo = getTimeInfo('Asia/Kolkata');
    const count = await dispatchReminderNotifications(timeInfo.dateStr, Number(minuteSlot));
    sendSuccess(res, 'Reminder test executed', { dispatchedCount: count, dateStr: timeInfo.dateStr, minuteSlot });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to trigger test reminder', 500);
  }
};
