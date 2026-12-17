import crypto from 'crypto';

/**
 * Google Play Billing (Android Publisher API v3) Backend Verification Helper
 *
 * Strictly verifies Android subscription purchase tokens server-side against
 * Google Play Developer API (purchases.subscriptionsv2.get) and processes
 * Google Cloud Pub/Sub Real-Time Developer Notifications (RTDN).
 *
 * No service account credentials, private keys, or bank details are hardcoded here.
 */

export const DEFAULT_PLAY_PACKAGE_NAME = 'com.goreflexa.app';
export const DEFAULT_PLAY_PRODUCT_ID = 'goreflexa_pro_membership';

export interface GooglePlayBillingConfig {
  configured: boolean;
  packageName: string;
  productId: string;
  clientEmail: string;
  privateKey: string;
  rtdnToken: string;
}

export interface VerifiedGooglePlaySubscription {
  subscriptionState: string;
  productId: string;
  latestOrderId: string;
  startTime: Date | null;
  expiryTime: Date | null;
  autoRenewEnabled: boolean;
  acknowledged: boolean;
  isTestPurchase: boolean;
  isActiveNow: boolean;
  isPending: boolean;
  isCanceled: boolean;
  isExpiredOrRevoked: boolean;
}

export interface ParsedRtdnNotification {
  packageName: string;
  eventTimeMillis: number;
  messageId: string;
  isTestNotification: boolean;
  subscriptionNotification?: {
    version: string;
    notificationType: number;
    purchaseToken: string;
    subscriptionId: string;
  };
}

const isPlaceholderValue = (v?: string): boolean => {
  if (!v || typeof v !== 'string') return true;
  const t = v.trim();
  if (!t) return true;
  const lower = t.toLowerCase();
  return (
    t.startsWith('<') ||
    lower.startsWith('your_') ||
    lower.includes('placeholder') ||
    lower.includes('example.com')
  );
};

export const getGooglePlayBillingConfig = (): GooglePlayBillingConfig => {
  const packageName = (process.env.GOOGLE_PLAY_PACKAGE_NAME || DEFAULT_PLAY_PACKAGE_NAME).trim();
  const productId = (process.env.GOOGLE_PLAY_PRODUCT_ID || DEFAULT_PLAY_PRODUCT_ID).trim();
  const rawRtdn = (process.env.GOOGLE_PLAY_RTDN_TOKEN || '').trim();
  const rtdnToken = isPlaceholderValue(rawRtdn) ? '' : rawRtdn;

  let clientEmail = '';
  let privateKey = '';

  const rawJson = (process.env.GOOGLE_PLAY_SERVICE_ACCOUNT || '').trim();
  if (rawJson && !isPlaceholderValue(rawJson)) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed?.client_email && parsed?.private_key) {
        clientEmail = String(parsed.client_email).trim();
        privateKey = String(parsed.private_key).replace(/\\n/g, '\n').trim();
      }
    } catch {
      // Malformed JSON treated as unconfigured
    }
  }

  if (!clientEmail || !privateKey) {
    const envEmail = (process.env.GOOGLE_PLAY_CLIENT_EMAIL || '').trim();
    const envKey = (process.env.GOOGLE_PLAY_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
    if (!isPlaceholderValue(envEmail) && !isPlaceholderValue(envKey)) {
      clientEmail = envEmail;
      privateKey = envKey;
    }
  }

  const configured =
    Boolean(clientEmail) &&
    Boolean(privateKey) &&
    privateKey.includes('PRIVATE KEY') &&
    Boolean(packageName);

  return {
    configured,
    packageName,
    productId,
    clientEmail,
    privateKey,
    rtdnToken,
  };
};

const base64UrlEncode = (input: Buffer | string): string =>
  Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

let cachedAccessToken: { token: string; expiresAtMs: number; clientEmail: string } | null = null;

export const getGooglePlayAccessToken = async (
  cfg: GooglePlayBillingConfig,
  fetcher: typeof fetch = fetch
): Promise<string> => {
  const now = Date.now();
  if (
    cachedAccessToken &&
    cachedAccessToken.clientEmail === cfg.clientEmail &&
    cachedAccessToken.expiresAtMs - 60_000 > now
  ) {
    return cachedAccessToken.token;
  }

  const iat = Math.floor(now / 1000);
  const exp = iat + 3600;
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: cfg.clientEmail,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp,
    })
  );

  const signingInput = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(cfg.privateKey));
  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  const tokenData: any = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData?.access_token) {
    throw new Error('Failed to authenticate with Google Play Developer API.');
  }

  const expiresInSec = Number(tokenData.expires_in) || 3500;
  cachedAccessToken = {
    token: String(tokenData.access_token),
    expiresAtMs: now + expiresInSec * 1000,
    clientEmail: cfg.clientEmail,
  };
  return cachedAccessToken.token;
};

/**
 * Normalizes a Google Play Android Publisher subscriptionsv2 JSON response
 * into GoReflexa's verified subscription state.
 */
export const interpretGooglePlaySubscriptionV2 = (
  payload: any,
  fallbackProductId: string,
  now: Date = new Date()
): VerifiedGooglePlaySubscription => {
  const subscriptionState = String(payload?.subscriptionState || 'SUBSCRIPTION_STATE_UNSPECIFIED');
  const lineItems = Array.isArray(payload?.lineItems) ? payload.lineItems : [];
  const primaryItem = lineItems[0] || {};
  const productId = String(primaryItem?.productId || fallbackProductId || DEFAULT_PLAY_PRODUCT_ID);
  const expiryRaw = primaryItem?.expiryTime || null;
  const startRaw = payload?.startTime || null;
  const expiryTime = expiryRaw && !Number.isNaN(new Date(expiryRaw).getTime()) ? new Date(expiryRaw) : null;
  const startTime = startRaw && !Number.isNaN(new Date(startRaw).getTime()) ? new Date(startRaw) : null;
  const autoRenewEnabled = Boolean(primaryItem?.autoRenewingPlan?.autoRenewEnabled);
  const acknowledged = payload?.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED';
  const latestOrderId = String(payload?.latestOrderId || '').trim();
  const isTestPurchase = Boolean(payload?.testPurchase);

  const hasFutureExpiry = Boolean(expiryTime && expiryTime.getTime() > now.getTime());
  const isPending = subscriptionState === 'SUBSCRIPTION_STATE_PENDING';
  const isCanceled = subscriptionState === 'SUBSCRIPTION_STATE_CANCELED';
  const isActiveNow =
    (subscriptionState === 'SUBSCRIPTION_STATE_ACTIVE' ||
      subscriptionState === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' ||
      (isCanceled && hasFutureExpiry)) &&
    hasFutureExpiry;
  const isExpiredOrRevoked =
    subscriptionState === 'SUBSCRIPTION_STATE_EXPIRED' ||
    subscriptionState === 'SUBSCRIPTION_STATE_ON_HOLD' ||
    subscriptionState === 'SUBSCRIPTION_STATE_PAUSED' ||
    (!isPending && !isActiveNow);

  return {
    subscriptionState,
    productId,
    latestOrderId,
    startTime,
    expiryTime,
    autoRenewEnabled,
    acknowledged,
    isTestPurchase,
    isActiveNow,
    isPending,
    isCanceled,
    isExpiredOrRevoked,
  };
};

export const verifyGooglePlaySubscriptionPurchase = async (params: {
  packageName?: string;
  purchaseToken: string;
  productId?: string;
  cfg?: GooglePlayBillingConfig;
  fetcher?: typeof fetch;
}): Promise<VerifiedGooglePlaySubscription> => {
  const cfg = params.cfg || getGooglePlayBillingConfig();
  if (!cfg.configured) {
    throw new Error('Google Play Billing server credentials are not configured.');
  }
  const fetcher = params.fetcher || fetch;
  const accessToken = await getGooglePlayAccessToken(cfg, fetcher);
  const pkg = encodeURIComponent(params.packageName || cfg.packageName);
  const tok = encodeURIComponent(params.purchaseToken.trim());

  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/subscriptionsv2/tokens/${tok}`;
  const res = await fetcher(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.error?.message || `Google Play verification returned HTTP ${res.status}`;
    throw new Error(errMsg);
  }

  return interpretGooglePlaySubscriptionV2(data, params.productId || cfg.productId);
};

export const acknowledgeGooglePlaySubscription = async (params: {
  packageName?: string;
  productId: string;
  purchaseToken: string;
  developerPayload?: string;
  cfg?: GooglePlayBillingConfig;
  fetcher?: typeof fetch;
}): Promise<boolean> => {
  const cfg = params.cfg || getGooglePlayBillingConfig();
  if (!cfg.configured) return false;
  const fetcher = params.fetcher || fetch;
  const accessToken = await getGooglePlayAccessToken(cfg, fetcher);
  const pkg = encodeURIComponent(params.packageName || cfg.packageName);
  const prod = encodeURIComponent(params.productId);
  const tok = encodeURIComponent(params.purchaseToken.trim());

  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/subscriptions/${prod}/tokens/${tok}:acknowledge`;
  const res = await fetcher(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(
      params.developerPayload ? { developerPayload: params.developerPayload } : {}
    ),
  });

  return res.ok || res.status === 204;
};

export const verifyGooglePlayRtdnToken = (provided?: string, expected?: string): boolean => {
  const a = String(provided || '').trim();
  const b = String(expected || '').trim();
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
};

export const parseGooglePlayRtdnPayload = (body: any): ParsedRtdnNotification | null => {
  try {
    const message = body?.message;
    if (!message || typeof message.data !== 'string') return null;
    const decodedStr = Buffer.from(message.data, 'base64').toString('utf8');
    const decoded = JSON.parse(decodedStr);
    const sub = decoded?.subscriptionNotification;
    return {
      packageName: String(decoded?.packageName || '').trim(),
      eventTimeMillis: Number(decoded?.eventTimeMillis || 0),
      messageId: String(message.messageId || '').trim(),
      isTestNotification: Boolean(decoded?.testNotification),
      subscriptionNotification: sub
        ? {
            version: String(sub.version || ''),
            notificationType: Number(sub.notificationType || 0),
            purchaseToken: String(sub.purchaseToken || '').trim(),
            subscriptionId: String(sub.subscriptionId || '').trim(),
          }
        : undefined,
    };
  } catch {
    return null;
  }
};
