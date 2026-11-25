'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, X, Check, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  isPushSupported,
  getNotificationPermission,
  subscribeToPush,
  syncExistingPushSubscription,
} from '../utils/pushManager';
import {
  isNativeNotificationSupported,
  isNativePushSupported,
  initNativePush,
  requestNativeNotificationPermissions,
  getDetailedNativePermissionStatus,
  scheduleDailyProofReminder,
} from '../utils/nativeNotifications';

const PROMPT_SEEN_KEY = 'goreflexa_notification_prompt_seen_v2';

export function NotificationPermissionPrompt() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [showPrompt, setShowPrompt] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const hasEvaluatedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || isLoading || !isAuthenticated) return;
    if (hasEvaluatedRef.current) return;
    hasEvaluatedRef.current = true;

    let timer: ReturnType<typeof setTimeout> | null = null;

    const evaluateOnce = async () => {
      const isNative = isNativeNotificationSupported() || isNativePushSupported();

      if (isNative) {
        const detailed = await getDetailedNativePermissionStatus();
        if (detailed.isGranted) {
          initNativePush(router).catch(() => {});
          return;
        }
        if (detailed.status === 'denied') return;

        const alreadySeen =
          localStorage.getItem(PROMPT_SEEN_KEY) === 'true' ||
          localStorage.getItem('goreflexa_push_prompt_dismissed') === 'true' ||
          localStorage.getItem('goreflexa_notification_onboarding_shown') === 'true';
        if (alreadySeen) return;

        timer = setTimeout(() => {
          try {
            localStorage.setItem(PROMPT_SEEN_KEY, 'true');
            localStorage.setItem('goreflexa_notification_onboarding_shown', 'true');
          } catch {}
          setShowPrompt(true);
        }, 2500);
        return;
      }

      // Standard Web Push
      if (!isPushSupported()) return;
      const perm = getNotificationPermission();

      // Granted: never prompt again, silently sync push subscription so closed-tab push works
      if (perm === 'granted') {
        syncExistingPushSubscription().catch(() => {});
        return;
      }

      // Denied: respect user choice and never ask again
      if (perm === 'denied') {
        return;
      }

      // Default: show a single helpful one-time in-app explanation; never repeat on refresh/navigation
      const alreadySeen =
        localStorage.getItem(PROMPT_SEEN_KEY) === 'true' ||
        localStorage.getItem('goreflexa_push_prompt_dismissed') === 'true' ||
        localStorage.getItem('goreflexa_notification_onboarding_shown') === 'true';
      if (alreadySeen) return;

      timer = setTimeout(() => {
        try {
          localStorage.setItem(PROMPT_SEEN_KEY, 'true');
          localStorage.setItem('goreflexa_notification_onboarding_shown', 'true');
        } catch {}
        setShowPrompt(true);
      }, 2500);
    };

    evaluateOnce();

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isAuthenticated, isLoading, router]);

  const handleEnable = async () => {
    setLoading(true);
    setResultMessage(null);

    try {
      localStorage.setItem(PROMPT_SEEN_KEY, 'true');
      localStorage.setItem('goreflexa_push_prompt_dismissed', 'true');
      localStorage.setItem('goreflexa_notification_onboarding_shown', 'true');
    } catch {}

    const isNative = isNativeNotificationSupported() || isNativePushSupported();
    if (isNative) {
      const granted = await requestNativeNotificationPermissions(router);
      if (granted) {
        await scheduleDailyProofReminder();
        setResultMessage('Notifications enabled! You can manage them anytime in Settings.');
      } else {
        setResultMessage('Notifications not enabled. You can manage them anytime in Settings.');
      }
      setLoading(false);
      setTimeout(() => setShowPrompt(false), 2200);
      return;
    }

    try {
      const res = await subscribeToPush();
      setResultMessage(res.message);
    } catch {
      setResultMessage('Failed to enable browser notifications.');
    } finally {
      setLoading(false);
      setTimeout(() => setShowPrompt(false), 2400);
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    try {
      localStorage.setItem(PROMPT_SEEN_KEY, 'true');
      localStorage.setItem('goreflexa_push_prompt_dismissed', 'true');
      localStorage.setItem('goreflexa_notification_onboarding_shown', 'true');
    } catch {}
  };

  if (!showPrompt) return null;

  return (
    <div
      data-testid="notification-permission-prompt"
      className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 max-w-sm w-[calc(100vw-2rem)] sm:w-full bg-[#141416] rounded-3xl shadow-2xl border border-[#2C2D31] p-5 text-white animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="h-10 w-10 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-[#A63D46] flex items-center justify-center shrink-0">
          <Bell className="h-5 w-5" />
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          data-testid="notification-prompt-dismiss"
          className="text-[#8A8D93] hover:text-white transition p-1 cursor-pointer"
          aria-label="Dismiss notification prompt"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <h3 className="font-bold text-sm text-white mb-1 font-serif">
        Stay Updated with GoReflexa Alerts
      </h3>
      <p className="text-xs text-[#8A8D93] leading-relaxed mb-4">
        Enable notifications to receive alerts for messages, calls, friend requests, Huddles, and habit alarms. You can change this anytime in Settings.
      </p>

      {resultMessage ? (
        <div className="p-3 rounded-2xl bg-[#0B0B0C] border border-[#2C2D31] text-xs text-[#E5A3A9] flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#A63D46] shrink-0" />
          <span>{resultMessage}</span>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleEnable}
            disabled={loading}
            data-testid="notification-prompt-enable"
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] disabled:opacity-50 text-white text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{loading ? 'Enabling...' : 'Enable Notifications'}</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="py-2.5 px-3 rounded-xl border border-[#2C2D31] text-[#8A8D93] hover:text-white text-xs font-semibold transition cursor-pointer"
          >
            Not Now
          </button>
        </div>
      )}
    </div>
  );
}
