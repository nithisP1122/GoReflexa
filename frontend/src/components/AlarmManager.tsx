'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { AlarmClock, BellOff, Clock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { alarmService, AlarmItem } from '../services/alarmService';
import { createRealtimeSubscription } from '../utils/realtimeClient';
import { playToneSound, loadCachedSoundPreferences, getToneMeta } from '../utils/soundLibrary';
import { scheduleNativeHabitAlarm, cancelNativeHabitAlarm } from '../utils/nativeNotifications';

export function playAlarmSoundPattern(
  sound: string = 'morning_horizon',
  volume?: number,
  vibrate?: boolean
): () => void {
  const cached = loadCachedSoundPreferences();
  const resolvedVol = typeof volume === 'number' ? Math.max(0.1, Math.min(1, volume)) : cached.alarmVolume;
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

  const fetchAlarms = useCallback(async () => {
    if (!isAuthenticated) {
      setAlarms([]);
      return;
    }
    try {
      const list = await alarmService.getAlarms();
      setAlarms(list);
    } catch {
      // non-blocking
    }
  }, [isAuthenticated]);

  const triggerAlarmUI = useCallback(
    (alarm: AlarmItem) => {
      const key = `${alarm._id}:${alarm.scheduledAt}`;
      if (triggeredKeysRef.current.has(key)) return;
      triggeredKeysRef.current.add(key);

      stopRingingSound();
      setRingingAlarm(alarm);
      stopSoundRef.current = playAlarmSoundPattern(
        alarm.sound || 'morning_horizon',
        typeof alarm.volume === 'number' ? alarm.volume : undefined,
        typeof alarm.vibrate === 'boolean' ? alarm.vibrate : undefined
      );

      // Show persistent notification while alarm is active
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          const n = new Notification(`Alarm: ${alarm.title}`, {
            body: alarm.note || `Your GoReflexa habit alarm (${getToneMeta(alarm.sound, 'morning_horizon').name}) is ringing.`,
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

      // Schedule native Android exact alarm notification if on Capacitor
      scheduleNativeHabitAlarm({
        alarmId: alarm._id,
        title: alarm.title,
        note: alarm.note || 'Habit alarm ringing',
        sound: alarm.sound || 'morning_horizon',
        scheduledAt: new Date(Date.now() + 50),
      }).catch(() => {});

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

    fetchAlarms();
    const syncTimer = setInterval(fetchAlarms, 30000);

    const onUpdated = () => fetchAlarms();
    window.addEventListener('goreflexa_alarms_updated', onUpdated);

    return () => {
      clearInterval(syncTimer);
      window.removeEventListener('goreflexa_alarms_updated', onUpdated);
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
        title: payload?.title || 'Alarm',
        note: payload?.note || '',
        scheduledAt: payload?.scheduledAt || new Date().toISOString(),
        repeatDays: payload?.repeatDays || [],
        isEnabled: true,
        sound: payload?.sound || 'gentle',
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
      setRingingAlarm(null);
      cancelNativeHabitAlarm(alarmId).catch(() => {});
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
    cancelNativeHabitAlarm(currentAlarm._id).catch(() => {});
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
      <div className="w-full max-w-sm rounded-3xl border border-[#A63D46]/50 bg-[#141416] p-6 text-center shadow-2xl space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#A63D46]/15 border border-[#A63D46]/40 text-[#A63D46] animate-pulse">
          <AlarmClock className="h-8 w-8" />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#A63D46]">
            Alarm Ringing
          </p>
          <h3 className="text-xl font-bold text-white">{ringingAlarm.title}</h3>
          {ringingAlarm.note && (
            <p className="text-xs text-[#8A8D93] leading-relaxed">{ringingAlarm.note}</p>
          )}
          <p className="text-xs font-medium text-[#A63D46] pt-1">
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
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] hover:bg-[#222226] py-2.5 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
          >
            <Clock className="h-4 w-4 text-[#8A8D93]" />
            Snooze 5m
          </button>
          <button
            type="button"
            disabled={acknowledging}
            onClick={() => handleAcknowledge('dismiss')}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] py-2.5 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
          >
            <BellOff className="h-4 w-4" />
            Dismiss
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleAcknowledge('dismiss')}
          className="absolute top-4 right-4 p-1.5 rounded-full text-[#8A8D93] hover:text-white"
          aria-label="Close alarm"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
