import { Capacitor } from '@capacitor/core';
import api from '../services/api';
import { isNativePushSupported, initNativePush, unregisterNativePush } from './nativeNotifications';

export type DetailedPushUiState =
  | 'unsupported'
  | 'configuration_error'
  | 'permission_not_granted'
  | 'permission_denied'
  | 'granted_not_subscribed'
  | 'device_subscribed'
  | 'delivery_verified';

export interface DetailedPushStatus {
  state: DetailedPushUiState;
  supported: boolean;
  permission: NotificationPermission;
  vapidConfigured: boolean;
  vapidReason: string;
  hasBrowserSubscription: boolean;
  backendRegistered: boolean;
  registeredWebDevices: number;
  registeredTotalDevices: number;
  endpointPreview: string;
  iosRequiresHomeScreen: boolean;
}

/**
 * Convert VAPID base64url public key string to Uint8Array for PushManager
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function keysEqual(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const viewA = new Uint8Array(a);
  if (viewA.length !== b.length) return false;
  for (let i = 0; i < viewA.length; i++) {
    if (viewA[i] !== b[i]) return false;
  }
  return true;
}

export const isPushSupported = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (Capacitor.isNativePlatform()) {
    return isNativePushSupported();
  }
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
};

export const isIosDevice = (): boolean => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
};

export const isStandalonePwa = (): boolean => {
  if (typeof window === 'undefined') return false;
  const nav = navigator as any;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    nav.standalone === true
  );
};

export const isIosSafariNotStandalone = (): boolean => {
  return isIosDevice() && !isStandalonePwa();
};

export const getNotificationPermission = (): NotificationPermission => {
  if (typeof window === 'undefined') return 'default';
  if (Capacitor.isNativePlatform()) {
    try {
      const granted = localStorage.getItem('goreflexa_notification_permission_granted') === 'true';
      return granted ? 'granted' : 'default';
    } catch {
      return 'default';
    }
  }
  if (!('Notification' in window)) return 'default';
  return Notification.permission;
};

export const registerServiceWorker = async (): Promise<ServiceWorkerRegistration | null> => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    return registration;
  } catch (error) {
    console.warn('[PushManager] Service Worker registration failed:', error);
    return null;
  }
};

async function fetchServerVapidPublicKey(): Promise<{ publicKey: string | null; error?: string }> {
  try {
    const res = await api.get('/notifications/vapid-public-key');
    const pk = res.data?.data?.publicKey;
    if (typeof pk === 'string' && pk.length >= 80) {
      return { publicKey: pk };
    }
    return {
      publicKey: null,
      error: 'Server VAPID public key is missing or invalid.',
    };
  } catch (err: any) {
    return {
      publicKey: null,
      error:
        err?.response?.data?.message ||
        'Web Push VAPID keys are not configured on the backend server.',
    };
  }
}

async function ensureFreshBrowserSubscription(
  registration: ServiceWorkerRegistration,
  publicKey: string
): Promise<PushSubscription> {
  const convertedKey = urlBase64ToUint8Array(publicKey);
  let subscription = await registration.pushManager.getSubscription();

  // If an existing subscription used a different (rotated/old) VAPID public key, re-subscribe cleanly
  if (subscription) {
    const existingKey = subscription.options?.applicationServerKey;
    if (existingKey && !keysEqual(existingKey, convertedKey)) {
      await subscription.unsubscribe().catch(() => {});
      subscription = null;
    }
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: convertedKey as any,
    });
  }
  return subscription;
}

/**
 * Inspects real browser permission, active PushManager subscription, AND backend registration & VAPID status.
 * Never reports "Active" or "Subscribed" unless both the browser AND backend confirm this device is subscribed.
 */
export const getDetailedPushStatus = async (
  deliveryVerified = false,
  knownEndpoint?: string
): Promise<DetailedPushStatus> => {
  const iosRequiresHomeScreen = isIosSafariNotStandalone();
  const supported = isPushSupported();
  const permission = getNotificationPermission();

  const base: DetailedPushStatus = {
    state: supported ? 'permission_not_granted' : 'unsupported',
    supported,
    permission,
    vapidConfigured: false,
    vapidReason: '',
    hasBrowserSubscription: false,
    backendRegistered: false,
    registeredWebDevices: 0,
    registeredTotalDevices: 0,
    endpointPreview: '',
    iosRequiresHomeScreen,
  };

  if (typeof window === 'undefined' || !supported) {
    return base;
  }

  let currentEndpoint = knownEndpoint || '';
  if (currentEndpoint) {
    base.hasBrowserSubscription = true;
    base.endpointPreview = `${currentEndpoint.slice(0, 36)}...`;
  } else {
    try {
      const reg =
        (await navigator.serviceWorker.getRegistration('/')) ||
        (await navigator.serviceWorker.getRegistration());
      const existingSub = reg ? await reg.pushManager.getSubscription() : null;
      if (existingSub?.endpoint) {
        currentEndpoint = existingSub.endpoint;
        base.hasBrowserSubscription = true;
        base.endpointPreview = `${currentEndpoint.slice(0, 36)}...`;
      }
    } catch {
      // Non-fatal
    }
  }

  try {
    const diagUrl = currentEndpoint
      ? `/notifications/diagnostic-status?endpoint=${encodeURIComponent(currentEndpoint)}`
      : '/notifications/diagnostic-status';
    const res = await api.get(diagUrl);
    const data = res.data?.data;
    const vapid = data?.webPushVapid;
    base.vapidConfigured = Boolean(vapid?.configured);
    base.vapidReason = vapid?.reason || '';
    base.backendRegistered = Boolean(data?.currentDeviceRegistered);
    base.registeredWebDevices = Number(data?.registeredDevices?.webCount || 0);
    base.registeredTotalDevices = Number(data?.registeredDevices?.total || 0);
  } catch (err: any) {
    base.vapidConfigured = false;
    base.vapidReason =
      err?.response?.data?.message || 'Unable to verify backend push configuration.';
  }

  if (!base.vapidConfigured) {
    base.state = 'configuration_error';
  } else if (permission === 'denied') {
    base.state = 'permission_denied';
  } else if (permission !== 'granted') {
    base.state = 'permission_not_granted';
  } else if (!base.hasBrowserSubscription || !base.backendRegistered) {
    base.state = 'granted_not_subscribed';
  } else if (deliveryVerified) {
    base.state = 'delivery_verified';
  } else {
    base.state = 'device_subscribed';
  }

  return base;
};

/**
 * Silently ensures an already-granted browser push subscription is registered and
 * up-to-date with the backend. NEVER calls Notification.requestPermission().
 */
export const syncExistingPushSubscription = async (): Promise<boolean> => {
  if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return false;
  if (!isPushSupported() || Notification.permission !== 'granted') return false;

  try {
    const registration = await registerServiceWorker();
    if (!registration) return false;

    const { publicKey } = await fetchServerVapidPublicKey();
    if (!publicKey) return false;

    const subscription = await ensureFreshBrowserSubscription(registration, publicKey);
    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys) return false;

    await api.post('/notifications/push-subscribe', {
      endpoint: subJson.endpoint,
      keys: {
        p256dh: subJson.keys.p256dh,
        auth: subJson.keys.auth,
      },
      userAgent: navigator.userAgent,
    });
    return true;
  } catch (error) {
    console.warn('[PushManager] Silent push sync warning:', error);
    return false;
  }
};

export const subscribeToPush = async (): Promise<{
  success: boolean;
  message: string;
  endpoint?: string;
}> => {
  if (Capacitor.isNativePlatform()) {
    try {
      const ok = await initNativePush();
      if (ok) {
        return {
          success: true,
          message: 'Native Android notifications enabled successfully!',
        };
      }
      return {
        success: false,
        message: 'Notification permission was denied or dismissed.',
      };
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'Failed to enable native notifications.',
      };
    }
  }

  if (!isPushSupported()) {
    return {
      success: false,
      message: isIosSafariNotStandalone()
        ? 'On iPhone, tap Share in Safari and choose Add to Home Screen to enable notifications.'
        : 'Notifications are not supported on this browser.',
    };
  }

  if (Notification.permission === 'denied') {
    return {
      success: false,
      message:
        'Notifications are blocked in your browser site settings. Allow notifications for GoReflexa in your browser settings.',
    };
  }

  try {
    const permission =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        success: false,
        message: 'Notification permission was not granted.',
      };
    }

    const registration = await registerServiceWorker();
    if (!registration) {
      return { success: false, message: 'Could not enable notifications on this device.' };
    }

    const { publicKey, error: vapidError } = await fetchServerVapidPublicKey();
    if (!publicKey) {
      if (vapidError) console.warn('[PushManager] Server config warning:', vapidError);
      return {
        success: false,
        message: 'Notifications are temporarily unavailable.',
      };
    }

    const subscription = await ensureFreshBrowserSubscription(registration, publicKey);
    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys) {
      return { success: false, message: 'Could not complete notification setup on this device.' };
    }

    await api.post('/notifications/push-subscribe', {
      endpoint: subJson.endpoint,
      keys: {
        p256dh: subJson.keys.p256dh,
        auth: subJson.keys.auth,
      },
      userAgent: navigator.userAgent,
    });

    return {
      success: true,
      message: 'Notifications enabled.',
      endpoint: subJson.endpoint,
    };
  } catch (error: any) {
    console.error('[PushManager] Error subscribing:', error);
    return {
      success: false,
      message: 'Could not enable notifications right now. Please try again.',
    };
  }
};

export const sendTestPushNotification = async (): Promise<{
  success: boolean;
  verified: boolean;
  deliveredCount: number;
  message: string;
}> => {
  try {
    const res = await api.post('/notifications/test-push');
    const data = res.data?.data || {};
    const deliveredCount = Number(data.deliveredCount || 0);
    const verified = Boolean(data.verified && deliveredCount > 0);
    return {
      success: Boolean(res.data?.success && verified),
      verified,
      deliveredCount,
      message: verified ? 'Test notification sent.' : 'Could not deliver test notification.',
    };
  } catch (err: any) {
    console.warn('[PushManager] Test push error:', err?.response?.data?.message || err?.message);
    return {
      success: false,
      verified: false,
      deliveredCount: 0,
      message: 'Could not deliver test notification.',
    };
  }
};

export const unsubscribeFromPush = async (): Promise<{ success: boolean; message: string }> => {
  if (Capacitor.isNativePlatform()) {
    await unregisterNativePush();
    return {
      success: true,
      message: 'Notifications turned off.',
    };
  }

  if (!isPushSupported()) {
    return { success: true, message: 'Not supported' };
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();

    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();

      try {
        await api.post('/notifications/push-unsubscribe', { endpoint });
      } catch {
        // Non-fatal
      }
    }

    return {
      success: true,
      message: 'Notifications turned off.',
    };
  } catch (error: any) {
    return {
      success: false,
      message: 'Could not turn off notifications right now.',
    };
  }
};
