import admin from 'firebase-admin';

export interface NativePushPayload {
  title: string;
  body: string;
  data?: {
    conversationId?: string;
    messageId?: string;
    senderId?: string;
    senderName?: string;
    notificationType?: string;
    recipientId?: string;
    callId?: string;
    callType?: string;
    url?: string;
    [key: string]: string | undefined;
  };
  channelId?: string;
  sound?: string;
  priority?: 'high' | 'normal';
  image?: string;
}

let firebaseApp: admin.app.App | null = null;
let isConfigured = false;
let configuredProjectId: string | null = null;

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

export const getFirebaseConfigStatus = (): {
  isConfigured: boolean;
  projectId: string | null;
  expectedProjectId: string;
  isProjectMatched: boolean;
} => {
  if (!firebaseApp) {
    initFirebaseAdmin();
  }
  const expected = 'goreflexa-app';
  return {
    isConfigured,
    projectId: configuredProjectId,
    expectedProjectId: expected,
    isProjectMatched: configuredProjectId === expected,
  };
};

export const initFirebaseAdmin = (): admin.app.App | null => {
  if (firebaseApp) return firebaseApp;

  try {
    // 1. Check if an app is already initialized
    if (admin.apps.length > 0 && admin.apps[0]) {
      const app = admin.apps[0];
      firebaseApp = app;
      isConfigured = true;
      configuredProjectId = app.options.projectId || null;
      console.log(`[FirebaseAdmin] Using existing initialized Firebase app (project: ${configuredProjectId || 'unknown'}).`);
      return firebaseApp;
    }

    // 2. Check for FIREBASE_SERVICE_ACCOUNT environment variable (JSON string or base64)
    const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (serviceAccountRaw) {
      let parsedCreds: any;
      try {
        parsedCreds = JSON.parse(serviceAccountRaw);
      } catch {
        const decoded = Buffer.from(serviceAccountRaw, 'base64').toString('utf-8');
        parsedCreds = JSON.parse(decoded);
      }

      configuredProjectId = parsedCreds.project_id || null;
      const maskedEmail = parsedCreds.client_email ? `${parsedCreds.client_email.split('@')[0]}@...` : 'unknown';

      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert(parsedCreds),
      });
      isConfigured = true;

      console.log(`[FirebaseAdmin] Initialized successfully with FIREBASE_SERVICE_ACCOUNT. Project: "${configuredProjectId}", Account: "${maskedEmail}".`);

      if (configuredProjectId && configuredProjectId !== 'goreflexa-app') {
        console.warn(`[FirebaseAdmin] WARNING: Firebase project ID "${configuredProjectId}" does not match Android app google-services.json project ID "goreflexa-app"! Push dispatch may fail.`);
      }

      return firebaseApp;
    }

    // 3. Check for individual env vars: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;

    if (projectId && clientEmail && privateKey) {
      const formattedKey = privateKey.replace(/\\n/g, '\n');
      configuredProjectId = projectId;
      const maskedEmail = `${clientEmail.split('@')[0]}@...`;

      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey: formattedKey,
        }),
      });
      isConfigured = true;
      console.log(`[FirebaseAdmin] Initialized successfully with individual credentials. Project: "${configuredProjectId}", Account: "${maskedEmail}".`);
      return firebaseApp;
    }

    // 4. Check for Google Application Default Credentials
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      firebaseApp = admin.initializeApp({
        credential: admin.credential.applicationDefault(),
      });
      isConfigured = true;
      configuredProjectId = firebaseApp.options.projectId || null;
      console.log(`[FirebaseAdmin] Initialized successfully with applicationDefault (project: ${configuredProjectId || 'unknown'}).`);
      return firebaseApp;
    }

    console.warn(
      '[FirebaseAdmin] CRITICAL WARNING: No Firebase service account credentials detected in environment. FIREBASE_SERVICE_ACCOUNT is unset in production. Real native Android FCM push delivery to physical devices is inactive.'
    );
  } catch (err: any) {
    console.error('[FirebaseAdmin] Initialization failure:', err.message);
  }

  return null;
};

export const isFirebaseConfigured = (): boolean => {
  if (!firebaseApp) {
    initFirebaseAdmin();
  }
  return isConfigured && firebaseApp !== null;
};

/**
 * Dispatches native push notifications using Firebase Cloud Messaging (FCM).
 * Returns success count, failure count, and a list of invalid/expired tokens for database pruning.
 */
export const sendNativePush = async (
  tokens: string[],
  payload: NativePushPayload
): Promise<{ successCount: number; failureCount: number; invalidTokens: string[] }> => {
  if (!tokens || tokens.length === 0) {
    return { successCount: 0, failureCount: 0, invalidTokens: [] };
  }

  // Deduplicate tokens
  const uniqueTokens = Array.from(new Set(tokens.filter((t) => typeof t === 'string' && t.trim().length > 0)));
  if (uniqueTokens.length === 0) {
    return { successCount: 0, failureCount: 0, invalidTokens: [] };
  }

  const app = initFirebaseAdmin();
  const invalidTokens: string[] = [];

  if (!app) {
    // When Firebase service account is missing in production, DO NOT silently report success!
    console.error(
      `[FirebaseAdmin] FCM dispatch blocked: Firebase Admin is NOT configured in production environment (FIREBASE_SERVICE_ACCOUNT is unset). Cannot deliver native push to ${uniqueTokens.length} device(s) [${uniqueTokens.map(maskToken).join(', ')}].`
    );
    return { successCount: 0, failureCount: uniqueTokens.length, invalidTokens: [] };
  }

  try {
    const isCall =
      payload.data?.notificationType === 'incoming_call' ||
      payload.data?.type === 'incoming_call';
    const isAlarm =
      payload.data?.notificationType === 'alarm' ||
      payload.data?.type === 'alarm';
    const isMissedOrEndedCall =
      payload.data?.notificationType === 'missed_call' ||
      payload.data?.notificationType === 'call_cancelled';

    const channelId =
      payload.channelId ||
      (isAlarm ? 'goreflexa_alarms_v2' : 'goreflexa_messages_v2');

    // Format all data fields as strings for FCM compliance
    const stringifiedData: { [key: string]: string } = {};
    if (payload.data) {
      for (const [key, value] of Object.entries(payload.data)) {
        if (value !== undefined && value !== null) {
          stringifiedData[key] = String(value);
        }
      }
    }

    const resolvedTag =
      isCall || isMissedOrEndedCall
        ? payload.data?.callId
          ? `call-${payload.data.callId}`
          : payload.data?.roomId
          ? `group-call-${payload.data.roomId}`
          : undefined
        : isAlarm && payload.data?.alarmId
        ? `alarm-${payload.data.alarmId}`
        : payload.data?.conversationId || payload.data?.callId || undefined;

    // For incoming calls, send a high-priority data-only FCM message so Android's
    // GoReflexaFirebaseMessagingService ALWAYS executes onMessageReceived() in foreground,
    // background, locked, and swiped-away states (playing the user's selected ringtone,
    // attaching Accept/Decline actions, and preventing OS duplicate notifications).
    const message: admin.messaging.MulticastMessage = isCall
      ? {
          tokens: uniqueTokens,
          data: {
            ...stringifiedData,
            title: payload.title,
            body: payload.body,
            channelId,
            tag: resolvedTag || 'goreflexa-call',
            fullScreenIntent: 'true',
            actions: 'answer,reject',
            sound: payload.sound || stringifiedData.ringtoneId || 'reflexa_pulse',
          },
          android: {
            priority: 'high',
            ttl: 45_000,
            collapseKey: resolvedTag,
          },
        }
      : {
          tokens: uniqueTokens,
          notification: {
            title: payload.title,
            body: payload.body,
            imageUrl: payload.image || undefined,
          },
          data: {
            ...stringifiedData,
            title: payload.title,
            body: payload.body,
            channelId,
            ...(isAlarm ? { actions: 'snooze,dismiss', alarmSound: payload.sound || 'morning_horizon' } : {}),
          },
          android: {
            priority: 'high',
            ttl: isAlarm ? 300_000 : 3600_000,
            collapseKey: resolvedTag,
            notification: {
              channelId,
              sound: isAlarm ? `tone_${payload.sound || 'morning_horizon'}` : 'default',
              defaultSound: !isAlarm,
              defaultVibrateTimings: true,
              priority: isAlarm ? 'max' : 'high',
              visibility: 'public',
              icon: 'ic_launcher',
              color: '#A63D46',
              tag: resolvedTag,
              clickAction: isAlarm ? 'GOREFLEXA_HABIT_ALARM' : 'GOREFLEXA_OPEN_CHAT',
            },
          },
        };

    console.log(
      `[FirebaseAdmin] Dispatching FCM multicast message to ${uniqueTokens.length} device(s) [${uniqueTokens.map(maskToken).join(', ')}]: title="${payload.title}", channelId="${channelId}"`
    );

    const response = await admin.messaging(app).sendEachForMulticast(message);

    let successCount = 0;
    let failureCount = 0;

    response.responses.forEach((resp, idx) => {
      const token = uniqueTokens[idx];
      const masked = maskToken(token);

      if (resp.success) {
        successCount++;
        console.log(`[FirebaseAdmin] FCM dispatch success for device [${masked}] (messageId: ${resp.messageId})`);
      } else {
        failureCount++;
        const errorCode = resp.error?.code || 'unknown_error';
        const errorMessage = resp.error?.message || 'No details provided';

        console.warn(`[FirebaseAdmin] FCM dispatch failure for device [${masked}]: code="${errorCode}", message="${errorMessage}"`);

        // Only prune tokens when Firebase explicitly confirms they are invalid or unregistered
        if (
          errorCode === 'messaging/invalid-registration-token' ||
          errorCode === 'messaging/registration-token-not-registered'
        ) {
          console.warn(`[FirebaseAdmin] Token confirmed permanently invalid/unregistered: [${masked}]`);
          invalidTokens.push(token);
        }
      }
    });

    console.log(`[FirebaseAdmin] FCM multicast dispatch finished: ${successCount} succeeded, ${failureCount} failed.`);
    return { successCount, failureCount, invalidTokens };
  } catch (error: any) {
    console.error('[FirebaseAdmin] sendNativePush multicast error:', error.message || error);
    return { successCount: 0, failureCount: uniqueTokens.length, invalidTokens: [] };
  }
};
