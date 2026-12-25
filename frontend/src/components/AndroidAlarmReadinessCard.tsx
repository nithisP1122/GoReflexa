'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Bell,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  getNativeAlarmReadiness,
  getDetailedNativePermissionStatus,
  NativeAlarmReadinessState,
  openAppDetailsSettings,
  openBatteryOptimizationSettings,
  openDeviceNotificationSettings,
  openExactAlarmSettings,
  openFullScreenIntentSettings,
  requestNativeNotificationPermissions,
} from '../utils/nativeNotifications';

interface AndroidAlarmReadinessCardProps {
  /** When true (e.g. inside Settings), shows a compact verified badge even when all checks pass. */
  showWhenReady?: boolean;
}

export const AndroidAlarmReadinessCard: React.FC<AndroidAlarmReadinessCardProps> = ({
  showWhenReady = false,
}) => {
  const [readiness, setReadiness] = useState<NativeAlarmReadinessState | null>(null);
  const [canRequestNotif, setCanRequestNotif] = useState<boolean>(true);
  const [requestingNotif, setRequestingNotif] = useState<boolean>(false);

  const refresh = useCallback(async () => {
    const state = getNativeAlarmReadiness();
    setReadiness(state);
    if (state?.supported && !state.notificationsGranted) {
      const detailed = await getDetailedNativePermissionStatus();
      setCanRequestNotif(detailed.canRequest);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onFocusOrVisible = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        refresh();
      }
    };
    const onPermChanged = () => refresh();

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    window.addEventListener('goreflexa_native_notif_permission_changed', onPermChanged);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.removeEventListener('goreflexa_native_notif_permission_changed', onPermChanged);
    };
  }, [refresh]);

  if (!readiness || !readiness.supported) {
    return null;
  }

  const needsNotifications = !readiness.notificationsGranted;
  const needsExactAlarms = !readiness.canScheduleExactAlarms;
  const needsFullScreen = (readiness.sdkInt ?? 0) >= 34 && !readiness.canUseFullScreenIntent;
  const needsBattery = !readiness.ignoringBatteryOptimizations;

  const allReady = !needsNotifications && !needsExactAlarms && !needsFullScreen && !needsBattery;

  if (allReady) {
    if (!showWhenReady) return null;
    return (
      <div
        data-testid="android-alarm-readiness-ok"
        className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5 flex items-center gap-3"
      >
        <ShieldCheck className="h-5 w-5 text-[#174F4B] shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#263746]">
            Device Ready for Background Alarms &amp; Notifications
          </p>
          <p className="text-[11px] text-[#48565C] mt-0.5">
            Notifications, exact habit alarms, lock-screen alerts, and unrestricted battery are enabled on this device.
          </p>
        </div>
      </div>
    );
  }

  const manufacturerLabel = (readiness.manufacturer || '').toLowerCase();
  const isMotorola = manufacturerLabel.includes('motorola') || manufacturerLabel.includes('moto');

  const handleRequestNotifications = async () => {
    setRequestingNotif(true);
    try {
      const granted = await requestNativeNotificationPermissions();
      if (!granted) {
        const latest = await getDetailedNativePermissionStatus();
        setCanRequestNotif(latest.canRequest);
        if (!latest.canRequest) {
          openDeviceNotificationSettings();
        }
      }
      await refresh();
    } finally {
      setRequestingNotif(false);
    }
  };

  return (
    <div
      data-testid="alarm-android-readiness-banner"
      className="rounded-2xl border border-[#174F4B]/45 bg-[#F5F0E6] p-4 space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-bold text-[#263746]">
            Android Alarm &amp; Notification Readiness
          </p>
          <p className="text-[11px] text-[#48565C] mt-0.5 leading-relaxed">
            Some Android permissions are currently restricted. Enable the settings below so habit alarms and incoming alerts ring on time when your screen is locked or the app is closed.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {/* 1. Notification Permission */}
        <div className="rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {needsNotifications ? (
              <Bell className="h-4 w-4 text-[#174F4B] shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#263746]">Notifications</p>
              <p className="text-[11px] text-[#48565C] truncate">
                {needsNotifications
                  ? 'Required for messages, calls, friend requests, and habit alarms'
                  : 'Allowed'}
              </p>
            </div>
          </div>
          {needsNotifications && (
            <button
              type="button"
              disabled={requestingNotif}
              onClick={canRequestNotif ? handleRequestNotifications : openDeviceNotificationSettings}
              className="px-3 py-1.5 rounded-lg bg-[#174F4B] hover:bg-[#1F635D] text-white text-[11px] font-bold transition cursor-pointer shrink-0 disabled:opacity-50"
            >
              {canRequestNotif ? (requestingNotif ? 'Requesting...' : 'Allow') : 'Open Settings'}
            </button>
          )}
        </div>

        {/* 2. Exact Alarm Permission */}
        <div className="rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {needsExactAlarms ? (
              <Clock className="h-4 w-4 text-[#174F4B] shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#263746]">Exact Habit Alarms</p>
              <p className="text-[11px] text-[#48565C] truncate">
                {needsExactAlarms
                  ? 'Without this, Android may delay alarms while the screen is off'
                  : 'Allowed'}
              </p>
            </div>
          </div>
          {needsExactAlarms && (
            <button
              type="button"
              onClick={() => openExactAlarmSettings()}
              className="px-3 py-1.5 rounded-lg border border-[#174F4B]/50 bg-[#DCE7DF]/55 hover:bg-[#174F4B] text-white text-[11px] font-bold transition cursor-pointer shrink-0"
            >
              Allow Exact Alarms
            </button>
          )}
        </div>

        {/* 3. Full-Screen Lock-Screen Alerts (Android 14+) */}
        {(readiness.sdkInt ?? 0) >= 34 && (
          <div className="rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {needsFullScreen ? (
                <Smartphone className="h-4 w-4 text-[#174F4B] shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#263746]">Lock-Screen Full-Screen Alerts</p>
                <p className="text-[11px] text-[#48565C] truncate">
                  {needsFullScreen
                    ? 'Lets ringing habit alarms and calls appear over your lock screen'
                    : 'Allowed'}
                </p>
              </div>
            </div>
            {needsFullScreen && (
              <button
                type="button"
                onClick={() => openFullScreenIntentSettings()}
                className="px-3 py-1.5 rounded-lg border border-[#174F4B]/50 bg-[#DCE7DF]/55 hover:bg-[#174F4B] text-white text-[11px] font-bold transition cursor-pointer shrink-0"
              >
                Allow
              </button>
            )}
          </div>
        )}

        {/* 4. Unrestricted Battery */}
        <div className="rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {needsBattery ? (
              <BatteryCharging className="h-4 w-4 text-[#174F4B] shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#263746]">Unrestricted Background Battery</p>
              <p className="text-[11px] text-[#48565C] truncate">
                {needsBattery
                  ? 'Prevents Android Doze mode from silencing closed-app alarms'
                  : 'Unrestricted'}
              </p>
            </div>
          </div>
          {needsBattery && (
            <button
              type="button"
              onClick={() => openBatteryOptimizationSettings()}
              className="px-3 py-1.5 rounded-lg border border-[#E3DDD0] bg-[#DCE7DF]/55 hover:border-[#174F4B] text-[#263746] text-[11px] font-semibold transition cursor-pointer shrink-0"
            >
              Unrestricted
            </button>
          )}
        </div>
      </div>

      {/* Manufacturer-specific background guidance (especially Motorola / Moto G06 Power) */}
      {(needsBattery || needsExactAlarms) && (
        <div className="rounded-xl border border-[#E3DDD0] bg-[#FAF7F0]/70 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-[11px] text-[#48565C] leading-relaxed">
            {isMotorola
              ? 'Motorola tip: Open App Info → App battery usage → Allow background usage → Unrestricted so alarms stay active after swiping the app away.'
              : 'Android tip: If alarms are delayed in battery saver mode, open App Info → App battery usage and select Unrestricted.'}
          </p>
          <button
            type="button"
            onClick={() => openAppDetailsSettings()}
            className="text-[11px] font-semibold text-[#174F4B] hover:text-[#263746] underline underline-offset-2 shrink-0 self-start sm:self-center cursor-pointer"
          >
            Open App Info
          </button>
        </div>
      )}
    </div>
  );
};
