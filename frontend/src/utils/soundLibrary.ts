'use client';

/**
 * GoReflexa Original 10-Sound Ringtone & Habit Alarm Library
 * All 10 sounds are 100% original synthesized WAV files in /public/sounds/<id>.wav
 * AND bundled into Android res/raw/tone_<id>.wav, with an instant Web Audio API harmonic
 * synthesizer fallback for zero-latency preview & offline reliability.
 */

export type SoundToneId =
  | 'reflexa_pulse'
  | 'cherry_bloom'
  | 'morning_horizon'
  | 'velvet_chime'
  | 'crystal_cascade'
  | 'focus_beacon'
  | 'zen_gong'
  | 'crimson_echo'
  | 'sunrise_anthem'
  | 'classic_bell';

export interface SoundToneMeta {
  id: SoundToneId;
  name: string;
  tagline: string;
  category: 'signature' | 'calm' | 'loud';
  fileUrl: string;
  androidRawName: string;
  isDefaultCall?: boolean;
  isDefaultAlarm?: boolean;
}

export const SOUND_TONE_LIBRARY: SoundToneMeta[] = [
  {
    id: 'reflexa_pulse',
    name: 'Reflexa Pulse',
    tagline: 'Signature warm dual-harmonic call chime (Default Call)',
    category: 'signature',
    fileUrl: '/sounds/reflexa_pulse.wav',
    androidRawName: 'tone_reflexa_pulse',
    isDefaultCall: true,
  },
  {
    id: 'cherry_bloom',
    name: 'Cherry Bloom',
    tagline: 'Crisp ascending marimba arpeggio (Default Video)',
    category: 'signature',
    fileUrl: '/sounds/cherry_bloom.wav',
    androidRawName: 'tone_cherry_bloom',
  },
  {
    id: 'morning_horizon',
    name: 'Morning Horizon',
    tagline: 'Bright, loud energetic wake-up fanfare (Default Alarm)',
    category: 'loud',
    fileUrl: '/sounds/morning_horizon.wav',
    androidRawName: 'tone_morning_horizon',
    isDefaultAlarm: true,
  },
  {
    id: 'velvet_chime',
    name: 'Velvet Chime',
    tagline: 'Smooth resonant harmonic fifths with gentle shimmer',
    category: 'calm',
    fileUrl: '/sounds/velvet_chime.wav',
    androidRawName: 'tone_velvet_chime',
  },
  {
    id: 'crystal_cascade',
    name: 'Crystal Cascade',
    tagline: 'Sparkling high-clarity upper-register triad cascade',
    category: 'signature',
    fileUrl: '/sounds/crystal_cascade.wav',
    androidRawName: 'tone_crystal_cascade',
  },
  {
    id: 'focus_beacon',
    name: 'Focus Beacon',
    tagline: 'Loud, assertive triple-pulse alert tone',
    category: 'loud',
    fileUrl: '/sounds/focus_beacon.wav',
    androidRawName: 'tone_focus_beacon',
  },
  {
    id: 'zen_gong',
    name: 'Zen Resonance',
    tagline: 'Deep mindful bronze bell with warm overtones',
    category: 'calm',
    fileUrl: '/sounds/zen_gong.wav',
    androidRawName: 'tone_zen_gong',
  },
  {
    id: 'crimson_echo',
    name: 'Crimson Echo',
    tagline: 'Modern crisp syncopated GoReflexa call cadence',
    category: 'signature',
    fileUrl: '/sounds/crimson_echo.wav',
    androidRawName: 'tone_crimson_echo',
  },
  {
    id: 'sunrise_anthem',
    name: 'Sunrise Anthem',
    tagline: 'Bold uplifting chord progression for loud habit alarms',
    category: 'loud',
    fileUrl: '/sounds/sunrise_anthem.wav',
    androidRawName: 'tone_sunrise_anthem',
  },
  {
    id: 'classic_bell',
    name: 'Classic Twin Bell',
    tagline: 'Unmistakable high-volume classic bell cadence',
    category: 'loud',
    fileUrl: '/sounds/classic_bell.wav',
    androidRawName: 'tone_classic_bell',
  },
];

export interface UserSoundPreferences {
  audioCallRingtone: SoundToneId;
  videoCallRingtone: SoundToneId;
  ringtoneVolume: number; // 0..1
  ringtoneVibrate: boolean;
  alarmSound: SoundToneId;
  alarmVolume: number; // 0.1..1
  alarmVibrate: boolean;
}

export const DEFAULT_SOUND_PREFERENCES: UserSoundPreferences = {
  audioCallRingtone: 'reflexa_pulse',
  videoCallRingtone: 'cherry_bloom',
  ringtoneVolume: 0.85,
  ringtoneVibrate: true,
  alarmSound: 'morning_horizon',
  alarmVolume: 1.0,
  alarmVibrate: true,
};

const STORAGE_KEY = 'goreflexa_sound_preferences_v1';

// Normalize legacy 5 sound keys to the 10-sound library cleanly
export function normalizeSoundToneId(raw?: string | null, fallback: SoundToneId = 'reflexa_pulse'): SoundToneId {
  if (!raw) return fallback;
  const legacyMap: Record<string, SoundToneId> = {
    gentle: 'velvet_chime',
    chime: 'reflexa_pulse',
    pulse: 'focus_beacon',
    bell: 'classic_bell',
    classic: 'classic_bell',
  };
  if (legacyMap[raw]) return legacyMap[raw];
  if (SOUND_TONE_LIBRARY.some((t) => t.id === raw)) return raw as SoundToneId;
  return fallback;
}

export function getToneMeta(id?: string | null, fallback: SoundToneId = 'reflexa_pulse'): SoundToneMeta {
  const normalized = normalizeSoundToneId(id, fallback);
  return SOUND_TONE_LIBRARY.find((t) => t.id === normalized) || SOUND_TONE_LIBRARY[0];
}

export function loadCachedSoundPreferences(): UserSoundPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_SOUND_PREFERENCES };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SOUND_PREFERENCES };
    const parsed = JSON.parse(raw);
    return {
      audioCallRingtone: normalizeSoundToneId(parsed.audioCallRingtone, 'reflexa_pulse'),
      videoCallRingtone: normalizeSoundToneId(parsed.videoCallRingtone, 'cherry_bloom'),
      ringtoneVolume: typeof parsed.ringtoneVolume === 'number' ? Math.max(0, Math.min(1, parsed.ringtoneVolume)) : 0.85,
      ringtoneVibrate: parsed.ringtoneVibrate !== false,
      alarmSound: normalizeSoundToneId(parsed.alarmSound, 'morning_horizon'),
      alarmVolume: typeof parsed.alarmVolume === 'number' ? Math.max(0.1, Math.min(1, parsed.alarmVolume)) : 1.0,
      alarmVibrate: parsed.alarmVibrate !== false,
    };
  } catch {
    return { ...DEFAULT_SOUND_PREFERENCES };
  }
}

export function saveCachedSoundPreferences(prefs: Partial<UserSoundPreferences>): UserSoundPreferences {
  const merged: UserSoundPreferences = {
    ...loadCachedSoundPreferences(),
    ...prefs,
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {}
  }
  return merged;
}

// Active global playback guard to prevent overlapping previews or duplicate ringtones
let activeStopper: (() => void) | null = null;

export function stopActiveTonePlayback(): void {
  if (activeStopper) {
    try {
      activeStopper();
    } catch {}
    activeStopper = null;
  }
}

function playSynthBurst(ctx: AudioContext, toneId: SoundToneId, volume: number, isAlarm: boolean) {
  const now = ctx.currentTime;
  const vol = Math.max(0.05, Math.min(1, volume)) * (isAlarm ? 0.45 : 0.32);

  const note = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', scale = 1) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.002, vol * scale), now + start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.03);
  };

  switch (toneId) {
    case 'cherry_bloom':
      [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
        note(f, i * 0.22, 0.34, 'triangle');
        note(f, 1.35 + i * 0.22, 0.34, 'triangle');
      });
      break;
    case 'morning_horizon':
      note(523.25, 0, 0.32, 'triangle');
      note(659.25, 0.34, 0.32, 'triangle');
      note(783.99, 0.68, 0.5, 'triangle', 1.15);
      note(1046.5, 0.68, 0.5, 'sine', 0.9);
      break;
    case 'velvet_chime':
      note(440, 0, 0.48, 'sine');
      note(659.25, 0.22, 0.48, 'sine');
      note(880, 0.55, 0.6, 'sine');
      break;
    case 'crystal_cascade':
      [1046.5, 1318.5, 1567.98, 2093].forEach((f, i) => note(f, i * 0.16, 0.24, 'sine'));
      break;
    case 'focus_beacon':
      note(880, 0, 0.16, 'triangle', 1.1);
      note(1108.73, 0.2, 0.16, 'triangle', 1.1);
      note(1318.51, 0.4, 0.24, 'triangle', 1.2);
      break;
    case 'zen_gong':
      note(329.63, 0, 1.2, 'sine');
      note(659.25, 0.45, 0.85, 'sine', 0.75);
      break;
    case 'crimson_echo':
      note(698.46, 0, 0.18, 'triangle');
      note(880, 0.22, 0.18, 'triangle');
      note(1046.5, 0.44, 0.3, 'triangle');
      break;
    case 'sunrise_anthem':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.2, 0.28, 'triangle', 1.15));
      break;
    case 'classic_bell':
      for (const offset of [0, 1.2]) {
        for (let i = 0; i < 6; i++) {
          note(987.77, offset + i * 0.14, 0.12, 'triangle', 0.85);
          note(1318.51, offset + i * 0.14, 0.12, 'sine', 0.7);
        }
      }
      break;
    case 'reflexa_pulse':
    default:
      for (const offset of [0, 1.28]) {
        note(440, offset, 1.0, 'sine', 0.85);
        note(480, offset, 1.0, 'sine', 0.85);
        note(880, offset, 1.0, 'triangle', 0.45);
      }
      break;
  }
}

export interface PlayToneOptions {
  toneId?: string | null;
  volume?: number; // 0..1
  loop?: boolean;
  vibrate?: boolean;
  isAlarm?: boolean;
  /** If true, stops any currently playing global preview/ringtone before starting */
  exclusive?: boolean;
}

/**
 * Plays one of GoReflexa's 10 original ringtone/alarm sounds with optional looping & vibration.
 * Prefers the real WAV audio file (/sounds/<id>.wav) and falls back seamlessly to Web Audio API
 * if HTMLAudio playback is blocked or unavailable.
 * Returns a stop() cleanup function that halts audio & vibration immediately.
 */
export function playToneSound(options: PlayToneOptions): () => void {
  if (typeof window === 'undefined') return () => {};

  if (options.exclusive !== false) {
    stopActiveTonePlayback();
  }

  const meta = getToneMeta(options.toneId, options.isAlarm ? 'morning_horizon' : 'reflexa_pulse');
  const vol = typeof options.volume === 'number' ? Math.max(0, Math.min(1, options.volume)) : 0.85;
  const shouldLoop = Boolean(options.loop);
  const shouldVibrate = Boolean(options.vibrate);

  let stopped = false;
  let audioEl: HTMLAudioElement | null = null;
  let ctx: AudioContext | null = null;
  let synthInterval: ReturnType<typeof setInterval> | null = null;
  let vibrateInterval: ReturnType<typeof setInterval> | null = null;

  const triggerVibration = () => {
    if (stopped || !shouldVibrate) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(options.isAlarm ? [450, 200, 450, 200, 550] : [300, 180, 300]);
      }
    } catch {}
  };

  const startSynthFallback = () => {
    if (stopped || vol <= 0) return;
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      ctx = new AudioCtx();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (ctx) {
        playSynthBurst(ctx, meta.id, vol, Boolean(options.isAlarm));
        if (shouldLoop) {
          synthInterval = setInterval(() => {
            if (!stopped && ctx && ctx.state !== 'closed') {
              if (ctx.state === 'suspended') ctx.resume().catch(() => {});
              playSynthBurst(ctx, meta.id, vol, Boolean(options.isAlarm));
            }
          }, options.isAlarm ? 2100 : 2400);
        }
      }
    } catch {}
  };

  if (vol > 0) {
    try {
      audioEl = new Audio(meta.fileUrl);
      audioEl.volume = vol;
      audioEl.loop = shouldLoop;
      audioEl.preload = 'auto';
      const playPromise = audioEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (!stopped) {
            if (audioEl) {
              try {
                audioEl.pause();
                audioEl.src = '';
              } catch {}
              audioEl = null;
            }
            startSynthFallback();
          }
        });
      }
    } catch {
      startSynthFallback();
    }
  }

  if (shouldVibrate) {
    triggerVibration();
    if (shouldLoop) {
      vibrateInterval = setInterval(triggerVibration, 2200);
    }
  }

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (synthInterval) {
      clearInterval(synthInterval);
      synthInterval = null;
    }
    if (vibrateInterval) {
      clearInterval(vibrateInterval);
      vibrateInterval = null;
    }
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(0);
      }
    } catch {}
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.currentTime = 0;
        audioEl.src = '';
      } catch {}
      audioEl = null;
    }
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
    if (activeStopper === stop) {
      activeStopper = null;
    }
  };

  if (options.exclusive !== false) {
    activeStopper = stop;
  }

  return stop;
}
