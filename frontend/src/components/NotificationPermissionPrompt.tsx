'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import {
  isPushSupported,
  getNotificationPermission,
  syncExistingPushSubscription,
} from '../utils/pushManager';
import {
  isNativeNotificationSupported,
  isNativePushSupported,
  initNativePush,
  getDetailedNativePermissionStatus,
  syncPendingNativeFcmToken,
} from '../utils/nativeNotifications';

/**
 * Silent notification & deep-link lifecycle synchronizer.
 *
 * Intentionally does NOT trigger OS permission popups or floating prompts on app launch:
 * - If notification permission is already granted, silently initializes push listeners,
 *   channels, and token sync.
 * - If permission has not been granted yet, waits for the user to opt in contextually
 *   inside Settings → Notifications or Habit Alarms (where the purpose is clearly explained).
 * - Never nags users after permission denial.
 */
export function NotificationPermissionPrompt() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const hasEvaluatedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || isLoading || !isAuthenticated) return;

    const handleNativePermChanged = (evt: any) => {
      const detail = evt?.detail;
      if (detail?.granted) {
        initNativePush(router).catch(() => {});
        syncPendingNativeFcmToken().catch(() => {});
      }
    };

    const handleNativeDeepLink = (evt: any) => {
      const path = evt?.detail?.path;
      if (typeof path === 'string' && path.startsWith('/')) {
        router.push(path);
      }
    };

    // Consume any pending notification deep link from cold-start Android launch
    try {
      const bridge = (window as any).GoReflexaNative;
      if (bridge && typeof bridge.consumePendingDeepLink === 'function') {
        const pendingPath = bridge.consumePendingDeepLink();
        if (typeof pendingPath === 'string' && pendingPath.startsWith('/')) {
          router.push(pendingPath);
        }
      }
    } catch {}

    window.addEventListener('goreflexa_native_notif_permission_changed', handleNativePermChanged);
    window.addEventListener('goreflexa_native_deep_link', handleNativeDeepLink);
    return () => {
      window.removeEventListener('goreflexa_native_notif_permission_changed', handleNativePermChanged);
      window.removeEventListener('goreflexa_native_deep_link', handleNativeDeepLink);
    };
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (typeof window === 'undefined' || isLoading || !isAuthenticated) return;
    if (hasEvaluatedRef.current) return;
    hasEvaluatedRef.current = true;

    const syncIfAlreadyGranted = async () => {
      const isNative =
        isNativeNotificationSupported() ||
        isNativePushSupported() ||
        Boolean((window as any).GoReflexaNative?.getNotificationPermissionState);

      if (isNative) {
        const detailed = await getDetailedNativePermissionStatus();
        if (detailed.isGranted) {
          initNativePush(router).catch(() => {});
          syncPendingNativeFcmToken().catch(() => {});
        }
        return;
      }

      if (!isPushSupported()) return;
      if (getNotificationPermission() === 'granted') {
        syncExistingPushSubscription().catch(() => {});
      }
    };

    syncIfAlreadyGranted();
  }, [isAuthenticated, isLoading, router]);

  return null;
}
