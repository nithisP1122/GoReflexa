'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Sparkles, RefreshCw, X, AlertTriangle } from 'lucide-react';
import { CLIENT_BUILD_ID, CLIENT_APP_VERSION } from '../utils/appVersion';
import { evaluateWebUpdateDecision, WebVersionManifest } from '../utils/appUpdateChecker';

const DISMISSED_WEB_BUILD_KEY = 'goreflexa_dismissed_web_build';

interface VersionManifest {
  buildId?: string;
  version?: string;
  message?: string;
}

function hasActiveUnsavedWork(): boolean {
  if (typeof document === 'undefined') return false;

  // 1. Active camera / recording / active voice or video call
  if (
    document.querySelector('[data-testid="camera-capture-modal"]') ||
    document.body.hasAttribute('data-in-call')
  ) {
    return true;
  }

  // 2. Non-empty visible textarea (unsaved post, comment, or message draft)
  const textareas = Array.from(document.querySelectorAll('textarea'));
  for (const ta of textareas) {
    if (ta.offsetParent !== null && ta.value.trim().length > 0) {
      return true;
    }
  }

  return false;
}

export const WebUpdateNotification: React.FC = () => {
  const [updateReady, setUpdateReady] = useState(false);
  const [latestBuildId, setLatestBuildId] = useState<string>('');
  const [dismissedBuildId, setDismissedBuildId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return sessionStorage.getItem(DISMISSED_WEB_BUILD_KEY) || '';
    } catch {
      return '';
    }
  });
  const dismissedBuildIdRef = useRef<string>(dismissedBuildId);
  dismissedBuildIdRef.current = dismissedBuildId;
  const [unsavedWarning, setUnsavedWarning] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const lastVersionCheckAtRef = useRef<number>(0);

  const checkLiveVersion = useCallback(async (force = false) => {
    if (typeof window === 'undefined' || CLIENT_BUILD_ID === '20261222-dev') return;
    if (isRefreshing) return;
    const now = Date.now();
    if (!force && now - lastVersionCheckAtRef.current < 60_000) return;
    lastVersionCheckAtRef.current = now;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store',
          Pragma: 'no-cache',
        },
      });
      if (!res.ok) return;
      const manifest = (await res.json()) as WebVersionManifest;
      const decision = evaluateWebUpdateDecision({
        clientBuildId: CLIENT_BUILD_ID,
        clientVersion: CLIENT_APP_VERSION,
        serverManifest: manifest,
        dismissedBuildId: dismissedBuildIdRef.current,
      });

      if (decision.shouldClearDismissal) {
        try {
          sessionStorage.removeItem(DISMISSED_WEB_BUILD_KEY);
        } catch {}
        dismissedBuildIdRef.current = '';
        setDismissedBuildId('');
      }

      if (!decision.updateAvailable) {
        if (decision.isUpToDate) {
          setUpdateReady(false);
        }
        return;
      }

      // Yield cleanly if a full-screen native APK modal is currently displayed
      if (typeof document !== 'undefined' && document.querySelector('[data-testid="app-update-modal"]')) {
        return;
      }

      setLatestBuildId(decision.latestBuildId);
      setUpdateReady(true);
    } catch {
      // Offline / transient network errors should never trigger a false popup
    }
  }, [isRefreshing]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const initialTimer = setTimeout(() => checkLiveVersion(true), 1200);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkLiveVersion(true);
      }
    }, 120_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkLiveVersion(false);
      }
    };

    const onThrottledCheck = () => {
      checkLiveVersion(false);
    };

    const onSwWaiting = (evt: Event) => {
      const sw = (evt as CustomEvent<{ worker?: ServiceWorker }>)?.detail?.worker;
      if (sw) waitingWorkerRef.current = sw;
      // Verify live manifest before displaying the popup
      checkLiveVersion(true);
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onThrottledCheck);
    window.addEventListener('online', onThrottledCheck);
    window.addEventListener('goreflexa_sw_update_waiting', onSwWaiting);

    let appStateHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) checkLiveVersion(false);
      })
        .then((handle) => {
          appStateHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onThrottledCheck);
      window.removeEventListener('online', onThrottledCheck);
      window.removeEventListener('goreflexa_sw_update_waiting', onSwWaiting);
      appStateHandle?.remove().catch(() => {});
    };
  }, [checkLiveVersion]);

  const performSafeRefresh = async (force = false) => {
    if (!force && hasActiveUnsavedWork()) {
      setUnsavedWarning(true);
      return;
    }

    setIsRefreshing(true);
    try {
      sessionStorage.removeItem(DISMISSED_WEB_BUILD_KEY);
    } catch {}
    try {
      if (waitingWorkerRef.current) {
        waitingWorkerRef.current.postMessage({ type: 'SKIP_WAITING' });
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith('goreflexa-'))
            .map((k) => caches.delete(k))
        );
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs.map((r) => {
            if (r.waiting) r.waiting.postMessage({ type: 'SKIP_WAITING' });
            return r.update().catch(() => {});
          })
        );
      }
      // Refresh HTTP cache entry for current document without losing auth storage
      await fetch(window.location.href, { cache: 'reload' }).catch(() => {});
    } catch {
      // Proceed cleanly to reload
    }
    window.location.reload();
  };

  if (!updateReady) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="web-update-banner"
      className="fixed bottom-20 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-[360px] z-[60] rounded-2xl border border-[#174F4B]/30 bg-[#FAF7F0] p-4 shadow-[0_14px_34px_-6px_rgba(23,79,75,0.22)] animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DCE7DF] text-[#174F4B]">
          {unsavedWarning ? (
            <AlertTriangle className="h-5 w-5 text-[#D97706]" />
          ) : (
            <Sparkles className="h-5 w-5" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-[#263746] leading-snug">
            A new GoReflexa experience is ready!
          </p>
          <p className="mt-1 text-xs text-[#48565C] leading-relaxed">
            {unsavedWarning
              ? 'You have an active camera, call, or unsaved text. Finish first or tap Refresh Anyway.'
              : 'Refresh safely to enjoy the latest visual clarity and Moments improvements — no APK download required.'}
          </p>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              data-testid="web-update-now-btn"
              disabled={isRefreshing}
              onClick={() => performSafeRefresh(unsavedWarning)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-3.5 py-2 text-xs font-bold text-[#FAF7F0] transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>
                {isRefreshing
                  ? 'Updating...'
                  : unsavedWarning
                  ? 'Refresh Anyway'
                  : 'Update Now'}
              </span>
            </button>

            <button
              type="button"
              data-testid="web-update-later-btn"
              disabled={isRefreshing}
              onClick={() => {
                try {
                  if (latestBuildId) sessionStorage.setItem(DISMISSED_WEB_BUILD_KEY, latestBuildId);
                } catch {}
                setDismissedBuildId(latestBuildId);
                setUpdateReady(false);
                setUnsavedWarning(false);
              }}
              className="rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] hover:bg-[#DCE7DF]/60 px-3 py-2 text-xs font-semibold text-[#263746] transition cursor-pointer"
            >
              Later
            </button>
          </div>
        </div>

        <button
          type="button"
          aria-label="Dismiss update notification"
          onClick={() => {
            try {
              if (latestBuildId) sessionStorage.setItem(DISMISSED_WEB_BUILD_KEY, latestBuildId);
            } catch {}
            setDismissedBuildId(latestBuildId);
            setUpdateReady(false);
            setUnsavedWarning(false);
          }}
          className="rounded-lg p-1 text-[#48565C] hover:bg-[#DCE7DF]/60 hover:text-[#263746] transition cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
