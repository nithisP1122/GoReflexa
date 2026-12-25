import crypto from 'crypto';
import mongoose from 'mongoose';
import { PushSubscription } from '../models/PushSubscription';
import { sendNativePush, NativePushPayload, maskToken } from './firebaseAdmin';

function getRawVapidEnv() {
  return {
    publicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
    privateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
    subject: (process.env.VAPID_SUBJECT || 'mailto:support@goreflexa.com').trim(),
  };
}

function decodeBase64Url(val: string): Buffer | null {
  if (!val || /^(your_|placeholder|changeme|example)/i.test(val)) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(val)) return null;
  try {
    return Buffer.from(val, 'base64url');
  } catch {
    return null;
  }
}

export interface VapidConfigStatus {
  configured: boolean;
  publicValid: boolean;
  privateValid: boolean;
  keyPairMatch: boolean;
  publicKeyLength: number;
  publicKeyBytes: number;
  privateKeyBytes: number;
  subject: string;
  reason: string;
}

export const getVapidConfigStatus = (): VapidConfigStatus => {
  const { publicKey, privateKey, subject } = getRawVapidEnv();
  const pubBuf = decodeBase64Url(publicKey);
  const privBuf = decodeBase64Url(privateKey);

  const publicValid = Boolean(pubBuf && pubBuf.length === 65 && pubBuf[0] === 0x04);
  const privateValid = Boolean(privBuf && privBuf.length === 32);

  let keyPairMatch = false;
  if (publicValid && privateValid && pubBuf && privBuf) {
    try {
      const ecdh = crypto.createECDH('prime256v1');
      ecdh.setPrivateKey(privBuf);
      const derivedPublic = ecdh.getPublicKey();
      keyPairMatch = Buffer.compare(pubBuf, derivedPublic) === 0;
    } catch {
      keyPairMatch = false;
    }
  }

  const configured = publicValid && privateValid && keyPairMatch;
  let reason = '';
  if (!publicValid) {
    reason = `VAPID_PUBLIC_KEY is missing or invalid (current length=${publicKey.length}; expected 65-byte uncompressed P-256 base64url key, ~87 chars).`;
  } else if (!privateValid) {
    reason = `VAPID_PRIVATE_KEY is missing or invalid (expected 32-byte P-256 base64url private key, ~43 chars).`;
  } else if (!keyPairMatch) {
    reason = 'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY do not form a matching P-256 key pair.';
  }

  return {
    configured,
    publicValid,
    privateValid,
    keyPairMatch,
    publicKeyLength: publicKey.length,
    publicKeyBytes: pubBuf?.length || 0,
    privateKeyBytes: privBuf?.length || 0,
    subject,
    reason,
  };
};

let webpushInstance: any = null;
let configuredPublicKeyFingerprint = '';

const getWebPush = async (): Promise<any> => {
  const status = getVapidConfigStatus();
  if (!status.configured) {
    console.warn(`[PushService] Web Push disabled: ${status.reason}`);
    return null;
  }
  const { publicKey, privateKey, subject } = getRawVapidEnv();
  if (!webpushInstance || configuredPublicKeyFingerprint !== publicKey) {
    try {
      // Use native ESM dynamic import so TypeScript's CommonJS emit does not downlevel to require()
      // (web-push v4 is ESM-only). Keep static import fallback so Vercel NFT traces the package.
      const nativeImport = new Function('specifier', 'return import(specifier)') as (
        specifier: string
      ) => Promise<any>;
      let mod: any;
      try {
        mod = await nativeImport('web-push');
      } catch {
        mod = await import('web-push');
      }
      webpushInstance = mod.default || mod;
      webpushInstance.setVapidDetails(subject, publicKey, privateKey);
      configuredPublicKeyFingerprint = publicKey;
    } catch (err: any) {
      console.warn('[PushService] Web-push dynamic import warning:', err.message);
      return null;
    }
  }
  return webpushInstance;
};

export interface PushAction {
  action: string;
  title: string;
  icon?: string;
}

export interface PushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  image?: string;
  tag?: string;
  actions?: PushAction[];
  requireInteraction?: boolean;
  silent?: boolean;
  vibrate?: number[];
  channelId?: string;
  sound?: string;
  data?: {
    url?: string;
    type?: string;
    conversationId?: string;
    messageId?: string;
    senderId?: string;
    senderName?: string;
    notificationType?: string;
    recipientId?: string;
    callId?: string;
    callType?: string;
    [key: string]: any;
  };
}

export interface PushDeliverySummary {
  totalSuccess: number;
  webAttempted: number;
  webDelivered: number;
  webFailed: number;
  webExpiredRemoved: number;
  nativeAttempted: number;
  nativeDelivered: number;
  vapidConfigured: boolean;
  lastError?: string;
}

export const getVapidPublicKey = (): string =>
  getVapidConfigStatus().configured ? getRawVapidEnv().publicKey : '';

/**
 * Detailed push dispatcher that reports exact delivery counts and cleans up expired endpoints.
 */
export const sendPushToUserDetailed = async (
  userId: string | mongoose.Types.ObjectId,
  payload: PushPayload
): Promise<PushDeliverySummary> => {
  const summary: PushDeliverySummary = {
    totalSuccess: 0,
    webAttempted: 0,
    webDelivered: 0,
    webFailed: 0,
    webExpiredRemoved: 0,
    nativeAttempted: 0,
    nativeDelivered: 0,
    vapidConfigured: getVapidConfigStatus().configured,
  };

  try {
    // Respect per-message mute flags passed in metadata while allowing unmuted messages,
    // incoming calls, missed calls, alarms, habit reminders, friend requests, and Huddles.
    const isMutedMessage =
      (payload.data?.isMuted === true || payload.data?.isMuted === 'true') &&
      String(payload.data?.notificationType || payload.data?.type || '').toLowerCase() === 'message';
    if (isMutedMessage) {
      return summary;
    }

    const subscriptions = await PushSubscription.find({ user: userId });
    if (!subscriptions || subscriptions.length === 0) {
      console.log(`[PushService] User ${userId} has 0 registered push subscriptions.`);
      return summary;
    }

    const nativeDeviceTokenSet = new Set<string>();
    const webSubscriptions: any[] = [];

    for (const sub of subscriptions) {
      const token =
        sub.deviceToken ||
        (sub.endpoint && !sub.endpoint.startsWith('http')
          ? sub.endpoint.replace(/^(device:|fcm:)/, '')
          : '');
      if (token && token.trim().length > 0) {
        nativeDeviceTokenSet.add(token.trim());
      } else if (sub.endpoint && sub.endpoint.startsWith('http') && sub.keys?.p256dh && sub.keys?.auth) {
        webSubscriptions.push(sub);
      }
    }
    const nativeDeviceTokens = Array.from(nativeDeviceTokenSet);

    console.log(
      `[PushService] Found ${subscriptions.length} subscription(s) for user ${userId}: ${nativeDeviceTokens.length} native FCM device(s) [${nativeDeviceTokens.map(maskToken).join(', ')}], ${webSubscriptions.length} web push endpoint(s).`
    );

    // 1. Dispatch to Native Android/iOS Devices via Firebase Cloud Messaging
    if (nativeDeviceTokens.length > 0) {
      summary.nativeAttempted = nativeDeviceTokens.length;
      const isCall =
        payload.data?.notificationType === 'incoming_call' ||
        payload.data?.type === 'incoming_call';
      const isMissedCall =
        payload.data?.notificationType === 'missed_call' ||
        payload.data?.type === 'missed_call';
      const isAlarm =
        payload.data?.notificationType === 'alarm' || payload.data?.type === 'alarm';
      const isReminder =
        payload.data?.notificationType === 'habit_reminder' ||
        payload.data?.type === 'habit_reminder';

      let channelId = payload.channelId;
      if (!channelId) {
        if (isCall) {
          channelId =
            payload.data?.callType === 'video'
              ? 'goreflexa_video_calls_v3'
              : 'goreflexa_voice_calls_v3';
        } else if (isMissedCall) {
          channelId = 'goreflexa_missed_calls_v2';
        } else if (isAlarm) {
          channelId = 'goreflexa_alarms_v3';
        } else if (isReminder) {
          channelId = 'goreflexa_reminders_v2';
        } else {
          channelId = 'goreflexa_messages_v2';
        }
      }

      const nativeData: { [key: string]: string } = {};
      if (payload.data) {
        for (const [key, value] of Object.entries(payload.data)) {
          if (value !== undefined && value !== null) {
            nativeData[key] = String(value);
          }
        }
      }
      nativeData.conversationId = nativeData.conversationId || '';
      nativeData.messageId = nativeData.messageId || '';
      nativeData.senderId = nativeData.senderId || nativeData.callerId || '';
      nativeData.senderName = nativeData.senderName || nativeData.callerName || payload.title || '';
      nativeData.notificationType = nativeData.notificationType || nativeData.type || 'general';
      nativeData.recipientId = String(userId);
      nativeData.callId = nativeData.callId || '';
      nativeData.callType = nativeData.callType || '';
      nativeData.url =
        nativeData.url ||
        (nativeData.conversationId
          ? `/messages?conversationId=${nativeData.conversationId}`
          : '/messages');

      const nativePayload: NativePushPayload = {
        title: payload.title,
        body: payload.body,
        data: nativeData,
        channelId,
        sound: payload.sound || (isCall ? nativeData.ringtoneId || 'reflexa_pulse' : 'default'),
        priority: 'high',
        image: payload.image,
      };

      const { successCount, failureCount, invalidTokens } = await sendNativePush(
        nativeDeviceTokens,
        nativePayload
      );
      summary.nativeDelivered = successCount;
      summary.totalSuccess += successCount;

      console.log(
        `[PushService] Native FCM result for user ${userId}: ${successCount} delivered, ${failureCount} failed.`
      );

      if (invalidTokens && invalidTokens.length > 0) {
        console.log(
          `[PushService] Pruning ${invalidTokens.length} expired FCM device tokens from database.`
        );
        await PushSubscription.deleteMany({
          $or: [
            { deviceToken: { $in: invalidTokens } },
            { endpoint: { $in: invalidTokens.map((t) => `fcm:${t}`) } },
            { endpoint: { $in: invalidTokens.map((t) => `device:${t}`) } },
          ],
        });
      }
    }

    // 2. Dispatch to Web Push Subscriptions
    if (webSubscriptions.length > 0) {
      summary.webAttempted = webSubscriptions.length;
      const wp = await getWebPush();
      if (!wp) {
        summary.webFailed = webSubscriptions.length;
        summary.lastError = getVapidConfigStatus().reason || 'Web Push not configured';
      } else {
        const payloadString = JSON.stringify({
          title: payload.title,
          body: payload.body,
          icon: payload.icon || '/icon-192.png',
          badge: payload.badge || '/icon-192.png',
          image: payload.image,
          tag: payload.tag || payload.data?.conversationId || 'goreflexa-notification',
          actions: payload.actions || [],
          requireInteraction: !!payload.requireInteraction,
          silent: payload.silent === true,
          sound: payload.sound || undefined,
          vibrate: payload.vibrate || undefined,
          data: payload.data || { url: '/dashboard' },
        });

        await Promise.all(
          webSubscriptions.map(async (sub) => {
            const pushConfig = {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.keys.p256dh,
                auth: sub.keys.auth,
              },
            };

            try {
              await wp.sendNotification(pushConfig, payloadString, {
                TTL: 3600,
                urgency:
                  payload.data?.type === 'incoming_call' ||
                  payload.data?.type === 'alarm' ||
                  payload.data?.notificationType === 'incoming_call'
                    ? 'high'
                    : 'normal',
              });
              summary.webDelivered++;
              summary.totalSuccess++;
            } catch (err: any) {
              summary.webFailed++;
              const statusCode = err?.statusCode;
              const bodyStr = String(err?.body || err?.message || '');
              const isPermanentInvalid =
                statusCode === 410 ||
                statusCode === 404 ||
                (statusCode === 403 && /VapidPkHashMismatch|BadJwtToken/i.test(bodyStr)) ||
                (statusCode === 400 &&
                  /VapidPkHashMismatch|InvalidRegistration|NotRegistered|unsubscribed|expired/i.test(
                    bodyStr
                  )) ||
                /Public key is not valid|User public key must be 65 bytes|ERR_CRYPTO_ECDH_INVALID_PUBLIC_KEY/i.test(
                  bodyStr
                );

              if (isPermanentInvalid) {
                console.log(
                  `[PushService] Removing expired/invalid Web Push subscription ${sub._id} (HTTP ${statusCode})`
                );
                await PushSubscription.findByIdAndDelete(sub._id);
                summary.webExpiredRemoved++;
              } else {
                summary.lastError = `HTTP ${statusCode || 'ERR'}: ${bodyStr.slice(0, 160)}`;
                console.warn('[PushService] Web push dispatch failure:', summary.lastError);
              }
            }
          })
        );
      }
    }

    const nativeFailed = Math.max(0, summary.nativeAttempted - summary.nativeDelivered);
    const eventType = String(payload.data?.notificationType || payload.data?.type || 'general');
    const summaryLine = `[PushService] event=${eventType} nativeOk=${summary.nativeDelivered} nativeFail=${nativeFailed} webOk=${summary.webDelivered} webFail=${summary.webFailed} webPruned=${summary.webExpiredRemoved}${summary.lastError ? ` err="${summary.lastError.replace(/"/g, "'")}"` : ''}`;
    if (nativeFailed > 0 || summary.webFailed > 0) {
      console.warn(summaryLine);
    } else if (summary.totalSuccess > 0) {
      console.log(summaryLine);
    }

    return summary;
  } catch (error: any) {
    summary.lastError = error.message;
    console.error('[PushService] Error in sendPushToUserDetailed:', error.message);
    return summary;
  }
};

export const sendPushToUser = async (
  userId: string | mongoose.Types.ObjectId,
  payload: PushPayload
): Promise<number> => {
  const result = await sendPushToUserDetailed(userId, payload);
  return result.totalSuccess;
};
