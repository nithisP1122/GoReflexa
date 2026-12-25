'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BellRing,
  Check,
  Music2,
  Phone,
  Play,
  Save,
  Smartphone,
  Square,
  Vibrate,
  Video,
  Volume2,
  AlarmClock,
  Info,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { Navbar } from '../../../components/Navbar';
import { Sidebar } from '../../../components/Sidebar';
import api from '../../../services/api';
import {
  SOUND_TONE_LIBRARY,
  SoundToneId,
  UserSoundPreferences,
  DEFAULT_SOUND_PREFERENCES,
  loadCachedSoundPreferences,
  saveCachedSoundPreferences,
  normalizeSoundToneId,
  playToneSound,
  stopActiveTonePlayback,
} from '../../../utils/soundLibrary';

type ActiveTab = 'audio' | 'video' | 'alarm';

export default function RingtoneSettingsPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('audio');
  const [prefs, setPrefs] = useState<UserSoundPreferences>(() => loadCachedSoundPreferences());
  const [loadingRemote, setLoadingRemote] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [playingToneId, setPlayingToneId] = useState<SoundToneId | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    (async () => {
      try {
        setLoadingRemote(true);
        const res = await api.get('/notifications/settings');
        const s = res.data?.data?.settings;
        if (active && s) {
          const loaded: UserSoundPreferences = {
            audioCallRingtone: normalizeSoundToneId(s.audioCallRingtone, 'reflexa_pulse'),
            videoCallRingtone: normalizeSoundToneId(s.videoCallRingtone, 'cherry_bloom'),
            ringtoneVolume: typeof s.ringtoneVolume === 'number' ? s.ringtoneVolume : 0.85,
            ringtoneVibrate: s.ringtoneVibrate !== false,
            alarmSound: normalizeSoundToneId(s.alarmSound, 'morning_horizon'),
            alarmVolume: typeof s.alarmVolume === 'number' ? s.alarmVolume : 1.0,
            alarmVibrate: s.alarmVibrate !== false,
          };
          setPrefs(loaded);
          saveCachedSoundPreferences(loaded);
        }
      } catch {
        // Use cached defaults if offline
      } finally {
        if (active) setLoadingRemote(false);
      }
    })();

    return () => {
      active = false;
      stopPreview();
    };
  }, [isAuthenticated]);

  const stopPreview = () => {
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    stopActiveTonePlayback();
    setPlayingToneId(null);
  };

  const handleTogglePreview = (toneId: SoundToneId) => {
    if (playingToneId === toneId) {
      stopPreview();
      return;
    }
    stopPreview();
    const isAlarmTab = activeTab === 'alarm';
    const volume = isAlarmTab ? prefs.alarmVolume : prefs.ringtoneVolume;
    const vibrate = isAlarmTab ? prefs.alarmVibrate : prefs.ringtoneVibrate;
    playToneSound({
      toneId,
      volume: volume > 0 ? volume : 0.7,
      loop: false,
      vibrate,
      isAlarm: isAlarmTab,
      exclusive: true,
    });
    setPlayingToneId(toneId);
    previewTimerRef.current = setTimeout(() => {
      stopPreview();
    }, 2200);
  };

  const selectedToneForTab: SoundToneId =
    activeTab === 'audio'
      ? prefs.audioCallRingtone
      : activeTab === 'video'
      ? prefs.videoCallRingtone
      : prefs.alarmSound;

  const handleSelectTone = (toneId: SoundToneId) => {
    setPrefs((prev) => {
      const updated =
        activeTab === 'audio'
          ? { ...prev, audioCallRingtone: toneId }
          : activeTab === 'video'
          ? { ...prev, videoCallRingtone: toneId }
          : { ...prev, alarmSound: toneId };
      saveCachedSoundPreferences(updated);
      return updated;
    });
  };

  const handleSavePreferences = async () => {
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await api.put('/notifications/settings', {
        audioCallRingtone: prefs.audioCallRingtone,
        videoCallRingtone: prefs.videoCallRingtone,
        ringtoneVolume: prefs.ringtoneVolume,
        ringtoneVibrate: prefs.ringtoneVibrate,
        alarmSound: prefs.alarmSound,
        alarmVolume: prefs.alarmVolume,
        alarmVibrate: prefs.alarmVibrate,
      });
      const saved = res.data?.data?.settings;
      if (saved) {
        const synced: UserSoundPreferences = {
          audioCallRingtone: normalizeSoundToneId(saved.audioCallRingtone, prefs.audioCallRingtone),
          videoCallRingtone: normalizeSoundToneId(saved.videoCallRingtone, prefs.videoCallRingtone),
          ringtoneVolume: typeof saved.ringtoneVolume === 'number' ? saved.ringtoneVolume : prefs.ringtoneVolume,
          ringtoneVibrate: saved.ringtoneVibrate !== false,
          alarmSound: normalizeSoundToneId(saved.alarmSound, prefs.alarmSound),
          alarmVolume: typeof saved.alarmVolume === 'number' ? saved.alarmVolume : prefs.alarmVolume,
          alarmVibrate: saved.alarmVibrate !== false,
        };
        setPrefs(synced);
        saveCachedSoundPreferences(synced);
      } else {
        saveCachedSoundPreferences(prefs);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('goreflexa_sound_prefs_updated', { detail: prefs }));
      }
      setFeedback('Ringtone & alarm sound preferences saved to your account.');
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Could not save sound preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    stopPreview();
    setPrefs({ ...DEFAULT_SOUND_PREFERENCES });
    saveCachedSoundPreferences(DEFAULT_SOUND_PREFERENCES);
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#263746] flex flex-col font-sans">
      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-10 max-w-4xl mx-auto w-full space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E3DDD0] pb-4">
            <div className="space-y-1">
              <Link
                href="/settings"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#48565C] hover:text-[#263746] transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Settings</span>
              </Link>
              <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-[#263746] flex items-center gap-2.5">
                <Music2 className="h-6 w-6 text-[#174F4B]" />
                <span>Call Ringtones &amp; Alarm Sounds</span>
              </h1>
              <p className="text-xs md:text-sm text-[#48565C]">
                Choose from 10 original GoReflexa ringtones for incoming calls and loud habit alarms. Saved to your account across devices.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSavePreferences}
              disabled={saving || loadingRemote}
              data-testid="save-ringtones-btn"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-card transition active:scale-95 disabled:opacity-50 cursor-pointer self-start sm:self-auto"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
            </button>
          </div>

          {feedback && (
            <div
              data-testid="ringtones-save-feedback"
              className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs font-bold text-emerald-300 flex items-center gap-2"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-[#174F4B]/40 bg-[#174F4B]/15 p-3.5 text-xs font-bold text-[#174F4B]">
              {errorMsg}
            </div>
          )}

          {/* Target Channel Selector Tabs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => {
                stopPreview();
                setActiveTab('audio');
              }}
              data-testid="ringtone-tab-audio"
              className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                activeTab === 'audio'
                  ? 'border-[#174F4B] bg-[#174F4B]/15 text-white'
                  : 'border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C] hover:text-[#174F4B]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Phone className="h-4 w-4 text-[#174F4B] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#263746]">Audio Call Ringtone</div>
                  <div className="text-[11px] text-[#48565C] truncate">
                    {SOUND_TONE_LIBRARY.find((t) => t.id === prefs.audioCallRingtone)?.name}
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                stopPreview();
                setActiveTab('video');
              }}
              data-testid="ringtone-tab-video"
              className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                activeTab === 'video'
                  ? 'border-[#174F4B] bg-[#174F4B]/15 text-white'
                  : 'border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C] hover:text-[#174F4B]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Video className="h-4 w-4 text-[#174F4B] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#263746]">Video Call Ringtone</div>
                  <div className="text-[11px] text-[#48565C] truncate">
                    {SOUND_TONE_LIBRARY.find((t) => t.id === prefs.videoCallRingtone)?.name}
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                stopPreview();
                setActiveTab('alarm');
              }}
              data-testid="ringtone-tab-alarm"
              className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                activeTab === 'alarm'
                  ? 'border-[#174F4B] bg-[#174F4B]/15 text-white'
                  : 'border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C] hover:text-[#174F4B]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AlarmClock className="h-4 w-4 text-[#174F4B] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#263746]">Default Habit Alarm</div>
                  <div className="text-[11px] text-[#48565C] truncate">
                    {SOUND_TONE_LIBRARY.find((t) => t.id === prefs.alarmSound)?.name}
                  </div>
                </div>
              </div>
            </button>
          </div>

          {/* Volume & Vibration Controls */}
          <div className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Volume Slider */}
              <div className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#263746] flex items-center gap-2">
                    <Volume2 className="h-4 w-4 text-[#174F4B]" />
                    {activeTab === 'alarm' ? 'Habit Alarm Volume' : 'Call Ringtone Volume'}
                  </span>
                  <span className="font-mono font-bold text-[#174F4B]">
                    {Math.round((activeTab === 'alarm' ? prefs.alarmVolume : prefs.ringtoneVolume) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={activeTab === 'alarm' ? 10 : 0}
                  max={100}
                  step={5}
                  data-testid="ringtone-volume-slider"
                  value={Math.round((activeTab === 'alarm' ? prefs.alarmVolume : prefs.ringtoneVolume) * 100)}
                  onChange={(e) => {
                    const val = Number(e.target.value) / 100;
                    setPrefs((prev) =>
                      activeTab === 'alarm'
                        ? { ...prev, alarmVolume: Math.max(0.1, val) }
                        : { ...prev, ringtoneVolume: val }
                    );
                  }}
                  className="w-full accent-[#174F4B] cursor-pointer"
                />
              </div>

              {/* Vibration Toggle */}
              <div className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-4 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[#263746] flex items-center gap-2">
                    <Vibrate className="h-4 w-4 text-[#174F4B]" />
                    <span>{activeTab === 'alarm' ? 'Alarm Vibration' : 'Ringtone Vibration'}</span>
                  </div>
                  <p className="text-[11px] text-[#48565C]">
                    Vibrate supported mobile devices while ringing.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="ringtone-vibrate-toggle"
                  onClick={() =>
                    setPrefs((prev) =>
                      activeTab === 'alarm'
                        ? { ...prev, alarmVibrate: !prev.alarmVibrate }
                        : { ...prev, ringtoneVibrate: !prev.ringtoneVibrate }
                    )
                  }
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition cursor-pointer shrink-0 ${
                    (activeTab === 'alarm' ? prefs.alarmVibrate : prefs.ringtoneVibrate)
                      ? 'bg-[#174F4B]'
                      : 'bg-[#E3DDD0]'
                  }`}
                  aria-label="Toggle vibration"
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                      (activeTab === 'alarm' ? prefs.alarmVibrate : prefs.ringtoneVibrate)
                        ? 'translate-x-6'
                        : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* 10 Original Ringtone List */}
          <div className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-base font-bold font-serif text-[#263746] flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-[#174F4B]" />
                  <span>10 Original GoReflexa Sounds</span>
                </h2>
                <p className="text-xs text-[#48565C]">
                  Tap Preview to listen, select your preferred tone, and click Save Preferences.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="text-xs font-semibold text-[#48565C] hover:text-[#263746] underline cursor-pointer"
              >
                Reset Defaults
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="ringtone-list">
              {SOUND_TONE_LIBRARY.map((tone, idx) => {
                const isSelected = selectedToneForTab === tone.id;
                const isPlaying = playingToneId === tone.id;
                return (
                  <div
                    key={tone.id}
                    data-testid={`ringtone-option-${tone.id}`}
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={() => handleSelectTone(tone.id)}
                    className={`rounded-2xl border p-4 transition cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'border-[#174F4B] bg-[#174F4B]/12 shadow-sm'
                        : 'border-[#E3DDD0] bg-[#F5F0E6] hover:border-[#174F4B]/40'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`mt-0.5 h-6 w-6 rounded-full border flex items-center justify-center shrink-0 text-[11px] font-bold ${
                          isSelected
                            ? 'border-[#174F4B] bg-[#174F4B] text-white'
                            : 'border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C]'
                        }`}
                      >
                        {isSelected ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-[#263746] truncate">{tone.name}</span>
                          {tone.category === 'loud' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#174F4B]/20 text-[#174F4B] font-semibold">
                              Loud
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#48565C] leading-snug mt-0.5">{tone.tagline}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`ringtone-preview-${tone.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTogglePreview(tone.id);
                      }}
                      className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                        isPlaying
                          ? 'border-[#174F4B] bg-[#174F4B] text-white'
                          : 'border-[#E3DDD0] bg-[#FAF7F0] text-[#263746] hover:border-[#174F4B]/50'
                      }`}
                      title={isPlaying ? 'Stop preview' : `Preview ${tone.name}`}
                    >
                      {isPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                      <span>{isPlaying ? 'Stop' : 'Play'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Transparent Platform Sound Note */}
          <div className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-4 flex items-start gap-3 text-xs text-[#48565C] leading-relaxed">
            <Info className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-[#263746]">Device Sound &amp; Android Restrictions: </span>
              Call ringtones and habit alarms play through your device&apos;s media/notification channels and respect Android Silent Mode, Do Not Disturb, system volume, and OS notification channel settings. On Android 13+, grant Notification permission; on Android 14+, allow Full-Screen Incoming Call alerts and Exact Alarms in Android App Settings for lock-screen delivery.
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
