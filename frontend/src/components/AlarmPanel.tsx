'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  AlarmClock,
  Plus,
  Edit3,
  Trash2,
  Volume2,
  Calendar,
  Clock,
  X,
  Check,
  Loader2,
  Repeat,
  Vibrate,
  Square,
  Info,
  Music,
} from 'lucide-react';
import { alarmService, AlarmItem } from '../services/alarmService';
import { playAlarmSoundPattern } from './AlarmManager';
import {
  SOUND_TONE_LIBRARY,
  getToneMeta,
  loadCachedSoundPreferences,
  normalizeSoundToneId,
  stopActiveTonePlayback,
} from '../utils/soundLibrary';
import {
  cancelNativeHabitAlarm,
  syncNativeHabitAlarms,
  isNativeCustomAudioSupported,
  pickNativeCustomAlarmAudio,
  verifyNativeCustomAudioUri,
  previewNativeCustomAlarmAudio,
  stopNativeAlarmPreview,
} from '../utils/nativeNotifications';
import { AndroidAlarmReadinessCard } from './AndroidAlarmReadinessCard';

const DAY_OPTIONS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SOUND_OPTIONS = SOUND_TONE_LIBRARY.map((t) => ({
  value: t.id,
  label: `${t.name}${t.category === 'loud' ? ' (Loud)' : ''}`,
}));

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function toLocalDateStr(date: Date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function toLocalTimeStr(date: Date) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

interface AlarmPanelProps {
  onClose?: () => void;
}

export const AlarmPanel: React.FC<AlarmPanelProps> = ({ onClose }) => {
  const [alarms, setAlarms] = useState<AlarmItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Create / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAlarm, setEditingAlarm] = useState<AlarmItem | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [repeatDays, setRepeatDays] = useState<string[]>([]);
  const [sound, setSound] = useState<string>('morning_horizon');
  const [customSoundUri, setCustomSoundUri] = useState<string>('');
  const [customSoundName, setCustomSoundName] = useState<string>('');
  const [customSoundNotice, setCustomSoundNotice] = useState<string | null>(null);
  const [pickingCustomSound, setPickingCustomSound] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(1.0);
  const [vibrate, setVibrate] = useState<boolean>(true);
  const [isPreviewing, setIsPreviewing] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);

  const previewStopRef = useRef<(() => void) | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncListToNativeNow = async (list: AlarmItem[]) => {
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

    const result = await syncNativeHabitAlarms(mapped);
    if (!result.ok) {
      setSyncWarning(
        result.error || 'Alarm saved to your account, but syncing to this device failed. Open Alarms again to retry.'
      );
    } else if (result.usedNativeBridge && !result.exactAlarmAllowed) {
      setSyncWarning(
        'Alarm saved, but Android Exact Alarm permission is off. Enable "Allow Exact Alarms" above so it rings at the exact minute.'
      );
    } else {
      setSyncWarning(null);
    }
    return result;
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    return () => {
      if (previewStopRef.current) previewStopRef.current();
    };
  }, []);

  const loadAlarms = async () => {
    try {
      setLoading(true);
      const list = await alarmService.getAlarms();
      setAlarms(list);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load alarms');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlarms();
    const onUpdated = () => loadAlarms();
    const onSyncError = (evt: any) => {
      const msg = evt?.detail?.error;
      if (typeof msg === 'string' && msg.trim()) {
        setSyncWarning(msg);
      }
    };
    window.addEventListener('goreflexa_alarms_updated', onUpdated);
    window.addEventListener('goreflexa_alarm_sync_error', onSyncError as EventListener);
    return () => {
      window.removeEventListener('goreflexa_alarms_updated', onUpdated);
      window.removeEventListener('goreflexa_alarm_sync_error', onSyncError as EventListener);
    };
  }, []);

  const notifyManager = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('goreflexa_alarms_updated'));
    }
  };

  const stopPreview = () => {
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (previewStopRef.current) {
      previewStopRef.current();
      previewStopRef.current = null;
    }
    stopActiveTonePlayback();
    stopNativeAlarmPreview();
    setIsPreviewing(false);
  };

  const openCreateModal = () => {
    stopPreview();
    const defaultDate = new Date(Date.now() + 5 * 60 * 1000);
    const cachedPrefs = loadCachedSoundPreferences();
    setEditingAlarm(null);
    setTitle('');
    setNote('');
    setDateStr(toLocalDateStr(defaultDate));
    setTimeStr(toLocalTimeStr(defaultDate));
    setRepeatDays([]);
    setSound(cachedPrefs.alarmSound || 'morning_horizon');
    setCustomSoundUri('');
    setCustomSoundName('');
    setCustomSoundNotice(null);
    setVolume(cachedPrefs.alarmVolume ?? 1.0);
    setVibrate(cachedPrefs.alarmVibrate !== false);
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (alarm: AlarmItem) => {
    stopPreview();
    const d = new Date(alarm.scheduledAt);
    setEditingAlarm(alarm);
    setTitle(alarm.title);
    setNote(alarm.note || '');
    setDateStr(toLocalDateStr(d));
    setTimeStr(toLocalTimeStr(d));
    setRepeatDays(alarm.repeatDays || []);
    setSound(normalizeSoundToneId(alarm.sound, 'morning_horizon'));
    const savedUri = alarm.customSoundUri || '';
    const savedName = alarm.customSoundName || '';
    if (savedUri && isNativeCustomAudioSupported() && !verifyNativeCustomAudioUri(savedUri)) {
      setCustomSoundUri('');
      setCustomSoundName('');
      setCustomSoundNotice(
        `Previously selected custom audio${savedName ? ` ("${savedName}")` : ''} is no longer available on this device. Falling back to the default GoReflexa alarm sound.`
      );
    } else {
      setCustomSoundUri(savedUri);
      setCustomSoundName(savedName);
      setCustomSoundNotice(null);
    }
    setVolume(typeof alarm.volume === 'number' ? alarm.volume : 1.0);
    setVibrate(alarm.vibrate !== false);
    setError(null);
    setIsModalOpen(true);
  };

  const handlePickCustomSound = async () => {
    stopPreview();
    setCustomSoundNotice(null);
    setPickingCustomSound(true);
    try {
      const picked = await pickNativeCustomAlarmAudio();
      if (picked.error) {
        setCustomSoundNotice(picked.error);
      } else if (!picked.cancelled && picked.uri) {
        setCustomSoundUri(picked.uri);
        setCustomSoundName(picked.name || 'Custom Audio');
        setCustomSoundNotice(null);
      }
    } finally {
      setPickingCustomSound(false);
    }
  };

  const handleRemoveCustomSound = () => {
    stopPreview();
    setCustomSoundUri('');
    setCustomSoundName('');
    setCustomSoundNotice(null);
  };

  const toggleRepeatDay = (day: string) => {
    setRepeatDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handlePreviewSound = (selectedSound: string) => {
    if (isPreviewing) {
      stopPreview();
      return;
    }
    stopPreview();
    setCustomSoundNotice(null);

    if (customSoundUri && isNativeCustomAudioSupported()) {
      const res = previewNativeCustomAlarmAudio(customSoundUri, volume, vibrate);
      if (res.usedFallback) {
        setCustomSoundNotice(
          res.message || 'Selected audio file is unavailable. Playing default GoReflexa alarm sound instead.'
        );
      }
      setIsPreviewing(true);
      previewTimerRef.current = setTimeout(() => {
        stopPreview();
      }, 3200);
      return;
    }

    const stop = playAlarmSoundPattern(selectedSound, volume, vibrate);
    previewStopRef.current = stop;
    setIsPreviewing(true);
    previewTimerRef.current = setTimeout(() => {
      stopPreview();
    }, 2400);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter an alarm title.');
      return;
    }
    if (!dateStr || !timeStr) {
      setError('Please select a date and time.');
      return;
    }

    const scheduledDate = new Date(`${dateStr}T${timeStr}:00`);
    if (Number.isNaN(scheduledDate.getTime())) {
      setError('Invalid date or time selected.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      let nextList: AlarmItem[] = alarms;
      if (editingAlarm) {
        const updated = await alarmService.updateAlarm(editingAlarm._id, {
          title: title.trim(),
          note: note.trim(),
          date: dateStr,
          time: timeStr,
          scheduledAt: scheduledDate.toISOString(),
          repeatDays,
          sound,
          customSoundUri,
          customSoundName,
          volume,
          vibrate,
        });
        nextList = alarms.map((a) => (a._id === updated._id ? updated : a));
        setAlarms(nextList);
        showToast('Alarm updated.');
      } else {
        const created = await alarmService.createAlarm({
          title: title.trim(),
          note: note.trim(),
          date: dateStr,
          time: timeStr,
          scheduledAt: scheduledDate.toISOString(),
          repeatDays,
          sound,
          customSoundUri,
          customSoundName,
          volume,
          vibrate,
          isEnabled: true,
        });
        nextList = [...alarms, created].sort(
          (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
        );
        setAlarms(nextList);
        showToast('Alarm created.');
      }
      stopPreview();
      setIsModalOpen(false);
      // Immediately synchronize native Android AlarmManager and surface any sync error visibly
      await syncListToNativeNow(nextList);
      notifyManager();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to save alarm');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (alarm: AlarmItem) => {
    try {
      const updated = await alarmService.toggleAlarm(alarm._id, !alarm.isEnabled);
      const nextList = alarms.map((a) => (a._id === updated._id ? updated : a));
      setAlarms(nextList);
      if (!updated.isEnabled) {
        await cancelNativeHabitAlarm(alarm._id);
      }
      await syncListToNativeNow(nextList);
      notifyManager();
    } catch {
      showToast('Failed to update alarm state.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await alarmService.deleteAlarm(id);
      const nextList = alarms.filter((a) => a._id !== id);
      setAlarms(nextList);
      await cancelNativeHabitAlarm(id);
      await syncListToNativeNow(nextList);
      showToast('Alarm deleted.');
      notifyManager();
    } catch {
      showToast('Failed to delete alarm.');
    }
  };

  return (
    <section
      data-testid="habits-alarm-panel"
      className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-4 sm:p-6 shadow-card space-y-5"
    >
      {toast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 rounded-2xl border border-[#174F4B]/40 bg-[#FAF7F0] px-4 py-2 text-xs font-semibold text-[#263746] shadow-lg flex items-center gap-2">
          <Check className="h-4 w-4 text-[#174F4B]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3DDD0] pb-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-[#F5F0E6] border border-[#E3DDD0] flex items-center justify-center text-[#174F4B] shrink-0">
            <AlarmClock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold font-serif text-[#263746]">Habit Alarms</h2>
            <p className="text-xs text-[#48565C]">
              Schedule mindful reminders with date, time, repeat days, and instant alerts.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={openCreateModal}
            data-testid="create-alarm-btn"
            className="px-3.5 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>New Alarm</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] text-[#48565C] hover:text-[#263746] transition cursor-pointer"
              aria-label="Close Alarm Panel"
              title="Close Alarm Panel"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Android Background / Lock-Screen Alarm Readiness Banner (auto-hidden when all checks pass) */}
      <AndroidAlarmReadinessCard />

      {/* Visible Native Sync Warning / Error Banner */}
      {syncWarning && (
        <div
          data-testid="alarm-sync-warning"
          className="rounded-2xl border border-[#174F4B]/45 bg-[#174F4B]/10 px-3.5 py-2.5 text-xs text-[#174F4B] flex items-start justify-between gap-2"
        >
          <div className="flex items-start gap-2 min-w-0">
            <Info className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5" />
            <span className="leading-relaxed">{syncWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => setSyncWarning(null)}
            className="text-[#48565C] hover:text-[#263746] p-0.5 shrink-0 cursor-pointer"
            aria-label="Dismiss warning"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Alarms List */}
      {loading ? (
        <div className="flex py-10 justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#174F4B]" />
        </div>
      ) : alarms.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E3DDD0] bg-[#F5F0E6]/60 p-8 text-center space-y-2.5">
          <AlarmClock className="mx-auto h-10 w-10 text-[#48565C]/40" />
          <h3 className="text-sm font-bold text-[#263746]">No alarms set</h3>
          <p className="text-xs text-[#48565C] max-w-sm mx-auto">
            Create an alarm to stay on top of daily habits, workouts, or focus sessions.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-4 py-2 text-xs font-bold text-white transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Create Alarm</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {alarms.map((alarm) => {
            const dt = new Date(alarm.scheduledAt);
            const isPast =
              dt.getTime() < Date.now() && (!alarm.repeatDays || alarm.repeatDays.length === 0);
            return (
              <div
                key={alarm._id}
                data-testid={`alarm-card-${alarm._id}`}
                className={`rounded-2xl border p-4 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  alarm.isEnabled
                    ? 'border-[#E3DDD0] bg-[#F5F0E6]'
                    : 'border-[#E3DDD0]/60 bg-[#F5F0E6]/50 opacity-70'
                }`}
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="text-left shrink-0">
                    <div className="text-xl sm:text-2xl font-bold tracking-tight text-[#263746] tabular-nums">
                      {dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#48565C] mt-0.5">
                      <Calendar className="h-3 w-3 text-[#174F4B]" />
                      <span>
                        {dt.toLocaleDateString([], {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 border-l border-[#E3DDD0] pl-3.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-[#263746] truncate">{alarm.title}</h3>
                      {isPast && !alarm.isEnabled && (
                        <span className="rounded-md bg-[#DCE7DF]/55 border border-[#E3DDD0] px-1.5 py-0.5 text-[10px] font-semibold text-[#48565C]">
                          Completed
                        </span>
                      )}
                    </div>
                    {alarm.note && (
                      <p className="text-xs text-[#48565C] mt-0.5 line-clamp-2">{alarm.note}</p>
                    )}
                    <div className="flex items-center gap-3 mt-1.5 flex-wrap text-[11px] text-[#48565C]">
                      <span className="inline-flex items-center gap-1">
                        {alarm.customSoundUri ? (
                          <Music className="h-3 w-3 text-[#174F4B]" />
                        ) : (
                          <Volume2 className="h-3 w-3 text-[#174F4B]" />
                        )}
                        <span className="truncate max-w-[180px]">
                          {alarm.customSoundUri
                            ? `${alarm.customSoundName || 'Custom Sound'} (${Math.round((alarm.volume ?? 1) * 100)}%)`
                            : `${getToneMeta(alarm.sound, 'morning_horizon').name} (${Math.round((alarm.volume ?? 1) * 100)}%)`}
                        </span>
                      </span>
                      {alarm.vibrate !== false && (
                        <span className="inline-flex items-center gap-1">
                          <Vibrate className="h-3 w-3 text-[#174F4B]" />
                          <span>Vibrate</span>
                        </span>
                      )}
                      {alarm.repeatDays && alarm.repeatDays.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Repeat className="h-3 w-3 text-[#174F4B]" />
                          <span>{alarm.repeatDays.join(', ')}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(alarm)}
                    className="p-2 rounded-xl border border-[#E3DDD0] bg-[#DCE7DF]/55 text-[#48565C] hover:text-[#263746] transition cursor-pointer"
                    title="Edit alarm"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(alarm._id)}
                    className="p-2 rounded-xl border border-[#E3DDD0] bg-[#DCE7DF]/55 text-[#48565C] hover:text-[#174F4B] transition cursor-pointer"
                    title="Delete alarm"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={alarm.isEnabled}
                    onClick={() => handleToggle(alarm)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition cursor-pointer ${
                      alarm.isEnabled ? 'bg-[#174F4B]' : 'bg-[#E3DDD0]'
                    }`}
                    title={alarm.isEnabled ? 'Disable alarm' : 'Enable alarm'}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                        alarm.isEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT ALARM MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 sm:p-6 shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-[#174F4B]/15 text-[#174F4B] flex items-center justify-center">
                  <AlarmClock className="h-4 w-4" />
                </div>
                <h2 className="text-base font-bold text-[#263746]">
                  {editingAlarm ? 'Edit Alarm' : 'Create Alarm'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-full text-[#48565C] hover:text-[#263746] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-[#174F4B]/40 bg-[#174F4B]/10 px-3 py-2 text-xs text-[#D97882]">
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1">Alarm Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Morning Meditation"
                  maxLength={100}
                  required
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3.5 py-2 text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1 flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-[#174F4B]" /> Date
                  </label>
                  <input
                    type="date"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1 flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#174F4B]" /> Time
                  </label>
                  <input
                    type="time"
                    value={timeStr}
                    onChange={(e) => setTimeStr(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1.5">
                  Repeat Days (optional)
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {DAY_OPTIONS.map((day) => {
                    const active = repeatDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleRepeatDay(day)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-[#174F4B] text-white'
                            : 'border border-[#E3DDD0] bg-[#F5F0E6] text-[#48565C] hover:text-[#174F4B]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-[#263746]">
                  Alarm Sound
                </label>

                {/* Custom Device Music / Ringtone Selector */}
                <div className="rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] p-3 space-y-2">
                  {customSoundUri ? (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Music className="h-4 w-4 text-[#174F4B] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#263746] truncate">
                              {customSoundName || 'Custom Audio'}
                            </p>
                            <p className="text-[10px] text-[#48565C]">
                              Custom phone ringtone
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          data-testid="alarm-custom-preview-btn"
                          onClick={() => handlePreviewSound(sound)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition ${
                            isPreviewing
                              ? 'border-[#174F4B] bg-[#174F4B] text-white'
                              : 'border-[#E3DDD0] bg-[#DCE7DF]/55 hover:bg-[#DCE7DF]/70 text-[#263746]'
                          }`}
                        >
                          {isPreviewing ? (
                            <>
                              <Square className="h-3 w-3 fill-current" />
                              Stop
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3 w-3 text-[#174F4B]" />
                              Preview
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          data-testid="alarm-custom-change-btn"
                          disabled={pickingCustomSound}
                          onClick={handlePickCustomSound}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E3DDD0] bg-[#DCE7DF]/55 hover:border-[#174F4B] text-[11px] font-semibold text-[#263746] transition cursor-pointer disabled:opacity-50"
                        >
                          {pickingCustomSound ? 'Opening...' : 'Change'}
                        </button>
                        <button
                          type="button"
                          data-testid="alarm-custom-remove-btn"
                          onClick={handleRemoveCustomSound}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] text-[11px] font-semibold text-[#48565C] hover:text-[#174F4B] transition cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Music className="h-4 w-4 text-[#174F4B] shrink-0" />
                        <span className="text-[11px] text-[#48565C] truncate">
                          Use your own music (MP3, M4A, AAC, WAV)
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid="alarm-choose-custom-sound-btn"
                        disabled={pickingCustomSound}
                        onClick={handlePickCustomSound}
                        className="px-3 py-1.5 rounded-lg border border-[#174F4B]/50 bg-[#DCE7DF]/55 hover:bg-[#174F4B] text-[11px] font-bold text-white transition cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {pickingCustomSound ? 'Opening...' : 'Choose Custom Sound'}
                      </button>
                    </div>
                  )}

                  {customSoundNotice && (
                    <p className="text-[11px] text-[#174F4B] leading-snug pt-0.5">
                      {customSoundNotice}
                    </p>
                  )}
                </div>

                {/* Built-in GoReflexa Alarm Tone (primary when no custom song is chosen, and automatic fallback) */}
                <div className="flex items-center gap-2">
                  <select
                    value={sound}
                    data-testid="alarm-sound-select"
                    onChange={(e) => {
                      stopPreview();
                      setSound(e.target.value);
                    }}
                    className="flex-1 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-xs text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  >
                    {SOUND_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {customSoundUri ? `Fallback: ${opt.label}` : opt.label}
                      </option>
                    ))}
                  </select>
                  {!customSoundUri && (
                    <button
                      type="button"
                      data-testid="alarm-sound-preview-btn"
                      onClick={() => handlePreviewSound(sound)}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0 transition ${
                        isPreviewing
                          ? 'border-[#174F4B] bg-[#174F4B] text-white'
                          : 'border-[#E3DDD0] bg-[#DCE7DF]/55 hover:bg-[#DCE7DF]/70 text-[#263746]'
                      }`}
                    >
                      {isPreviewing ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" />
                          Stop
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5 text-[#174F4B]" />
                          Preview
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Alarm Volume & Vibration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#263746]">Alarm Volume</span>
                    <span className="font-mono font-bold text-[#174F4B]">{Math.round(volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    data-testid="alarm-volume-slider"
                    value={Math.round(volume * 100)}
                    onChange={(e) => setVolume(Number(e.target.value) / 100)}
                    className="w-full accent-[#174F4B] cursor-pointer"
                  />
                </div>

                <div className="rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] p-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Vibrate className="h-4 w-4 text-[#174F4B]" />
                    <span className="text-[11px] font-semibold text-[#263746]">Vibration</span>
                  </div>
                  <button
                    type="button"
                    data-testid="alarm-vibrate-toggle"
                    onClick={() => setVibrate((v) => !v)}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition cursor-pointer ${
                      vibrate ? 'bg-[#174F4B]' : 'bg-[#E3DDD0]'
                    }`}
                    aria-label="Toggle alarm vibration"
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                        vibrate ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-[#48565C] flex items-start gap-1.5 leading-snug">
                <Info className="h-3.5 w-3.5 text-[#174F4B] shrink-0 mt-0.5" />
                <span>
                  Scheduled in your device timezone. Alarm volume respects your device&apos;s system volume, Silent Mode, and Do Not Disturb settings.
                </span>
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1">
                  Note (optional)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={250}
                  placeholder="Optional reminder details..."
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3.5 py-2 text-xs text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E3DDD0]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#48565C] hover:text-[#263746] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-bold text-white transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingAlarm ? 'Save Changes' : 'Save Alarm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
