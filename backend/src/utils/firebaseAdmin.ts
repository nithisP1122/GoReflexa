import admin from 'firebase-admin';
import fs from 'fs';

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

export const EXPECTED_FIREBASE_PROJECT_ID = 'goreflexa-app-7e376-be305';

export interface FirebaseConfigStatus {
  isConfigured: boolean;
  projectId: string | null;
  expectedProjectId: string;
  isProjectMatched: boolean;
  status: 'matched' | 'project_mismatch' | 'unconfigured';
  warning: string | null;
}

interface ParsedServiceAccount extends admin.ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let firebaseApp: admin.app.App | null = null;
let isConfigured = false;
let configuredProjectId: string | null = null;
let lastInitWarning: string | null = null;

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

/**
 * Safely parses FIREBASE_SERVICE_ACCOUNT from raw JSON or Base64-encoded JSON
 * without ever including raw credential content in error messages.
 */
export const parseServiceAccountCredentials = (raw: string): ParsedServiceAccount => {
  let trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is empty.');
  }

  // Safely strip accidental wrapping quotes from env copy-paste
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    try {
      const compactB64 = trimmed.replace(/\s+/g, '');
      const decoded = Buffer.from(compactB64, 'base64').toString('utf-8').trim();
      parsed = JSON.parse(decoded);
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT is neither valid JSON nor valid Base64-encoded JSON.');
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT must decode to a JSON object.');
  }

  const record = parsed as Record<string, unknown>;
  const projectId = typeof record.project_id === 'string' ? record.project_id.trim() : '';
  const clientEmail = typeof record.client_email === 'string' ? record.client_email.trim() : '';
  const privateKeyRaw = typeof record.private_key === 'string' ? record.private_key : '';

  if (!projectId || !clientEmail || !privateKeyRaw.trim()) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT is missing one or more required fields (project_id, client_email, private_key).'
    );
  }

  const normalizedKey = privateKeyRaw.replace(/\\n/g, '\n').trim();
  if (!normalizedKey.includes('-----BEGIN') || !normalizedKey.includes('PRIVATE KEY-----')) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT private_key does not appear to be a valid PEM private key.');
  }

  return {
    ...(record as admin.ServiceAccount),
    project_id: projectId,
    client_email: clientEmail,
    private_key: normalizedKey,
  };
};

/**
 * Validates whether the initialized Firebase Admin project ID matches the
 * Android app's expected Firebase project ID.
 */
export const validateFirebaseProjectMatch = (
  actualProjectId: string | null,
  expectedProjectId: string = EXPECTED_FIREBASE_PROJECT_ID
): { isProjectMatched: boolean; warning: string | null } => {
  const normalizedActual = actualProjectId ? actualProjectId.trim() : null;
  if (normalizedActual === expectedProjectId) {
    return { isProjectMatched: true, warning: null };
  }
  return {
    isProjectMatched: false,
    warning: `Firebase project mismatch: configured project_id "${normalizedActual || 'unknown'}" does not match expected Android Firebase project "${expectedProjectId}". Native Android FCM dispatch may fail until aligned.`,
  };
};

const logProjectMismatchIfNeeded = (actualProjectId: string | null): void => {
  const { isProjectMatched, warning } = validateFirebaseProjectMatch(actualProjectId);
  if (!isProjectMatched && warning) {
    console.warn(`[FirebaseAdmin] WARNING: ${warning}`);
  }
};

export const getFirebaseConfigStatus = (): FirebaseConfigStatus => {
  if (!firebaseApp) {
    initFirebaseAdmin();
  }

  if (!isConfigured || !firebaseApp) {
    return {
      isConfigured: false,
      projectId: configuredProjectId,
      expectedProjectId: EXPECTED_FIREBASE_PROJECT_ID,
      isProjectMatched: false,
      status: 'unconfigured',
      warning:
        lastInitWarning ||
        'Firebase Admin is not configured in the backend environment. Native Android FCM push delivery is inactive.',
    };
  }

  const { isProjectMatched, warning } = validateFirebaseProjectMatch(configuredProjectId);
  return {
    isConfigured: true,
    projectId: configuredProjectId,
    expectedProjectId: EXPECTED_FIREBASE_PROJECT_ID,
    isProjectMatched,
    status: isProjectMatched ? 'matched' : 'project_mismatch',
    warning,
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
      lastInitWarning = null;
      configuredProjectId = app.options.projectId ? app.options.projectId.trim() : null;
      console.log(`[FirebaseAdmin] Using existing initialized Firebase app (project: ${configuredProjectId || 'unknown'}).`);
      logProjectMismatchIfNeeded(configuredProjectId);
      return firebaseApp;
    }

    // 2. Check for FIREBASE_SERVICE_ACCOUNT environment variable (JSON string or base64)
    const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (serviceAccountRaw) {
      const parsedCreds = parseServiceAccountCredentials(serviceAccountRaw);
      configuredProjectId = parsedCreds.project_id;
      const maskedEmail = parsedCreds.client_email ? `${parsedCreds.client_email.split('@')[0]}@...` : 'unknown';

      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert(parsedCreds),
        projectId: configuredProjectId,
      });
      isConfigured = true;
      lastInitWarning = null;

      console.log(`[FirebaseAdmin] Initialized successfully with FIREBASE_SERVICE_ACCOUNT. Project: "${configuredProjectId}", Account: "${maskedEmail}".`);
      logProjectMismatchIfNeeded(configuredProjectId);

      return firebaseApp;
    }

    // 3. Check for individual env vars: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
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
        projectId: configuredProjectId,
      });
      isConfigured = true;
      lastInitWarning = null;
      console.log(`[FirebaseAdmin] Initialized successfully with individual credentials. Project: "${configuredProjectId}", Account: "${maskedEmail}".`);
      logProjectMismatchIfNeeded(configuredProjectId);
      return firebaseApp;
    }

    // 4. Check for Google Application Default Credentials JSON file path
    const gacPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
    if (gacPath && fs.existsSync(gacPath)) {
      const rawJson = fs.readFileSync(gacPath, 'utf8');
      const parsedCreds = parseServiceAccountCredentials(rawJson);
      configuredProjectId = parsedCreds.project_id;
      const maskedEmail = parsedCreds.client_email ? `${parsedCreds.client_email.split('@')[0]}@...` : 'unknown';
      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert(parsedCreds),
        projectId: configuredProjectId,
      });
      isConfigured = true;
      lastInitWarning = null;
      console.log(`[FirebaseAdmin] Initialized successfully from credentials file. Project: "${configuredProjectId}", Account: "${maskedEmail}".`);
      logProjectMismatchIfNeeded(configuredProjectId);
      return firebaseApp;
    } else if (gacPath) {
      firebaseApp = admin.initializeApp({
        credential: admin.credential.applicationDefault(),
      });
      isConfigured = true;
      lastInitWarning = null;
      configuredProjectId = firebaseApp.options.projectId ? firebaseApp.options.projectId.trim() : null;
      console.log(`[FirebaseAdmin] Initialized successfully with applicationDefault (project: ${configuredProjectId || 'unknown'}).`);
      logProjectMismatchIfNeeded(configuredProjectId);
      return firebaseApp;
    }

    lastInitWarning =
      'No Firebase service account credentials detected in environment. Native Android FCM push delivery is inactive.';
    console.warn(
      '[FirebaseAdmin] CRITICAL WARNING: No Firebase service account credentials detected in environment. FIREBASE_SERVICE_ACCOUNT is unset in production. Real native Android FCM push delivery to physical devices is inactive.'
    );
  } catch (err: any) {
    lastInitWarning = 'Firebase Admin initialization failed due to invalid credentials configuration.';
    const safeMsg =
      typeof err?.message === 'string' && !err.message.includes('PRIVATE KEY')
        ? err.message.slice(0, 200)
        : 'Invalid Firebase credential format';
    console.error('[FirebaseAdmin] Initialization failure:', safeMsg);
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
      payload.data?.notificationType === 'voice_call' ||
      payload.data?.notificationType === 'video_call' ||
      payload.data?.type === 'incoming_call' ||
      payload.data?.type === 'voice_call' ||
      payload.data?.type === 'video_call';
    const isVideoCall =
      isCall &&
      (payload.data?.callType === 'video' ||
        payload.data?.notificationType === 'video_call' ||
        payload.data?.type === 'video_call');
    const isAlarm =
      payload.data?.notificationType === 'alarm' ||
      payload.data?.type === 'alarm';
    const isMissedOrEndedCall =
      payload.data?.notificationType === 'missed_call' ||
      payload.data?.notificationType === 'call_cancelled';

    const isHabitReminder =
      payload.data?.notificationType === 'habit' ||
      payload.data?.notificationType === 'habit_reminder' ||
      payload.data?.notificationType === 'proof_approved' ||
      payload.data?.notificationType === 'proof_rejected' ||
      payload.data?.type === 'habit' ||
      payload.data?.type === 'habit_reminder';

    const channelId =
      payload.channelId ||
      (isCall
        ? isVideoCall
          ? 'goreflexa_video_calls_v3'
          : 'goreflexa_voice_calls_v3'
        : isAlarm
        ? 'goreflexa_alarms_v3'
        : isMissedOrEndedCall
        ? 'goreflexa_missed_calls_v2'
        : isHabitReminder
        ? 'goreflexa_reminders_v2'
        : 'goreflexa_messages_v2');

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

    const isCallCancelled =
      payload.data?.notificationType === 'call_cancelled' ||
      payload.data?.type === 'call_cancelled';

    // For incoming calls, call cancellations, habit alarms, AND habit reminders, send a high-priority
    // data-only FCM message so Android's GoReflexaFirebaseMessagingService ALWAYS executes
    // onMessageReceived() in foreground, background, locked, and swiped-away states (playing/stopping
    // ringtone/alarm audio cleanly AND deduplicating habit reminders against native AlarmManager).
    const message: admin.messaging.MulticastMessage =
      isCall || isCallCancelled || isAlarm || isHabitReminder
        ? {
            tokens: uniqueTokens,
            data: {
              ...stringifiedData,
              title: payload.title,
              body: payload.body,
              channelId,
              tag: resolvedTag || (isAlarm ? 'goreflexa-alarm' : 'goreflexa-call'),
              ...(isCall
                ? {
                    fullScreenIntent: 'true',
                    actions: 'answer,reject',
                    sound: payload.sound || stringifiedData.ringtoneId || 'reflexa_pulse',
                  }
                : {}),
              ...(isAlarm
                ? {
                    fullScreenIntent: 'true',
                    actions: 'snooze,dismiss',
                    alarmSound:
                      stringifiedData.alarmSound ||
                      payload.sound ||
                      stringifiedData.sound ||
                      'morning_horizon',
                    sound:
                      stringifiedData.alarmSound ||
                      payload.sound ||
                      stringifiedData.sound ||
                      'morning_horizon',
                  }
                : {}),
            },
            android: {
              priority: 'high',
              ttl: isAlarm ? 300_000 : 45_000,
              collapseKey: isCallCancelled && resolvedTag ? `cancel-${resolvedTag}` : resolvedTag,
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
          },
          android: {
            priority: 'high',
            ttl: 3600_000,
            collapseKey: isMissedOrEndedCall && resolvedTag ? `missed-${resolvedTag}` : resolvedTag,
            notification: {
              channelId,
              sound: 'default',
              defaultSound: true,
              defaultVibrateTimings: true,
              priority: 'high',
              visibility:
                payload.data?.notificationType === 'message' || payload.data?.type === 'message'
                  ? 'private'
                  : 'public',
              icon: 'ic_stat_goreflexa',
              color: '#174F4B',
              tag: resolvedTag,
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
