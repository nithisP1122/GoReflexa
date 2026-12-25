'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { AlarmClock, BellOff, Clock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { alarmService, AlarmItem } from '../services/alarmService';
import { createRealtimeSubscription } from '../utils/realtimeClient';
import { getShellBootstrap } from '../utils/shellBootstrap';
import { playToneSound, loadCachedSoundPreferences, getToneMeta } from '../utils/soundLibrary';
import {
  syncNativeHabitAlarms,
  cancelNativeHabitAlarm,
  stopNativeRingingAlarm,
  consumePendingNativeAlarmActions,
} from '../utils/nativeNotifications';

export function playAlarmSoundPattern(
  sound: string = 'morning_horizon',
  volume?: number,
  vibrate?: boolean
): () => void {
  const cached = loadCachedSoundPreferences();
  const resolvedVol = typeof volume === 'number' ? Math.max(0, Math.min(1, volume)) : cached.alarmVolume;
  const resolvedVib = typeof vibrate === 'boolean' ? vibrate : cached.alarmVibrate;
  return playToneSound({
    toneId: sound || cached.alarmSound,
    volume: resolvedVol,
    loop: true,
    vibrate: resolvedVib,
    isAlarm: true,
    exclusive: true,
  });
}

export const AlarmManager: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [alarms, setAlarms] = useState<AlarmItem[]>([]);
  const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
  const [acknowledging, setAcknowledging] = useState(false);

  const stopSoundRef = useRef<(() => void) | null>(null);
  const triggeredKeysRef = useRef<Set<string>>(new Set());

  const stopRingingSound = useCallback(() => {
    if (stopSoundRef.current) {
      stopSoundRef.current();
      stopSoundRef.current = null;
    }
  }, []);

  const syncAlarmsToNative = useCallback((list: AlarmItem[]) => {
    const mapped = (list || [])
      .filter((a) => a && a._id && a.scheduledAt)
      .map((a) => ({
        alarmId: a._id,
        title: a.title,
        note: a.note || "It's time for your scheduled habit.",
        sound: a.sound || 'morning_horizon',
        customSoundUri: a.customSoundUri || '',
        customSoundName: a.customSoundName || '',
        volume: typeof a.volume === 'number' ? a.volume : 1.0,
        vibrate: a.vibrate !== false,
        isEnabled: a.isEnabled !== false,
        repeatDays: Array.isArray(a.repeatDays) ? a.repeatDays : [],
        time: a.time,
        timezone: a.timezone,
        scheduledAt: new Date(a.scheduledAt),
      }));
    syncNativeHabitAlarms(mapped)
      .then((res) => {
        if (!res.ok && typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('goreflexa_alarm_sync_error', {
              detail: { error: res.error || 'Failed to synchronize alarms with device scheduler.' },
            })
          );
        }
      })
      .catch((err) => {
        console.warn('[AlarmManager] Native alarm sync failed:', err?.message || err);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('goreflexa_alarm_sync_error', {
              detail: { error: 'Failed to synchronize alarms with device scheduler.' },
            })
          );
        }
      });
  }, []);

  const fetchAlarms = useCallback(async () => {
    if (!isAuthenticated) {
      setAlarms([]);
      syncNativeHabitAlarms([]).catch(() => {});
      return;
    }
    try {
      // Reconcile any Snooze/Dismiss actions performed on the Android lock screen while app was closed
      const pendingNativeActions = consumePendingNativeAlarmActions();
      if (pendingNativeActions.length > 0) {
        for (const item of pendingNativeActions) {
          if (item?.alarmId && (item.action === 'snooze' || item.action === 'dismiss')) {
            await alarmService.acknowledgeAlarm(item.alarmId, item.action, 5).catch(() => {});
          }
        }
      }

      const list = await alarmService.getAlarms();
      setAlarms(list);
      // Pre-schedule every enabled future alarm in Android's native AlarmManager (lock-screen/closed-app safe)
      syncAlarmsToNative(list);
    } catch {
      // non-blocking
    }
  }, [isAuthenticated, syncAlarmsToNative]);

  const triggerAlarmUI = useCallback(
    (alarm: AlarmItem) => {
      const scheduledMs = new Date(alarm.scheduledAt).getTime();
      const key = `${alarm._id}:${Number.isNaN(scheduledMs) ? alarm.scheduledAt : Math.floor(scheduledMs / 60000)}`;
      if (triggeredKeysRef.current.has(key)) return;
      triggeredKeysRef.current.add(key);

      stopRingingSound();
      setRingingAlarm(alarm);

      // Avoid double audio when native Android AlarmManager/RingtonePlayerManager is already playing
      const hasNativeBridge =
        typeof window !== 'undefined' && Boolean((window as any).GoReflexaNative);
      if (!hasNativeBridge) {
        stopSoundRef.current = playAlarmSoundPattern(
          alarm.sound || 'morning_horizon',
          typeof alarm.volume === 'number' ? alarm.volume : undefined,
          typeof alarm.vibrate === 'boolean' ? alarm.vibrate : undefined
        );
      }

      // Show persistent notification while alarm is active (web browsers)
      if (
        !hasNativeBridge &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const n = new Notification(`Habit Alarm: ${alarm.title}`, {
            body: alarm.note || `It's time for your scheduled habit (${getToneMeta(alarm.sound, 'morning_horizon').name}).`,
            icon: '/icon-192.png',
            tag: `goreflexa-alarm-${alarm._id}`,
            requireInteraction: true,
          });
          n.onclick = () => {
            window.focus();
            n.close();
          };
        } catch {
          // ignore notification API errors
        }
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('goreflexa_alarm_ringing', { detail: { alarm } }));
      }
    },
    [stopRingingSound]
  );

  // Sync alarms on mount & whenever alarms page dispatches an update
  useEffect(() => {
    if (!isAuthenticated) {
      setAlarms([]);
      setRingingAlarm(null);
      stopRingingSound();
      return;
    }

    // Hydrate from shared shell-bootstrap first to avoid an extra startup /alarms request
    let lastSyncAt = 0;
    const syncAlarmsIfStale = (force = false) => {
      if (!force && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (!force && now - lastSyncAt < 30000) return;
      lastSyncAt = now;
      fetchAlarms();
    };

    const initialTimer = setTimeout(() => {
      getShellBootstrap().then((boot) => {
        if (boot) {
          lastSyncAt = Date.now();
          setAlarms(boot.alarms);
          syncAlarmsToNative(boot.alarms);
        } else {
          syncAlarmsIfStale(true);
        }
      });
    }, 600);

    // Alarms change infrequently and fire locally on the 1s timer + realtime alarm_triggered;
    // use a 3-minute visible-tab resync + immediate sync on focus/visibility/local mutation.
    const syncTimer = setInterval(() => {
      syncAlarmsIfStale(false);
    }, 180000);

    const onUpdated = () => syncAlarmsIfStale(true);
    const onFocusOrVisible = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncAlarmsIfStale(false);
      }
    };
    window.addEventListener('goreflexa_alarms_updated', onUpdated);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(syncTimer);
      window.removeEventListener('goreflexa_alarms_updated', onUpdated);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [isAuthenticated, fetchAlarms, stopRingingSound]);

  // Listen for realtime alarm_triggered events from backend scheduler
  useEffect(() => {
    const uid = user?.id || (user as any)?._id;
    if (!isAuthenticated || !uid || typeof window === 'undefined') return;

    const token = localStorage.getItem('token');
    const sub = createRealtimeSubscription(uid, token);

    sub.on('alarm_triggered', (payload: any) => {
      const alarm: AlarmItem = payload?.alarm || {
        _id: payload?.alarmId || String(Date.now()),
        userId: uid,
        title: payload?.title || 'Habit Alarm',
        note: payload?.note || '',
        scheduledAt: payload?.scheduledAt || new Date().toISOString(),
        repeatDays: payload?.repeatDays || [],
        isEnabled: true,
        sound: payload?.sound || 'morning_horizon',
        volume: typeof payload?.volume === 'number' ? payload.volume : undefined,
        vibrate: typeof payload?.vibrate === 'boolean' ? payload.vibrate : undefined,
        customSoundUri: payload?.customSoundUri || '',
        customSoundName: payload?.customSoundName || '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      triggerAlarmUI(alarm);
      fetchAlarms();
    });

    return () => {
      sub.disconnect();
    };
  }, [isAuthenticated, user?.id, (user as any)?._id, triggerAlarmUI, fetchAlarms]);

  // Local 1-second timer so alarms ring immediately at the exact scheduled second
  useEffect(() => {
    if (!isAuthenticated || alarms.length === 0) return;

    const interval = setInterval(() => {
      const nowMs = Date.now();
      for (const alarm of alarms) {
        if (!alarm.isEnabled) continue;
        const scheduledMs = new Date(alarm.scheduledAt).getTime();
        if (Number.isNaN(scheduledMs)) continue;

        // Fire if within [0, 5 minutes] past scheduled time (avoid firing very old missed alarms repeatedly)
        const diffMs = nowMs - scheduledMs;
        if (diffMs >= 0 && diffMs <= 5 * 60 * 1000) {
          const lastMs = alarm.lastTriggeredAt ? new Date(alarm.lastTriggeredAt).getTime() : 0;
          if (!lastMs || lastMs < scheduledMs) {
            triggerAlarmUI(alarm);
            break;
          }
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isAuthenticated, alarms, triggerAlarmUI]);

  useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const alarmId = params.get('alarmId');
    const alarmAction = params.get('alarmAction');
    if (alarmId && (alarmAction === 'snooze' || alarmAction === 'dismiss')) {
      params.delete('alarmId');
      params.delete('alarmAction');
      const nextUrl = params.toString() ? `${window.location.pathname}?${params.toString()}` : window.location.pathname;
      window.history.replaceState({}, '', nextUrl);
      stopRingingSound();
      stopNativeRingingAlarm(alarmId);
      setRingingAlarm(null);
      if (alarmAction === 'dismiss') {
        cancelNativeHabitAlarm(alarmId).catch(() => {});
      }
      alarmService.acknowledgeAlarm(alarmId, alarmAction, 5).then(() => fetchAlarms()).catch(() => {});
    }
  }, [isAuthenticated, stopRingingSound, fetchAlarms]);

  useEffect(() => {
    return () => stopRingingSound();
  }, [stopRingingSound]);

  const handleAcknowledge = async (action: 'dismiss' | 'snooze') => {
    if (!ringingAlarm || acknowledging) return;
    setAcknowledging(true);
    stopRingingSound();
    const currentAlarm = ringingAlarm;
    setRingingAlarm(null);
    stopNativeRingingAlarm(currentAlarm._id);
    if (action === 'dismiss') {
      cancelNativeHabitAlarm(currentAlarm._id).catch(() => {});
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.getNotifications({ tag: `goreflexa-alarm-${currentAlarm._id}` }))
        .then((list) => list?.forEach((n) => n.close()))
        .catch(() => {});
    }
    try {
      await alarmService.acknowledgeAlarm(currentAlarm._id, action, 5);
      await fetchAlarms();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('goreflexa_alarms_updated'));
      }
    } catch {
      // ignore if already dismissed
    } finally {
      setAcknowledging(false);
    }
  };

  if (!ringingAlarm) return null;

  return (
    <div
      data-testid="alarm-ringing-modal"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-sm rounded-3xl border border-[#174F4B]/50 bg-[#FAF7F0] p-6 text-center shadow-2xl space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#174F4B]/15 border border-[#174F4B]/40 text-[#174F4B] animate-pulse">
          <AlarmClock className="h-8 w-8" />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#174F4B]">
            Alarm Ringing
          </p>
          <h3 className="text-xl font-bold text-[#263746]">{ringingAlarm.title}</h3>
          {ringingAlarm.note && (
            <p className="text-xs text-[#48565C] leading-relaxed">{ringingAlarm.note}</p>
          )}
          <p className="text-xs font-medium text-[#174F4B] pt-1">
            {new Date(ringingAlarm.scheduledAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>

        <div className="flex items-center gap-2.5 pt-2">
          <button
            type="button"
            disabled={acknowledging}
            onClick={() => handleAcknowledge('snooze')}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-[#E3DDD0] bg-[#DCE7DF]/55 hover:bg-[#DCE7DF]/70 py-2.5 text-xs font-bold text-[#263746] transition cursor-pointer disabled:opacity-50"
          >
            <Clock className="h-4 w-4 text-[#48565C]" />
            Snooze 5m
          </button>
          <button
            type="button"
            disabled={acknowledging}
            onClick={() => handleAcknowledge('dismiss')}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] py-2.5 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
          >
            <BellOff className="h-4 w-4" />
            Dismiss
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleAcknowledge('dismiss')}
          className="absolute top-4 right-4 p-1.5 rounded-full text-[#48565C] hover:text-[#263746]"
          aria-label="Close alarm"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
