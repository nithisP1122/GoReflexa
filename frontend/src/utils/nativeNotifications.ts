import { Capacitor } from '@capacitor/core';
import {
  LocalNotifications,
  ScheduleOptions,
  LocalNotificationSchema,
} from '@capacitor/local-notifications';
import {
  PushNotifications,
  Token,
  PushNotificationSchema,
  ActionPerformed,
} from '@capacitor/push-notifications';
import api from '../services/api';
import { Habit } from '../types';

// Channel IDs for GoReflexa notification architecture
export const DAILY_PROOF_NOTIFICATION_ID = 888888;
export const CHANNEL_ID = 'goreflexa_reminders_v2';
export const CHANNEL_ID_ALARMS = 'goreflexa_alarms_v2';
export const CHANNEL_ID_MESSAGES = 'goreflexa_messages_v2';
export const CHANNEL_ID_CALLS = 'goreflexa_voice_calls_v2';
export const CHANNEL_ID_VIDEO_CALLS = 'goreflexa_video_calls_v2';
export const CHANNEL_ID_MISSED_CALLS = 'goreflexa_missed_calls_v2';

/**
 * Safely masks a token or sensitive identifier for diagnostic logging.
 * Never outputs full token strings.
 */
export const maskToken = (token?: string): string => {
  if (!token || typeof token !== 'string') return 'none';
  const clean = token.trim();
  if (clean.length <= 12) return '***';
  return `${clean.slice(0, 6)}...${clean.slice(-6)}`;
};

// Repeating 10-minute reminder offsets: exactly 1 hour before start time (60m)
// repeating every 10m (50m, 40m, 30m, 20m, 10m), stopping before start time (0m).
export const REMINDER_OFFSETS_MINUTES = [60, 50, 40, 30, 20, 10] as const;

export interface ReminderSlot {
  slotIndex: number; // 0 to 5
  offsetMinutes: number; // 60, 50, 40, 30, 20, 10
  reminderHour: number; // 0 to 23
  reminderMinute: number; // 0 to 59
  daysOffset: number; // 0 or -1 (when reminder crosses midnight into previous day)
  formattedReminderTime: string; // e.g. "7:00 PM"
  formattedStartTime: string; // e.g. "8:00 PM"
  title: string;
  body: string;
}

/**
 * Checks if the runtime environment supports Capacitor Local Notifications.
 * Safe to call on web, SSR, and Android native.
 */
export const isNativeNotificationSupported = (): boolean => {
  return (
    typeof window !== 'undefined' &&
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable('LocalNotifications')
  );
};

/**
 * Checks if the runtime environment supports Capacitor Native Push Notifications (FCM).
 */
export const isNativePushSupported = (): boolean => {
  return (
    typeof window !== 'undefined' &&
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable('PushNotifications')
  );
};

/**
 * Ensures the Android 8.0+ notification channels are registered with high priority,
 * system default sound, vibration, and brand styling for both Local and Push notifications.
 */
export const ensureNotificationChannel = async (): Promise<void> => {
  // 1. Setup Local Notification Channels
  if (isNativeNotificationSupported()) {
    try {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Habit & Proof Reminders',
        description: 'Notifications for GoReflexa daily proof window and repeating habit reminders',
        importance: 5, // High importance (heads-up banner + sound)
        visibility: 1, // Public on lockscreen
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });

      await LocalNotifications.createChannel({
        id: CHANNEL_ID_MESSAGES,
        name: 'GoReflexa Connect Messages',
        description: 'Instant notifications for new direct messages in GoReflexa Connect',
        importance: 5, // High importance
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });

      await LocalNotifications.createChannel({
        id: CHANNEL_ID_CALLS,
        name: 'GoReflexa Voice Calls',
        description: 'Heads-up incoming voice call notifications with answer and decline actions',
        importance: 5, // Max importance
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });

      await LocalNotifications.createChannel({
        id: CHANNEL_ID_VIDEO_CALLS,
        name: 'GoReflexa Video Calls',
        description: 'Heads-up incoming video call notifications with answer and decline actions',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });

      await LocalNotifications.createChannel({
        id: CHANNEL_ID_MISSED_CALLS,
        name: 'GoReflexa Missed Calls',
        description: 'Alerts when a voice or video call was missed',
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });

      await LocalNotifications.createChannel({
        id: CHANNEL_ID_ALARMS,
        name: 'GoReflexa Habit Alarms',
        description: 'Loud scheduled habit alarms with Snooze and Dismiss controls',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });

      // Register call and alarm action types for native Android notification buttons
      await LocalNotifications.registerActionTypes({
        types: [
          {
            id: 'CALL_ACTION',
            actions: [
              { id: 'ANSWER', title: 'Accept', foreground: true },
              { id: 'REJECT', title: 'Decline', destructive: true },
            ],
          },
          {
            id: 'ALARM_ACTION',
            actions: [
              { id: 'SNOOZE', title: 'Snooze 5m' },
              { id: 'DISMISS', title: 'Dismiss', destructive: true },
            ],
          },
        ],
      });
      console.log('[GoReflexa Notifications] Local notification channels configured.');
    } catch (err: any) {
      console.warn('[GoReflexa Notifications] Local channel setup warning:', err.message || err);
    }
  }

  // 2. Setup Native Push Notification Channels (FCM)
  if (isNativePushSupported()) {
    try {
      await PushNotifications.createChannel({
        id: CHANNEL_ID_MESSAGES,
        name: 'Messages',
        description: 'Instant notifications for incoming direct messages with sound and preview',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });

      await PushNotifications.createChannel({
        id: CHANNEL_ID_CALLS,
        name: 'Voice Calls',
        description: 'Incoming voice call alerts with ringtone and answer/decline controls',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });

      await PushNotifications.createChannel({
        id: CHANNEL_ID_VIDEO_CALLS,
        name: 'Video Calls',
        description: 'Incoming video call alerts with ringtone and answer/decline controls',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });

      await PushNotifications.createChannel({
        id: CHANNEL_ID_MISSED_CALLS,
        name: 'Missed Calls',
        description: 'Alerts for missed audio and video calls',
        importance: 4,
        visibility: 1,
        vibration: true,
      });

      await PushNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Habit Reminders',
        description: 'Reminders for habit start times and daily proof submission',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });
      await PushNotifications.createChannel({
        id: CHANNEL_ID_ALARMS,
        name: 'Habit Alarms',
        description: 'Loud scheduled habit alarms with Snooze and Dismiss actions',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#A63D46',
      });
      console.log('[GoReflexa Notifications] Push notification channels configured.');
    } catch (err: any) {
      console.warn('[GoReflexa Notifications] Push channel setup warning:', err.message || err);
    }
  }
};

/**
 * Global router reference and listener registration tracker to prevent duplicate listeners.
 */
let isPushListenersAttached = false;
let globalPushRouter: any = null;

/**
 * Attaches native push notification listeners for FCM token registration,
 * foreground delivery, and exact-chat navigation on tap.
 * Safe to call with or without a router.
 */
export const setupPushNotificationListeners = (router?: any): void => {
  if (!isNativePushSupported()) return;

  if (router) {
    globalPushRouter = router;
  }

  if (isPushListenersAttached) {
    return;
  }

  isPushListenersAttached = true;
  console.log('[NativePush] Attaching native FCM push notification listeners...');

  // 1. FCM Device Token Registration
  PushNotifications.addListener('registration', async (token: Token) => {
    const masked = maskToken(token.value);
    console.log(`[NativePush] Native FCM registration event fired from Firebase SDK. Masked token: [${masked}]`);

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('goreflexa_fcm_token', token.value);
      } catch (e) {}
    }

    try {
      const res = await api.post('/notifications/register-token', {
        token: token.value,
        platform: 'android',
      });
      console.log(`[NativePush] Device token successfully registered with backend (HTTP ${res.status}). Token: [${masked}]`);
    } catch (err: any) {
      console.error(
        `[NativePush] FAILED to register device token with backend: HTTP ${err.response?.status || 'Network Error'} - ${err.response?.data?.message || err.message}`
      );
    }
  }).catch((err) => console.error('[NativePush] Error adding registration listener:', err));

  // 2. Registration Error
  PushNotifications.addListener('registrationError', (error: any) => {
    console.error('[NativePush] Native FCM Registration Error:', error.error || error.message || JSON.stringify(error));
  }).catch((err) => console.error('[NativePush] Error adding registrationError listener:', err));

  // 3. Foreground Push Received
  PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
    console.log(`[NativePush] Foreground push notification received: id="${notification.id}", title="${notification.title}"`);
  }).catch((err) => console.error('[NativePush] Error adding pushNotificationReceived listener:', err));

  // 4. Exact Notification Tap Navigation
  PushNotifications.addListener('pushNotificationActionPerformed', (action: ActionPerformed) => {
    console.log(`[NativePush] Notification tapped: actionId="${action.actionId}", title="${action.notification?.title}"`);

    const data = action.notification?.data || {};
    const notificationType = data.notificationType || data.type;
    const conversationId = data.conversationId;
    const messageId = data.messageId;
    const callId = data.callId;

    const navigateTo = (targetUrl: string) => {
      if (globalPushRouter && typeof globalPushRouter.push === 'function') {
        globalPushRouter.push(targetUrl);
      } else if (typeof window !== 'undefined') {
        window.location.href = targetUrl;
      }
    };

    if (notificationType === 'incoming_call' || notificationType === 'voice_call' || notificationType === 'video_call') {
      const isGroup = data.isGroupCall === 'true' || Boolean(data.roomId);
      const roomId = data.roomId || callId;
      if (action.actionId === 'reject' || action.actionId === 'REJECT') {
        if (isGroup && roomId) {
          api.post(`/calls/group/${roomId}/decline`, {}).catch(() => {});
        } else if (callId) {
          api.post('/calls/reject', { callId, reason: 'declined' }).catch(() => {});
        }
        cancelNativeCallNotification(roomId || callId).catch(() => {});
      } else if (isGroup && roomId) {
        navigateTo(`/messages?groupRoomId=${roomId}&action=join`);
      } else {
        navigateTo(`/messages?callId=${callId}&action=answer`);
      }
    } else if (notificationType === 'message' || conversationId) {
      if (typeof window !== 'undefined') {
        if (conversationId) window.sessionStorage.setItem('goreflexa_pending_conversation', conversationId);
        if (messageId) window.sessionStorage.setItem('goreflexa_pending_message', messageId);
      }
      const targetUrl = conversationId
        ? `/messages?conversationId=${conversationId}&messageId=${messageId || ''}`
        : `/messages`;
      navigateTo(targetUrl);
    } else if (notificationType === 'habit_reminder' || data.action === 'proof_submission') {
      navigateTo('/habits?openProof=true');
    }
  }).catch((err) => console.error('[NativePush] Error adding pushNotificationActionPerformed listener:', err));
};

/**
 * Requests Android 13+ POST_NOTIFICATIONS permission gracefully.
 */
export const requestNativeNotificationPermissions = async (router?: any): Promise<boolean> => {
  if (!isNativeNotificationSupported() && !isNativePushSupported()) {
    return false;
  }

  // Ensure listeners are attached first so no registration event is missed
  setupPushNotificationListeners(router);

  try {
    let granted = false;

    if (isNativePushSupported()) {
      let pushPerm = await PushNotifications.checkPermissions();
      if (pushPerm.receive !== 'granted') {
        pushPerm = await PushNotifications.requestPermissions();
      }
      console.log(`[NativePush] requestPermissions result: ${pushPerm.receive}`);
      granted = pushPerm.receive === 'granted';
    } else if (isNativeNotificationSupported()) {
      let localPerm = await LocalNotifications.checkPermissions();
      if (localPerm.display !== 'granted') {
        localPerm = await LocalNotifications.requestPermissions();
      }
      granted = localPerm.display === 'granted';
    }

    if (granted) {
      await ensureNotificationChannel();
      if (isNativePushSupported()) {
        await initNativePush(router);
      }
      return true;
    }
    return false;
  } catch (err) {
    console.error('[GoReflexa Notifications] Permission request error:', err);
    return false;
  }
};

export interface NativePermissionStatus {
  isSupported: boolean;
  isGranted: boolean;
  status: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
  canRequest: boolean;
}

/**
 * Returns detailed Android native notification permission breakdown.
 */
export const getDetailedNativePermissionStatus = async (): Promise<NativePermissionStatus> => {
  if (!isNativeNotificationSupported() && !isNativePushSupported()) {
    return { isSupported: false, isGranted: false, status: 'denied', canRequest: false };
  }
  try {
    if (isNativePushSupported()) {
      const status = await PushNotifications.checkPermissions();
      const isGranted = status.receive === 'granted';
      return {
        isSupported: true,
        isGranted,
        status: status.receive as any,
        canRequest: status.receive !== 'denied' && !isGranted,
      };
    }
    const status = await LocalNotifications.checkPermissions();
    const isGranted = status.display === 'granted';
    return {
      isSupported: true,
      isGranted,
      status: status.display as any,
      canRequest: status.display !== 'denied' && !isGranted,
    };
  } catch (err) {
    return { isSupported: true, isGranted: false, status: 'denied', canRequest: false };
  }
};

/**
 * Safely opens Android application settings so user can toggle notification permissions.
 */
export const openDeviceNotificationSettings = (): void => {
  if (typeof window !== 'undefined') {
    try {
      window.open('app-settings:', '_system');
    } catch (e) {
      console.warn('Could not launch app-settings:', e);
    }
  }
};

/**
 * Checks current notification permission status.
 */
export const checkNativeNotificationPermission = async (): Promise<boolean> => {
  if (!isNativeNotificationSupported() && !isNativePushSupported()) return false;
  try {
    if (isNativePushSupported()) {
      const status = await PushNotifications.checkPermissions();
      return status.receive === 'granted';
    }
    const status = await LocalNotifications.checkPermissions();
    return status.display === 'granted';
  } catch (err) {
    return false;
  }
};

/**
 * Initializes native Android FCM Push Notifications:
 * - Attaches listeners before calling register
 * - Checks POST_NOTIFICATIONS permission
 * - Configures versioned Android channels
 * - Calls PushNotifications.register() to fetch device token
 * - Syncs existing cached token with active user in MongoDB
 */
export const initNativePush = async (router?: any): Promise<boolean> => {
  if (!isNativePushSupported()) return false;

  try {
    // 1. Always ensure listeners are active
    setupPushNotificationListeners(router);

    // 2. Check current native permission status
    const permStatus = await PushNotifications.checkPermissions();
    console.log(`[NativePush] initNativePush checkPermissions: ${permStatus.receive}`);

    if (permStatus.receive === 'granted') {
      await ensureNotificationChannel();
      await PushNotifications.register();
      console.log('[NativePush] PushNotifications.register() dispatched to native Android FCM bridge.');

      // 3. Sync existing cached token to ensure current authenticated user is linked in MongoDB
      if (typeof window !== 'undefined') {
        const cachedToken = window.localStorage.getItem('goreflexa_fcm_token');
        if (cachedToken) {
          const masked = maskToken(cachedToken);
          console.log(`[NativePush] Syncing cached token [${masked}] with active user...`);
          try {
            const res = await api.post('/notifications/register-token', {
              token: cachedToken,
              platform: 'android',
            });
            console.log(`[NativePush] Cached token successfully synced with backend (HTTP ${res.status}). Token: [${masked}]`);
          } catch (syncErr: any) {
            console.warn(
              `[NativePush] Cached token sync failed: HTTP ${syncErr.response?.status || 'Network Error'} - ${syncErr.response?.data?.message || syncErr.message}`
            );
          }
        }
      }

      return true;
    }
    return false;
  } catch (err: any) {
    console.error('[NativePush] initNativePush error:', err.message || err);
    return false;
  }
};

/**
 * Unregisters the native device token from the backend upon user logout.
 */
export const unregisterNativePush = async (): Promise<void> => {
  if (typeof window === 'undefined') return;
  const token = window.localStorage.getItem('goreflexa_fcm_token');
  if (token) {
    const masked = maskToken(token);
    try {
      console.log(`[NativePush] Unregistering device token [${masked}] on logout...`);
      await api.post('/notifications/unregister-token', { token });
      window.localStorage.removeItem('goreflexa_fcm_token');
      console.log(`[NativePush] Device token [${masked}] successfully unregistered from backend.`);
    } catch (e: any) {
      console.warn(`[NativePush] Unregister token error: ${e.response?.status || e.message}`);
    }
  }
};

/**
 * Generates a collision-resistant 32-bit integer notification ID from habit ID,
 * occurrence index (day of week/month), and reminder slot index (0..5).
 */
export const generateHabitNotificationId = (
  habitId: string,
  occurrenceIndex: number = 0,
  slotIndex: number = 0
): number => {
  let hash = 0;
  const combined = `${habitId}_o${occurrenceIndex}_s${slotIndex}`;
  for (let i = 0; i < combined.length; i++) {
    hash = (hash << 5) - hash + combined.charCodeAt(i);
    hash |= 0;
  }
  return (Math.abs(hash) % 1900000000) + 10000;
};

// Legacy compatibility alias
export const habitIdToNotificationId = (habitId: string, subIndex: number = 0): number =>
  generateHabitNotificationId(habitId, 0, subIndex);

/**
 * Formats a 24-hour HH:mm time string into human-friendly 12-hour format.
 * (e.g. "20:00" -> "8:00 PM", "09:05" -> "9:05 AM")
 */
export const formatTime12h = (timeStr: string): string => {
  if (!timeStr || !timeStr.includes(':')) return timeStr || '';
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const displayH = h % 12 === 0 ? 12 : h % 12;
  const displayM = m < 10 ? `0${m}` : `${m}`;
  return `${displayH}:${displayM} ${period}`;
};

/**
 * Computes the 6 reminder slots for a habit starting at HH:mm.
 */
export const computeReminderSlots = (startTime: string, habitName: string): ReminderSlot[] => {
  if (!startTime || !startTime.includes(':')) return [];
  const [hStr, mStr] = startTime.split(':');
  const startH = parseInt(hStr, 10);
  const startM = parseInt(mStr, 10);
  if (isNaN(startH) || isNaN(startM)) return [];

  const startTotalMinutes = startH * 60 + startM;
  const formattedStartTime = formatTime12h(startTime);

  return REMINDER_OFFSETS_MINUTES.map((offset, slotIndex) => {
    let reminderTotalMinutes = startTotalMinutes - offset;
    let daysOffset = 0;

    if (reminderTotalMinutes < 0) {
      reminderTotalMinutes += 24 * 60;
      daysOffset = -1;
    }

    const reminderHour = Math.floor(reminderTotalMinutes / 60) % 24;
    const reminderMinute = reminderTotalMinutes % 60;
    const reminderTimeStr = `${reminderHour.toString().padStart(2, '0')}:${reminderMinute.toString().padStart(2, '0')}`;
    const formattedReminderTime = formatTime12h(reminderTimeStr);

    let bodyText: string;
    if (offset === 60) {
      bodyText = `Your habit starts in 1 hour at ${formattedStartTime}. Prepare yourself!`;
    } else {
      bodyText = `Reminder: Starting in ${offset} minutes (${formattedStartTime}).`;
    }

    return {
      slotIndex,
      offsetMinutes: offset,
      reminderHour,
      reminderMinute,
      daysOffset,
      formattedReminderTime,
      formattedStartTime,
      title: `Upcoming Habit: ${habitName}`,
      body: bodyText,
    };
  });
};

/**
 * Schedules all 6 repeating 10-minute reminders for an active habit.
 */
export const scheduleHabitReminder = async (habit: Habit): Promise<void> => {
  if (!isNativeNotificationSupported() || !habit || !habit._id || !habit.schedule?.startTime) {
    return;
  }

  const { startTime, frequency } = habit.schedule;
  const slots = computeReminderSlots(startTime, habit.name);
  if (slots.length === 0) return;

  const notificationsToSchedule: LocalNotificationSchema[] = [];

  for (const slot of slots) {
    if (frequency === 'daily') {
      const notifId = generateHabitNotificationId(habit._id, 0, slot.slotIndex);
      notificationsToSchedule.push({
        id: notifId,
        title: slot.title,
        body: slot.body,
        channelId: CHANNEL_ID,
        extra: {
          habitId: habit._id,
          slotIndex: slot.slotIndex,
          offsetMinutes: slot.offsetMinutes,
          type: 'habit_reminder',
        },
        schedule: {
          on: {
            hour: slot.reminderHour,
            minute: slot.reminderMinute,
          },
          repeats: true,
          allowWhileIdle: true,
        },
      });
    }
  }

  if (notificationsToSchedule.length > 0) {
    try {
      await LocalNotifications.schedule({
        notifications: notificationsToSchedule,
      });
    } catch (err) {
      console.warn('[GoReflexa Notifications] Schedule habit reminders error:', err);
    }
  }
};

/**
 * Cancels all scheduled reminder notifications for a specific habit.
 */
export const cancelHabitReminders = async (habitId: string): Promise<void> => {
  if (!isNativeNotificationSupported() || !habitId) return;

  const idsToCancel: { id: number }[] = [];
  for (let slotIndex = 0; slotIndex < 6; slotIndex++) {
    idsToCancel.push({ id: generateHabitNotificationId(habitId, 0, slotIndex) });
  }

  try {
    await LocalNotifications.cancel({ notifications: idsToCancel });
  } catch (err) {
    console.warn('[GoReflexa Notifications] Cancel habit reminders error:', err);
  }
};

/**
 * Schedules the recurring 6:00 PM daily proof window reminder.
 */
export const scheduleDailyProofReminder = async (): Promise<void> => {
  if (!isNativeNotificationSupported()) return;

  try {
    await LocalNotifications.cancel({
      notifications: [{ id: DAILY_PROOF_NOTIFICATION_ID }],
    });

    await LocalNotifications.schedule({
      notifications: [
        {
          id: DAILY_PROOF_NOTIFICATION_ID,
          title: 'Daily Proof Submission Window is Open!',
          body: 'Submit your daily habit proofs before 11:59 PM to protect your streak!',
          channelId: CHANNEL_ID,
          extra: { action: 'proof_submission', type: 'proof_window' },
          schedule: {
            on: {
              hour: 18,
              minute: 0,
            },
            repeats: true,
            allowWhileIdle: true,
          },
        },
      ],
    });
  } catch (err) {
    console.warn('[GoReflexa Notifications] Schedule daily proof reminder:', err);
  }
};

/**
 * Synchronizes all habit reminders for the active user.
 */
export const syncAllHabitReminders = async (habits: Habit[]): Promise<void> => {
  if (!isNativeNotificationSupported() || !habits || habits.length === 0) return;

  try {
    await ensureNotificationChannel();
    await scheduleDailyProofReminder();

    for (const habit of habits) {
      if (habit && habit._id) {
        if (habit.isActive === false || habit.isCompletedToday || habit.occurrenceStatus === 'approved') {
          await cancelHabitReminders(habit._id);
        } else {
          await scheduleHabitReminder(habit);
        }
      }
    }
  } catch (err) {
    console.warn('[GoReflexa Notifications] Sync habit reminders:', err);
  }
};

/**
 * Attaches a listener for Local Notification tap events with exact navigation support.
 */
export const setupNotificationTapListener = (
  router: any,
  onOpenProofModal?: () => void
): (() => void) => {
  if (!isNativeNotificationSupported()) return () => {};

  let isSubscribed = true;

  LocalNotifications.addListener('localNotificationActionPerformed', (notificationAction) => {
    if (!isSubscribed) return;
    const extra = notificationAction.notification?.extra;

    if (extra?.type === 'incoming_call') {
      const isGroup = extra?.isGroupCall === true || extra?.isGroupCall === 'true' || Boolean(extra?.roomId);
      const roomId = extra?.roomId || extra?.callId;
      if (notificationAction.actionId === 'REJECT') {
        if (isGroup && roomId) {
          api.post(`/calls/group/${roomId}/decline`, {}).catch(() => {});
        } else if (extra?.callId) {
          api.post('/calls/reject', { callId: extra.callId, reason: 'declined' }).catch(() => {});
        }
        cancelNativeCallNotification(roomId || extra?.callId).catch(() => {});
      } else if (isGroup && roomId) {
        router.push(`/messages?groupRoomId=${roomId}&action=join`);
      } else {
        router.push(`/messages?callId=${extra.callId}&action=answer`);
      }
    } else if (extra?.type === 'message' || extra?.conversationId) {
      const convId = extra?.conversationId;
      const msgId = extra?.messageId;
      if (convId) {
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem('goreflexa_pending_conversation', convId);
          if (msgId) window.sessionStorage.setItem('goreflexa_pending_message', msgId);
        }
        router.push(`/messages?conversationId=${convId}&messageId=${msgId || ''}`);
      } else if (extra?.senderId) {
        router.push(`/messages?user=${extra.senderId}`);
      }
    } else if (extra?.action === 'proof_submission') {
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('goreflexa_auto_open_proof', 'true');
      }
      router.push('/habits?openProof=true');
      if (onOpenProofModal) {
        onOpenProofModal();
      }
    } else if (extra?.type === 'habit_reminder') {
      router.push('/habits');
    }
  }).catch((err) => {
    console.warn('[GoReflexa Notifications] Listener setup error:', err);
  });

  return () => {
    isSubscribed = false;
  };
};

/**
 * Native Android incoming call notification banner with Answer & Reject actions
 */
export const scheduleNativeCallNotification = async (params: {
  callId: string;
  callerName: string;
  callType: 'voice' | 'video';
  callerAvatar?: string;
  isGroupCall?: boolean;
  roomId?: string;
}): Promise<void> => {
  if (!isNativeNotificationSupported()) return;
  const numId = Math.abs(parseInt((params.roomId || params.callId).slice(-6), 16) || 999000);
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: numId,
          title: params.isGroupCall
            ? `Incoming Group ${params.callType === 'video' ? 'Video' : 'Audio'} Call`
            : `Incoming ${params.callType === 'video' ? 'Video' : 'Voice'} Call`,
          body: `${params.callerName} is calling you...`,
          channelId: params.callType === 'video' ? CHANNEL_ID_VIDEO_CALLS : CHANNEL_ID_CALLS,
          actionTypeId: 'CALL_ACTION',
          ongoing: true,
          autoCancel: false,
          extra: {
            callId: params.callId,
            roomId: params.roomId || '',
            isGroupCall: Boolean(params.isGroupCall),
            callType: params.callType,
            callerName: params.callerName,
            callerAvatar: params.callerAvatar || '',
            type: 'incoming_call',
          },
          schedule: { at: new Date(Date.now() + 50) },
        },
      ],
    });
  } catch (err) {
    console.warn('[GoReflexa Notifications] scheduleNativeCallNotification:', err);
  }
};

/**
 * Dismisses any active native Android call notification once answered, declined, ended, or timed out.
 */
export const cancelNativeCallNotification = async (callOrRoomId?: string | null): Promise<void> => {
  if (!callOrRoomId) return;
  const numId = Math.abs(parseInt(callOrRoomId.slice(-6), 16) || 999000);
  if (isNativeNotificationSupported()) {
    try {
      await LocalNotifications.cancel({ notifications: [{ id: numId }] });
      await LocalNotifications.removeDeliveredNotifications({
        notifications: [{ id: numId, title: '', body: '' }],
      }).catch(() => {});
    } catch {}
  }
  if (isNativePushSupported()) {
    try {
      const delivered = await PushNotifications.getDeliveredNotifications();
      const matching = (delivered?.notifications || []).filter(
        (n) => n.data?.callId === callOrRoomId || n.data?.roomId === callOrRoomId
      );
      if (matching.length > 0) {
        await PushNotifications.removeDeliveredNotifications({ notifications: matching });
      }
    } catch {}
  }
};

export const scheduleNativeHabitAlarm = async (params: {
  alarmId: string;
  title: string;
  note?: string;
  sound?: string;
  scheduledAt: Date;
}): Promise<void> => {
  if (!isNativeNotificationSupported()) return;
  const numId = Math.abs(parseInt(params.alarmId.slice(-6), 16) || 777000);
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: numId,
          title: `Alarm: ${params.title}`,
          body: params.note || 'Your scheduled GoReflexa habit alarm is ringing.',
          channelId: CHANNEL_ID_ALARMS,
          actionTypeId: 'ALARM_ACTION',
          ongoing: true,
          autoCancel: false,
          extra: {
            alarmId: params.alarmId,
            sound: params.sound || 'morning_horizon',
            type: 'alarm',
          },
          schedule: { at: params.scheduledAt, allowWhileIdle: true },
        },
      ],
    });
  } catch (err) {
    console.warn('[GoReflexa Notifications] scheduleNativeHabitAlarm:', err);
  }
};

export const cancelNativeHabitAlarm = async (alarmId?: string | null): Promise<void> => {
  if (!alarmId || !isNativeNotificationSupported()) return;
  const numId = Math.abs(parseInt(alarmId.slice(-6), 16) || 777000);
  try {
    await LocalNotifications.cancel({ notifications: [{ id: numId }] });
    await LocalNotifications.removeDeliveredNotifications({
      notifications: [{ id: numId, title: '', body: '' }],
    }).catch(() => {});
  } catch {}
};

/**
 * Native Android instant message notification banner
 */
export const scheduleNativeMessageNotification = async (params: {
  conversationId: string;
  messageId?: string;
  senderId: string;
  senderName: string;
  text: string;
}): Promise<void> => {
  if (!isNativeNotificationSupported()) return;
  const numId = Math.abs(parseInt(params.conversationId.slice(-6), 16) || 888000);
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: numId,
          title: params.senderName,
          body: params.text,
          channelId: CHANNEL_ID_MESSAGES,
          extra: {
            conversationId: params.conversationId,
            messageId: params.messageId || '',
            senderId: params.senderId,
            type: 'message',
          },
          schedule: { at: new Date(Date.now() + 50) },
        },
      ],
    });
  } catch (err) {
    console.warn('[GoReflexa Notifications] scheduleNativeMessageNotification:', err);
  }
};
