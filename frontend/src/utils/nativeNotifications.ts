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
export const CHANNEL_ID_CALLS = 'goreflexa_voice_calls_v3';
export const CHANNEL_ID_VIDEO_CALLS = 'goreflexa_video_calls_v3';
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

// Strictly TWO smart reminders per scheduled habit occurrence:
// 1) 1 hour (60 minutes) before the habit start time
// 2) 10 minutes before the habit start time
// Never sends every-10-minute spam or extra reminders.
export const REMINDER_OFFSETS_MINUTES = [60, 10] as const;

export interface ReminderSlot {
  slotIndex: number; // 0 (1 hour before) or 1 (10 minutes before)
  offsetMinutes: number; // 60 or 10
  reminderHour: number; // 0 to 23
  reminderMinute: number; // 0 to 59
  daysOffset: number; // 0 or -1 (when reminder crosses midnight into previous day)
  formattedReminderTime: string; // e.g. "4:00 PM"
  formattedStartTime: string; // e.g. "5:00 PM"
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
  // On GoReflexa Android native, GoReflexaFirebaseMessagingService.ensureChannels() owns all 6
  // official versioned notification channels. Avoid recreating duplicate channels from JS.
  const hasNativeAndroidBridge =
    typeof window !== 'undefined' && Boolean((window as any).GoReflexaNative);
  if (hasNativeAndroidBridge) {
    if (isNativeNotificationSupported()) {
      try {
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
      } catch (err: any) {
        console.warn('[GoReflexa Notifications] Action type setup warning:', err?.message || err);
      }
    }
    return;
  }

  // 1. Setup Local Notification Channels (fallback when native Android bridge is absent)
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
        lightColor: '#174F4B',
      });

      await LocalNotifications.createChannel({
        id: CHANNEL_ID_MESSAGES,
        name: 'GoReflexa Connect Messages',
        description: 'Instant notifications for new direct messages in GoReflexa Connect',
        importance: 5, // High importance
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#174F4B',
      });

      // Only create JS-side call channels when native GoReflexaFirebaseMessagingService bridge is absent;
      // on Android native, GoReflexaFirebaseMessagingService.ensureChannels() owns call channels with silent OS sound
      // so RingtonePlayerManager plays the user's chosen ringtone without double audio.
      const hasNativeCallChannels =
        typeof window !== 'undefined' && Boolean((window as any).GoReflexaNative);
      if (!hasNativeCallChannels) {
        await LocalNotifications.createChannel({
          id: CHANNEL_ID_CALLS,
          name: 'GoReflexa Voice Calls',
          description: 'Heads-up incoming voice call notifications with answer and decline actions',
          importance: 5, // Max importance
          visibility: 1,
          vibration: true,
          lights: true,
          lightColor: '#174F4B',
        });

        await LocalNotifications.createChannel({
          id: CHANNEL_ID_VIDEO_CALLS,
          name: 'GoReflexa Video Calls',
          description: 'Heads-up incoming video call notifications with answer and decline actions',
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
          lightColor: '#174F4B',
        });
      }

      await LocalNotifications.createChannel({
        id: CHANNEL_ID_MISSED_CALLS,
        name: 'GoReflexa Missed Calls',
        description: 'Alerts when a voice or video call was missed',
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#174F4B',
      });

      await LocalNotifications.createChannel({
        id: CHANNEL_ID_ALARMS,
        name: 'GoReflexa Habit Alarms',
        description: 'Loud scheduled habit alarms with Snooze and Dismiss controls',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#174F4B',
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
        lightColor: '#174F4B',
      });

      const hasNativeCallChannels =
        typeof window !== 'undefined' && Boolean((window as any).GoReflexaNative);
      if (!hasNativeCallChannels) {
        await PushNotifications.createChannel({
          id: CHANNEL_ID_CALLS,
          name: 'Voice Calls',
          description: 'Incoming voice call alerts with ringtone and answer/decline controls',
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
          lightColor: '#174F4B',
        });

        await PushNotifications.createChannel({
          id: CHANNEL_ID_VIDEO_CALLS,
          name: 'Video Calls',
          description: 'Incoming video call alerts with ringtone and answer/decline controls',
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
          lightColor: '#174F4B',
        });
      }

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
        lightColor: '#174F4B',
      });
      await PushNotifications.createChannel({
        id: CHANNEL_ID_ALARMS,
        name: 'Habit Alarms',
        description: 'Loud scheduled habit alarms with Snooze and Dismiss actions',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#174F4B',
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

  if (typeof window !== 'undefined') {
    const onNativeRotatedToken = async (evt: any) => {
      const token = evt?.detail?.token;
      if (typeof token !== 'string' || !token.trim()) return;
      await registerFcmTokenWithBackend(token.trim());
    };
    window.addEventListener('goreflexa_native_fcm_token', onNativeRotatedToken as EventListener);
  }

  // 1. FCM Device Token Registration
  PushNotifications.addListener('registration', async (token: Token) => {
    const masked = maskToken(token.value);
    console.log(`[NativePush] Native FCM registration event fired from Firebase SDK. Masked token: [${masked}]`);

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('goreflexa_fcm_token', token.value);
      } catch (e) {}
    }

    const sessionSig = (() => {
      try {
        const jwt = window.localStorage.getItem('token') || '';
        return `${jwt.slice(-12)}:${token.value}`;
      } catch {
        return token.value;
      }
    })();

    if (token.value === lastSyncedFcmToken) {
      console.log(`[NativePush] Token [${masked}] already synced this session; skipping duplicate POST.`);
      return;
    }
    try {
      const prevSig = window.sessionStorage.getItem('goreflexa_fcm_synced_sig');
      if (prevSig === sessionSig) {
        lastSyncedFcmToken = token.value;
        return;
      }
    } catch {}

    await registerFcmTokenWithBackend(token.value);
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
    } else if (notificationType === 'alarm' && data.alarmId) {
      const act = (action.actionId || '').toLowerCase();
      if (act === 'snooze' || act === 'dismiss') {
        navigateTo(`/habits?panel=alarms&alarmId=${data.alarmId}&alarmAction=${act}`);
      } else {
        navigateTo(`/habits?panel=alarms&alarmId=${data.alarmId}`);
      }
    } else if (notificationType === 'friend_request' || notificationType === 'friend_accepted') {
      navigateTo(data.url || '/friends?tab=received');
    } else if (notificationType === 'huddle_invite') {
      navigateTo(data.url || '/messages?tab=huddles');
    } else if (notificationType === 'missed_call') {
      navigateTo(data.url || '/messages?tab=calls');
    } else if (notificationType === 'habit_reminder' || notificationType === 'habit') {
      navigateTo(data.url || '/habits');
    } else if (data.action === 'proof_submission') {
      navigateTo(data.url || '/habits?openProof=true');
    } else if (typeof data.url === 'string' && data.url.startsWith('/')) {
      navigateTo(data.url);
    }
  }).catch((err) => console.error('[NativePush] Error adding pushNotificationActionPerformed listener:', err));
};

interface NativeBridgePermissionState {
  supported: boolean;
  sdkInt: number;
  granted: boolean;
  notificationsEnabled: boolean;
  status: 'granted' | 'denied' | 'prompt';
  hasPrompted: boolean;
  canRequest: boolean;
}

const readNativeBridgePermissionState = (): NativeBridgePermissionState | null => {
  if (typeof window === 'undefined') return null;
  const bridge = (window as any).GoReflexaNative;
  if (!bridge || typeof bridge.getNotificationPermissionState !== 'function') {
    return null;
  }
  try {
    const raw = bridge.getNotificationPermissionState();
    if (typeof raw === 'string' && raw.trim().startsWith('{')) {
      return JSON.parse(raw) as NativeBridgePermissionState;
    }
  } catch (err) {
    console.warn('[GoReflexa Notifications] Failed reading native permission state:', err);
  }
  return null;
};

/**
 * Requests Android 13+ POST_NOTIFICATIONS permission gracefully via the official native API.
 * - Never re-prompts if already granted.
 * - Never loops if permanently denied (returns false so UI can offer Android Settings).
 * - Preserves FCM token registration and notification channels when granted.
 */
export const requestNativeNotificationPermissions = async (router?: any): Promise<boolean> => {
  if (!isNativeNotificationSupported() && !isNativePushSupported()) {
    return false;
  }

  // Ensure listeners are attached first so no registration event is missed
  setupPushNotificationListeners(router);

  try {
    const nativeBridge = typeof window !== 'undefined' ? (window as any).GoReflexaNative : null;
    const bridgeState = readNativeBridgePermissionState();

    if (bridgeState) {
      if (bridgeState.granted) {
        await ensureNotificationChannel();
        if (isNativePushSupported()) {
          await initNativePush(router);
        }
        return true;
      }

      if (!bridgeState.canRequest) {
        // User permanently denied or Android < 13 notifications disabled in OS settings
        return false;
      }

      if (nativeBridge && typeof nativeBridge.requestNotificationPermission === 'function') {
        const resultPromise = new Promise<boolean>((resolve) => {
          let settled = false;
          const finish = (val: boolean) => {
            if (settled) return;
            settled = true;
            window.removeEventListener('goreflexa_native_notif_permission_changed', onChanged as EventListener);
            clearTimeout(timer);
            resolve(val);
          };
          const onChanged = (evt: CustomEvent) => {
            finish(Boolean(evt?.detail?.granted));
          };
          const timer = setTimeout(() => {
            const latest = readNativeBridgePermissionState();
            finish(Boolean(latest?.granted));
          }, 25000);
          window.addEventListener('goreflexa_native_notif_permission_changed', onChanged as EventListener);
        });

        const outcome = nativeBridge.requestNotificationPermission();
        if (outcome === 'granted') {
          await ensureNotificationChannel();
          if (isNativePushSupported()) {
            await initNativePush(router);
          }
          return true;
        }
        if (outcome === 'settings_required') {
          return false;
        }

        const granted = await resultPromise;
        if (granted) {
          await ensureNotificationChannel();
          if (isNativePushSupported()) {
            await initNativePush(router);
          }
        }
        return granted;
      }
    }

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
  hasPrompted?: boolean;
  sdkInt?: number;
}

/**
 * Returns detailed Android native notification permission breakdown from the real OS state.
 */
export const getDetailedNativePermissionStatus = async (): Promise<NativePermissionStatus> => {
  const bridgeState = readNativeBridgePermissionState();
  if (bridgeState) {
    return {
      isSupported: true,
      isGranted: Boolean(bridgeState.granted),
      status: bridgeState.status,
      canRequest: Boolean(bridgeState.canRequest),
      hasPrompted: Boolean(bridgeState.hasPrompted),
      sdkInt: bridgeState.sdkInt,
    };
  }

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
 * Safely opens official Android App Notification Settings (ACTION_APP_NOTIFICATION_SETTINGS)
 * via native bridge, with safe fallback for non-Android platforms.
 */
export const openDeviceNotificationSettings = (): void => {
  if (typeof window !== 'undefined') {
    try {
      const nativeBridge = (window as any).GoReflexaNative;
      if (nativeBridge && typeof nativeBridge.openNotificationSettings === 'function') {
        nativeBridge.openNotificationSettings();
        return;
      }
      window.open('app-settings:', '_system');
    } catch (e) {
      console.warn('Could not launch device notification settings:', e);
    }
  }
};

/**
 * Checks current notification permission status without triggering any permission dialog.
 */
export const checkNativeNotificationPermission = async (): Promise<boolean> => {
  const bridgeState = readNativeBridgePermissionState();
  if (bridgeState) {
    return Boolean(bridgeState.granted);
  }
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

let nativePushInitInFlight: Promise<boolean> | null = null;
let lastSyncedFcmToken: string | null = null;
const fcmSyncInFlight = new Map<string, Promise<boolean>>();

const registerFcmTokenWithBackend = async (rawToken: string): Promise<boolean> => {
  const token = rawToken.trim();
  if (!token) return false;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem('goreflexa_fcm_token', token);
    } catch {}
  }
  const jwtSuffix = (() => {
    try {
      return (typeof window !== 'undefined' && window.localStorage.getItem('token') || '').slice(-12);
    } catch {
      return '';
    }
  })();
  const sessionSig = `${jwtSuffix}:${token}`;
  if (token === lastSyncedFcmToken) {
    return true;
  }
  if (typeof window !== 'undefined') {
    try {
      if (window.sessionStorage.getItem('goreflexa_fcm_synced_sig') === sessionSig) {
        lastSyncedFcmToken = token;
        return true;
      }
    } catch {}
  }
  const existingFlight = fcmSyncInFlight.get(sessionSig);
  if (existingFlight) {
    return existingFlight;
  }
  const masked = maskToken(token);
  const p = (async () => {
    try {
      const res = await api.post('/notifications/register-token', {
        token,
        platform: 'android',
      });
      lastSyncedFcmToken = token;
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem('goreflexa_fcm_synced_sig', sessionSig);
        } catch {}
      }
      console.log(`[NativePush] Token synced with backend (HTTP ${res.status}). Token: [${masked}]`);
      return true;
    } catch (syncErr: any) {
      console.warn(
        `[NativePush] Token sync failed: HTTP ${syncErr.response?.status || 'Network Error'} - ${syncErr.response?.data?.message || syncErr.message}`
      );
      return false;
    } finally {
      fcmSyncInFlight.delete(sessionSig);
    }
  })();
  fcmSyncInFlight.set(sessionSig, p);
  return p;
};

export const syncPendingNativeFcmToken = async (): Promise<boolean> => {
  if (typeof window === 'undefined') return false;
  const bridge = (window as any).GoReflexaNative;
  let token = '';
  try {
    if (bridge && typeof bridge.consumePendingFcmToken === 'function') {
      token = bridge.consumePendingFcmToken() || '';
    }
    if (!token && bridge && typeof bridge.getLatestFcmToken === 'function') {
      token = bridge.getLatestFcmToken() || '';
    }
  } catch {}
  if (!token) {
    token = window.localStorage.getItem('goreflexa_fcm_token') || '';
  }
  if (!token) return false;
  return registerFcmTokenWithBackend(token);
};

/**
 * Initializes native Android FCM Push Notifications:
 * - Attaches listeners before calling register
 * - Checks POST_NOTIFICATIONS permission
 * - Configures versioned Android channels
 * - Calls PushNotifications.register() to fetch device token
 * - Syncs existing cached token with active user in MongoDB (deduplicated per session)
 */
export const initNativePush = async (router?: any): Promise<boolean> => {
  if (!isNativePushSupported()) return false;

  if (router) {
    globalPushRouter = router;
  }

  if (nativePushInitInFlight) {
    return nativePushInitInFlight;
  }

  nativePushInitInFlight = (async () => {
    try {
      // 1. Always ensure listeners are active
      setupPushNotificationListeners(router);

      // 2. Check current native permission status (prefer direct Android bridge to avoid missing-annotation edge cases)
      const bridgeState = readNativeBridgePermissionState();
      let receiveState: string = bridgeState ? bridgeState.status : 'denied';
      if (!bridgeState) {
        const permStatus = await PushNotifications.checkPermissions();
        receiveState = permStatus?.receive || 'denied';
      }
      console.log(`[NativePush] initNativePush checkPermissions: ${receiveState}`);

      if (receiveState === 'granted') {
        await ensureNotificationChannel();
        const bridge = typeof window !== 'undefined' ? (window as any).GoReflexaNative : null;
        if (bridge && typeof bridge.isFirebaseInitialized === 'function' && !bridge.isFirebaseInitialized()) {
          console.warn('[NativePush] Firebase is not initialized in this APK build (google-services.json missing); skipping FCM register.');
          return false;
        }
        await PushNotifications.register();
        console.log('[NativePush] PushNotifications.register() dispatched to native Android FCM bridge.');

        // 3. Sync any natively rotated or cached FCM token once per session
        await syncPendingNativeFcmToken();

        return true;
      }
      return false;
    } catch (err: any) {
      console.error('[NativePush] initNativePush error:', err.message || err);
      return false;
    } finally {
      nativePushInitInFlight = null;
    }
  })();

  return nativePushInitInFlight;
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
      lastSyncedFcmToken = null;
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
 * Computes strictly the 2 smart reminder slots for a habit starting at HH:mm:
 * - Slot 0: 1 hour (60 minutes) before start time
 * - Slot 1: 10 minutes before start time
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

    const bodyText =
      offset === 60
        ? `"${habitName}" starts in 1 hour at ${formattedStartTime}.`
        : `"${habitName}" starts in 10 minutes at ${formattedStartTime}.`;

    return {
      slotIndex,
      offsetMinutes: offset,
      reminderHour,
      reminderMinute,
      daysOffset,
      formattedReminderTime,
      formattedStartTime,
      title: `Habit Reminder: ${habitName}`,
      body: bodyText,
    };
  });
};

// Capacitor LocalNotifications weekday numbers: 1 = Sunday, 2 = Monday, ..., 7 = Saturday
const WEEKDAY_TO_CAPACITOR: Record<string, number> = {
  sun: 1,
  sunday: 1,
  mon: 2,
  monday: 2,
  tue: 3,
  tuesday: 3,
  wed: 4,
  wednesday: 4,
  thu: 5,
  thursday: 5,
  fri: 6,
  friday: 6,
  sat: 7,
  saturday: 7,
};

/**
 * Schedules strictly TWO native device reminders (1 hour before + 10 minutes before)
 * for an active daily, weekly, or monthly habit. Cancels any prior/legacy slots first
 * so rescheduling never produces duplicates.
 */
export const scheduleHabitReminder = async (habit: Habit): Promise<void> => {
  if (!isNativeNotificationSupported() || !habit || !habit._id || !habit.schedule?.startTime) {
    return;
  }

  // Always cancel prior/legacy slots before rescheduling so edits never leave stale notifications
  await cancelHabitReminders(habit._id);

  const { startTime, frequency, daysOfWeek, monthlyDates } = habit.schedule;
  const slots = computeReminderSlots(startTime, habit.name);
  if (slots.length === 0) return;

  const notificationsToSchedule: LocalNotificationSchema[] = [];

  for (const slot of slots) {
    const baseExtra = {
      habitId: habit._id,
      slotIndex: slot.slotIndex,
      offsetMinutes: slot.offsetMinutes,
      type: 'habit_reminder',
      url: '/habits',
    };

    if (frequency === 'daily') {
      const notifId = generateHabitNotificationId(habit._id, 0, slot.slotIndex);
      notificationsToSchedule.push({
        id: notifId,
        title: slot.title,
        body: slot.body,
        channelId: CHANNEL_ID,
        extra: baseExtra,
        schedule: {
          on: {
            hour: slot.reminderHour,
            minute: slot.reminderMinute,
          },
          repeats: true,
          allowWhileIdle: true,
        },
      });
    } else if (frequency === 'weekly') {
      const days = Array.isArray(daysOfWeek) && daysOfWeek.length > 0 ? daysOfWeek : ['Monday'];
      const seenWeekdays = new Set<number>();
      for (const rawDay of days) {
        const key = String(rawDay || '').trim().toLowerCase();
        const capDay = WEEKDAY_TO_CAPACITOR[key] || WEEKDAY_TO_CAPACITOR[key.slice(0, 3)];
        if (!capDay) continue;
        // Adjust weekday when reminder crosses midnight into previous day (e.g. 12:30 AM habit -> 11:30 PM prev day)
        const adjustedWeekday =
          slot.daysOffset === -1 ? (capDay === 1 ? 7 : capDay - 1) : capDay;
        if (seenWeekdays.has(adjustedWeekday)) continue;
        seenWeekdays.add(adjustedWeekday);

        const notifId = generateHabitNotificationId(habit._id, adjustedWeekday, slot.slotIndex);
        notificationsToSchedule.push({
          id: notifId,
          title: slot.title,
          body: slot.body,
          channelId: CHANNEL_ID,
          extra: baseExtra,
          schedule: {
            on: {
              weekday: adjustedWeekday,
              hour: slot.reminderHour,
              minute: slot.reminderMinute,
            },
            repeats: true,
            allowWhileIdle: true,
          },
        });
      }
    } else if (frequency === 'monthly') {
      const dates = Array.isArray(monthlyDates) && monthlyDates.length > 0 ? monthlyDates : [1];
      const seenDays = new Set<number>();
      for (const rawDate of dates) {
        const dayNum = Number(rawDate);
        if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) continue;
        const adjustedDay = slot.daysOffset === -1 ? (dayNum === 1 ? 28 : dayNum - 1) : dayNum;
        if (seenDays.has(adjustedDay)) continue;
        seenDays.add(adjustedDay);

        const notifId = generateHabitNotificationId(habit._id, 100 + adjustedDay, slot.slotIndex);
        notificationsToSchedule.push({
          id: notifId,
          title: slot.title,
          body: slot.body,
          channelId: CHANNEL_ID,
          extra: baseExtra,
          schedule: {
            on: {
              day: adjustedDay,
              hour: slot.reminderHour,
              minute: slot.reminderMinute,
            },
            repeats: true,
            allowWhileIdle: true,
          },
        });
      }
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
 * Cancels all scheduled reminder notifications (daily, weekly, monthly, and legacy 6-slot)
 * for a specific habit.
 */
export const cancelHabitReminders = async (habitId: string): Promise<void> => {
  if (!isNativeNotificationSupported() || !habitId) return;

  const idsToCancel: { id: number }[] = [];
  // Daily + legacy 6-slot cleanup (slots 0..5)
  for (let slotIndex = 0; slotIndex < 6; slotIndex++) {
    idsToCancel.push({ id: generateHabitNotificationId(habitId, 0, slotIndex) });
  }
  // Weekly slots (weekdays 1..7, slots 0..1)
  for (let weekday = 1; weekday <= 7; weekday++) {
    for (let slotIndex = 0; slotIndex < 2; slotIndex++) {
      idsToCancel.push({ id: generateHabitNotificationId(habitId, weekday, slotIndex) });
    }
  }
  // Monthly slots (days 1..31, slots 0..1)
  for (let day = 1; day <= 31; day++) {
    for (let slotIndex = 0; slotIndex < 2; slotIndex++) {
      idsToCancel.push({ id: generateHabitNotificationId(habitId, 100 + day, slotIndex) });
    }
  }

  try {
    await LocalNotifications.cancel({ notifications: idsToCancel });
  } catch (err) {
    console.warn('[GoReflexa Notifications] Cancel habit reminders error:', err);
  }
};

/**
 * Cancels any legacy daily proof window reminder so users only receive
 * the exact 2 smart reminders per scheduled habit (1 hour before & 10 minutes before).
 */
export const scheduleDailyProofReminder = async (): Promise<void> => {
  if (!isNativeNotificationSupported()) return;

  try {
    await LocalNotifications.cancel({
      notifications: [{ id: DAILY_PROOF_NOTIFICATION_ID }],
    });
  } catch (err) {
    console.warn('[GoReflexa Notifications] Cancel legacy daily proof reminder:', err);
  }
};

/**
 * Synchronizes all habit reminders for the active user.
 * Ensures strictly 2 reminders per active uncompleted habit (1 hour & 10 minutes before)
 * and cleans up reminders for completed, deleted, or archived habits.
 */
export const syncAllHabitReminders = async (habits: Habit[]): Promise<void> => {
  const nativeBridge = typeof window !== 'undefined' ? (window as any).GoReflexaNative : null;
  const timezone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    } catch {
      return 'Asia/Kolkata';
    }
  })();

  // Always prefer native Android AlarmManager exact scheduler when bridge supports it
  // so 1h & 10m reminders (e.g., 5:00 PM task -> 4:00 PM & 4:50 PM) fire reliably on locked/closed devices.
  let syncedViaNativeExactBridge = false;
  if (nativeBridge && typeof nativeBridge.syncHabitReminders === 'function') {
    try {
      const payload: Array<{
        id: string;
        habitId: string;
        title: string;
        body: string;
        hour: number;
        minute: number;
        timezone: string;
        frequency: string;
        daysOfWeek: string[];
        monthlyDates: number[];
        url: string;
      }> = [];

      for (const habit of habits || []) {
        if (
          !habit ||
          !habit._id ||
          !habit.schedule?.startTime ||
          habit.isActive === false ||
          habit.isCompletedToday ||
          habit.occurrenceStatus === 'approved' ||
          habit.occurrenceStatus === 'pending'
        ) {
          continue;
        }
        const slots = computeReminderSlots(habit.schedule.startTime, habit.name);
        for (const slot of slots) {
          payload.push({
            id: `${habit._id}_slot${slot.slotIndex}`,
            habitId: habit._id,
            title: slot.title,
            body: slot.body,
            hour: slot.reminderHour,
            minute: slot.reminderMinute,
            timezone,
            frequency: habit.schedule.frequency || 'daily',
            daysOfWeek: Array.isArray(habit.schedule.daysOfWeek) ? habit.schedule.daysOfWeek : [],
            monthlyDates: Array.isArray(habit.schedule.monthlyDates) ? habit.schedule.monthlyDates : [],
            url: '/habits',
          });
        }
      }

      const rawRes = nativeBridge.syncHabitReminders(JSON.stringify(payload));
      if (typeof rawRes === 'string' && rawRes.trim().startsWith('{')) {
        const parsed = JSON.parse(rawRes);
        if (parsed.ok) {
          syncedViaNativeExactBridge = true;
        }
      }
    } catch (err) {
      console.warn('[GoReflexa Notifications] Native exact habit reminder sync fallback:', err);
    }
  }

  if (!isNativeNotificationSupported()) return;

  try {
    await ensureNotificationChannel();
    // Ensure legacy generic proof-window broadcast reminder is cancelled
    await scheduleDailyProofReminder();

    const activeIds = new Set(
      (habits || [])
        .filter(
          (h) =>
            h &&
            h._id &&
            h.isActive !== false &&
            !h.isCompletedToday &&
            h.occurrenceStatus !== 'approved' &&
            h.occurrenceStatus !== 'pending'
        )
        .map((h) => h._id)
    );

    // If native exact AlarmManager scheduled all habit reminders, remove any Capacitor
    // LocalNotifications habit_reminder duplicates so each slot fires once.
    if (syncedViaNativeExactBridge) {
      try {
        const pending = await LocalNotifications.getPending();
        const capReminderIds = (pending?.notifications || [])
          .filter((n: any) => n?.extra?.type === 'habit_reminder')
          .map((n: any) => ({ id: n.id }));
        if (capReminderIds.length > 0) {
          await LocalNotifications.cancel({ notifications: capReminderIds }).catch(() => {});
        }
      } catch {}
      return;
    }

    // Cancel any orphaned local habit_reminder notifications for deleted/archived/completed habits
    try {
      const pending = await LocalNotifications.getPending();
      const staleIds = (pending?.notifications || [])
        .filter((n: any) => {
          if (n?.extra?.type !== 'habit_reminder') return false;
          const hid = n?.extra?.habitId;
          return !hid || !activeIds.has(hid);
        })
        .map((n: any) => ({ id: n.id }));
      if (staleIds.length > 0) {
        await LocalNotifications.cancel({ notifications: staleIds }).catch(() => {});
      }
    } catch {}

    for (const habit of habits || []) {
      if (habit && habit._id) {
        if (
          habit.isActive === false ||
          habit.isCompletedToday ||
          habit.occurrenceStatus === 'approved' ||
          habit.occurrenceStatus === 'pending'
        ) {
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
 * Attaches a listener for Local Notification tap events with exact navigation support
 * and clean listener teardown to prevent duplicate handlers or memory leaks.
 */
export const setupNotificationTapListener = (
  router: any,
  onOpenProofModal?: () => void
): (() => void) => {
  if (!isNativeNotificationSupported()) return () => {};

  let isSubscribed = true;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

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
    } else if (extra?.type === 'alarm' && extra?.alarmId) {
      const act = (notificationAction.actionId || '').toLowerCase();
      if (act === 'snooze' || act === 'dismiss') {
        router.push(`/habits?panel=alarms&alarmId=${extra.alarmId}&alarmAction=${act}`);
      } else {
        router.push(`/habits?panel=alarms&alarmId=${extra.alarmId}`);
      }
    } else if (extra?.type === 'habit_reminder') {
      router.push(extra?.url || '/habits');
    }
  })
    .then((handle) => {
      if (!isSubscribed) {
        handle.remove().catch(() => {});
      } else {
        listenerHandle = handle;
      }
    })
    .catch((err) => {
      console.warn('[GoReflexa Notifications] Listener setup error:', err);
    });

  return () => {
    isSubscribed = false;
    if (listenerHandle) {
      listenerHandle.remove().catch(() => {});
      listenerHandle = null;
    }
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
            ? `Incoming Group ${params.callType === 'video' ? 'Video' : 'Voice'} Call`
            : `Incoming ${params.callType === 'video' ? 'Video' : 'Voice'} Call`,
          body:
            params.callType === 'video'
              ? `${params.callerName} is starting a video call.`
              : `${params.callerName} is calling you.`,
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

export interface NativeHabitAlarmInput {
  alarmId: string;
  title: string;
  note?: string;
  sound?: string;
  customSoundUri?: string;
  customSoundName?: string;
  volume?: number;
  vibrate?: boolean;
  isEnabled?: boolean;
  repeatDays?: string[];
  time?: string;
  timezone?: string;
  scheduledAt: Date;
}

export interface NativeAlarmSyncResult {
  ok: boolean;
  scheduledCount: number;
  exactAlarmAllowed: boolean;
  usedNativeBridge: boolean;
  error?: string;
}

export interface NativeAlarmReadinessState {
  supported: boolean;
  sdkInt?: number;
  manufacturer?: string;
  model?: string;
  notificationsGranted: boolean;
  canScheduleExactAlarms: boolean;
  ignoringBatteryOptimizations: boolean;
  canUseFullScreenIntent: boolean;
}

export const getNativeAlarmReadiness = (): NativeAlarmReadinessState | null => {
  if (typeof window === 'undefined') return null;
  const bridge = (window as any).GoReflexaNative;
  if (!bridge || typeof bridge.getAlarmReadinessState !== 'function') return null;
  try {
    const raw = bridge.getAlarmReadinessState();
    if (typeof raw === 'string' && raw.trim().startsWith('{')) {
      return JSON.parse(raw) as NativeAlarmReadinessState;
    }
  } catch (err) {
    console.warn('[GoReflexa Notifications] getNativeAlarmReadiness error:', err);
  }
  return null;
};

export const openExactAlarmSettings = (): void => {
  if (typeof window === 'undefined') return;
  try {
    const bridge = (window as any).GoReflexaNative;
    if (bridge && typeof bridge.openExactAlarmSettings === 'function') {
      bridge.openExactAlarmSettings();
    }
  } catch (err) {
    console.warn('[GoReflexa Notifications] openExactAlarmSettings error:', err);
  }
};

export const openBatteryOptimizationSettings = (): void => {
  if (typeof window === 'undefined') return;
  try {
    const bridge = (window as any).GoReflexaNative;
    if (bridge && typeof bridge.openBatteryOptimizationSettings === 'function') {
      bridge.openBatteryOptimizationSettings();
    }
  } catch (err) {
    console.warn('[GoReflexa Notifications] openBatteryOptimizationSettings error:', err);
  }
};

export const openFullScreenIntentSettings = (): void => {
  if (typeof window === 'undefined') return;
  try {
    const bridge = (window as any).GoReflexaNative;
    if (bridge && typeof bridge.openFullScreenIntentSettings === 'function') {
      bridge.openFullScreenIntentSettings();
    } else if (bridge && typeof bridge.openNotificationSettings === 'function') {
      bridge.openNotificationSettings();
    }
  } catch (err) {
    console.warn('[GoReflexa Notifications] openFullScreenIntentSettings error:', err);
  }
};

export const openAppDetailsSettings = (): void => {
  if (typeof window === 'undefined') return;
  try {
    const bridge = (window as any).GoReflexaNative;
    if (bridge && typeof bridge.openAppDetailsSettings === 'function') {
      bridge.openAppDetailsSettings();
    } else if (bridge && typeof bridge.openNotificationSettings === 'function') {
      bridge.openNotificationSettings();
    }
  } catch (err) {
    console.warn('[GoReflexa Notifications] openAppDetailsSettings error:', err);
  }
};

export const isNativeCustomAudioSupported = (): boolean => {
  if (typeof window === 'undefined') return false;
  const bridge = (window as any).GoReflexaNative;
  return Boolean(bridge && typeof bridge.pickCustomAlarmAudio === 'function');
};

export const pickNativeCustomAlarmAudio = (): Promise<{
  uri: string;
  name: string;
  cancelled?: boolean;
  error?: string;
}> => {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve({ uri: '', name: '', error: 'Custom phone audio is only available in the Android app.' });
      return;
    }
    const bridge = (window as any).GoReflexaNative;
    if (!bridge || typeof bridge.pickCustomAlarmAudio !== 'function') {
      resolve({ uri: '', name: '', error: 'Custom phone audio selection is available in the GoReflexa Android app.' });
      return;
    }

    let settled = false;
    const finish = (result: { uri: string; name: string; cancelled?: boolean; error?: string }) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('goreflexa_custom_audio_picked', onPicked as EventListener);
      clearTimeout(timeout);
      resolve(result);
    };

    const onPicked = (evt: CustomEvent) => {
      const detail = evt?.detail || {};
      if (detail.error === 'cancelled') {
        finish({ uri: '', name: '', cancelled: true });
      } else if (detail.error) {
        finish({ uri: '', name: '', error: String(detail.error) });
      } else if (detail.uri) {
        finish({ uri: String(detail.uri), name: String(detail.name || 'Custom Audio') });
      } else {
        finish({ uri: '', name: '', cancelled: true });
      }
    };

    const timeout = setTimeout(() => {
      finish({ uri: '', name: '', cancelled: true });
    }, 120000);

    window.addEventListener('goreflexa_custom_audio_picked', onPicked as EventListener);
    try {
      bridge.pickCustomAlarmAudio();
    } catch {
      finish({ uri: '', name: '', error: 'Could not launch audio picker on this device.' });
    }
  });
};

export const verifyNativeCustomAudioUri = (customSoundUri?: string): boolean => {
  if (!customSoundUri || typeof window === 'undefined') return false;
  const bridge = (window as any).GoReflexaNative;
  if (!bridge || typeof bridge.verifyCustomAudioUri !== 'function') return true;
  try {
    return Boolean(bridge.verifyCustomAudioUri(customSoundUri));
  } catch {
    return false;
  }
};

export const previewNativeCustomAlarmAudio = (
  customSoundUri: string,
  volume = 1.0,
  vibrate = true
): { ok: boolean; usedFallback: boolean; message?: string } => {
  if (typeof window === 'undefined') {
    return { ok: false, usedFallback: true, message: 'Preview unavailable.' };
  }
  const bridge = (window as any).GoReflexaNative;
  if (!bridge || typeof bridge.previewCustomAlarmAudio !== 'function') {
    return { ok: false, usedFallback: true, message: 'Custom audio preview requires the Android app.' };
  }
  try {
    const raw = bridge.previewCustomAlarmAudio(customSoundUri, volume, vibrate);
    if (typeof raw === 'string' && raw.trim().startsWith('{')) {
      const parsed = JSON.parse(raw);
      return {
        ok: Boolean(parsed.ok),
        usedFallback: Boolean(parsed.usedFallback),
        message: parsed.message ? String(parsed.message) : undefined,
      };
    }
    return { ok: true, usedFallback: false };
  } catch {
    return {
      ok: false,
      usedFallback: true,
      message: 'Selected audio file is unavailable. Playing default GoReflexa alarm sound instead.',
    };
  }
};

export const stopNativeAlarmPreview = (): void => {
  if (typeof window === 'undefined') return;
  try {
    const bridge = (window as any).GoReflexaNative;
    if (bridge && typeof bridge.stopPreviewAlarmAudio === 'function') {
      bridge.stopPreviewAlarmAudio();
    }
  } catch {}
};

export const consumePendingNativeAlarmActions = (): Array<{
  alarmId: string;
  action: 'snooze' | 'dismiss';
  timestamp?: number;
}> => {
  if (typeof window === 'undefined') return [];
  try {
    const bridge = (window as any).GoReflexaNative;
    if (bridge && typeof bridge.consumePendingAlarmActions === 'function') {
      const raw = bridge.consumePendingAlarmActions();
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
};

export const stopNativeRingingAlarm = (alarmId?: string | null): void => {
  if (typeof window === 'undefined') return;
  try {
    const bridge = (window as any).GoReflexaNative;
    if (bridge && typeof bridge.stopRingingAlarm === 'function') {
      bridge.stopRingingAlarm(alarmId || '');
    }
  } catch {}
};

const alarmIdToNativeNotifId = (alarmId: string): number => {
  let hash = 0;
  for (let i = 0; i < alarmId.length; i++) {
    hash = (hash << 5) - hash + alarmId.charCodeAt(i);
    hash |= 0;
  }
  return 700000 + (Math.abs(hash) % 200000);
};

export const scheduleNativeHabitAlarm = async (params: NativeHabitAlarmInput): Promise<void> => {
  const scheduledMs = params.scheduledAt instanceof Date ? params.scheduledAt.getTime() : NaN;
  if (!params.alarmId || Number.isNaN(scheduledMs)) return;

  // Prefer native Android AlarmManager.setAlarmClock() bridge (Doze-exempt, lock-screen, reboot-safe)
  const bridge = typeof window !== 'undefined' ? (window as any).GoReflexaNative : null;
  if (bridge && typeof bridge.scheduleHabitAlarm === 'function') {
    try {
      bridge.scheduleHabitAlarm(
        JSON.stringify({
          id: params.alarmId,
          title: params.title,
          note: params.note || "It's time for your scheduled habit.",
          sound: params.sound || 'morning_horizon',
          customSoundUri: params.customSoundUri || '',
          customSoundName: params.customSoundName || '',
          volume: typeof params.volume === 'number' ? params.volume : 1.0,
          vibrate: params.vibrate !== false,
          isEnabled: params.isEnabled !== false,
          repeatDays: params.repeatDays || [],
          time: params.time || '',
          timezone: params.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
          scheduledAtMs: scheduledMs,
        })
      );
      return;
    } catch (err) {
      console.warn('[GoReflexa Notifications] Native bridge scheduleHabitAlarm error:', err);
    }
  }

  if (!isNativeNotificationSupported()) return;
  const numId = alarmIdToNativeNotifId(params.alarmId);
  const safeTone = (params.sound || 'morning_horizon').replace(/[^a-z0-9_]/gi, '').toLowerCase();
  const soundFile = safeTone.startsWith('tone_') ? `${safeTone}.wav` : `tone_${safeTone}.wav`;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: numId }] }).catch(() => {});
    await LocalNotifications.schedule({
      notifications: [
        {
          id: numId,
          title: `Habit Alarm: ${params.title}`,
          body: params.note || "It's time for your scheduled habit.",
          channelId: CHANNEL_ID_ALARMS,
          sound: soundFile,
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

/**
 * Synchronizes the complete list of user habit alarms with Android's native AlarmManager
 * (and LocalNotifications fallback) so every enabled future alarm fires accurately even when
 * the phone is locked, minimized, swiped away, or rebooted — with zero duplicates.
 */
export const syncNativeHabitAlarms = async (
  alarms: NativeHabitAlarmInput[]
): Promise<NativeAlarmSyncResult> => {
  const defaultTz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    } catch {
      return 'Asia/Kolkata';
    }
  })();

  const bridge = typeof window !== 'undefined' ? (window as any).GoReflexaNative : null;
  if (bridge && typeof bridge.syncHabitAlarms === 'function') {
    try {
      const payload = alarms
        .filter((a) => a && a.alarmId)
        .map((a) => ({
          id: a.alarmId,
          title: a.title,
          note: a.note || "It's time for your scheduled habit.",
          sound: a.sound || 'morning_horizon',
          customSoundUri: a.customSoundUri || '',
          customSoundName: a.customSoundName || '',
          volume: typeof a.volume === 'number' ? a.volume : 1.0,
          vibrate: a.vibrate !== false,
          isEnabled: a.isEnabled !== false,
          repeatDays: a.repeatDays || [],
          time: a.time || '',
          timezone: a.timezone || defaultTz,
          scheduledAtMs: a.scheduledAt instanceof Date ? a.scheduledAt.getTime() : 0,
        }));
      const rawResult = bridge.syncHabitAlarms(JSON.stringify(payload));
      if (typeof rawResult === 'string' && rawResult.trim().startsWith('{')) {
        const parsed = JSON.parse(rawResult);
        return {
          ok: Boolean(parsed.ok),
          scheduledCount: Number(parsed.scheduledCount) || 0,
          exactAlarmAllowed: Boolean(parsed.exactAlarmAllowed),
          usedNativeBridge: true,
          error: parsed.error ? String(parsed.error) : undefined,
        };
      }
      const readiness = getNativeAlarmReadiness();
      return {
        ok: true,
        scheduledCount: payload.filter((p) => p.isEnabled && p.scheduledAtMs > 0).length,
        exactAlarmAllowed: readiness ? readiness.canScheduleExactAlarms : true,
        usedNativeBridge: true,
      };
    } catch (err: any) {
      const msg = err?.message || 'Failed syncing alarms to Android AlarmManager';
      console.warn('[GoReflexa Notifications] Native bridge syncHabitAlarms error:', msg);
      return {
        ok: false,
        scheduledCount: 0,
        exactAlarmAllowed: false,
        usedNativeBridge: true,
        error: msg,
      };
    }
  }

  if (!isNativeNotificationSupported()) {
    return {
      ok: true,
      scheduledCount: 0,
      exactAlarmAllowed: true,
      usedNativeBridge: false,
    };
  }
  try {
    await ensureNotificationChannel();
    const pending = await LocalNotifications.getPending().catch(() => ({ notifications: [] }));
    const oldAlarmIds = (pending?.notifications || [])
      .filter((n: any) => n?.extra?.type === 'alarm')
      .map((n: any) => ({ id: n.id }));
    if (oldAlarmIds.length > 0) {
      await LocalNotifications.cancel({ notifications: oldAlarmIds }).catch(() => {});
    }

    const now = Date.now();
    let scheduledCount = 0;
    for (const alarm of alarms) {
      if (alarm.isEnabled === false) continue;
      const ms = alarm.scheduledAt instanceof Date ? alarm.scheduledAt.getTime() : NaN;
      if (Number.isNaN(ms) || ms <= now) continue;
      await scheduleNativeHabitAlarm(alarm);
      scheduledCount++;
    }
    return {
      ok: true,
      scheduledCount,
      exactAlarmAllowed: true,
      usedNativeBridge: false,
    };
  } catch (err: any) {
    const msg = err?.message || 'Failed scheduling local notifications';
    console.warn('[GoReflexa Notifications] syncNativeHabitAlarms fallback error:', msg);
    return {
      ok: false,
      scheduledCount: 0,
      exactAlarmAllowed: false,
      usedNativeBridge: false,
      error: msg,
    };
  }
};

export const cancelNativeHabitAlarm = async (alarmId?: string | null): Promise<void> => {
  if (!alarmId) return;
  stopNativeRingingAlarm(alarmId);
  const bridge = typeof window !== 'undefined' ? (window as any).GoReflexaNative : null;
  if (bridge && typeof bridge.cancelHabitAlarm === 'function') {
    try {
      bridge.cancelHabitAlarm(alarmId);
    } catch {}
  }
  if (!isNativeNotificationSupported()) return;
  const numId = alarmIdToNativeNotifId(alarmId);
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
          title: 'New Message',
          body: params.text
            ? `${params.senderName}: ${params.text}`
            : `You have a new message from ${params.senderName}.`,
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
