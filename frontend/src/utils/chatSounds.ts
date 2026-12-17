'use client';

/**
 * WhatsApp-style low-latency chat message sound synthesizer using Web Audio API.
 * - Zero network requests, zero audio-file decode delay, works offline on Web & Android WebView.
 * - Outgoing sent tone: crisp soft tactile "pop" (~65 ms).
 * - Incoming received tone: warm WhatsApp-inspired two-note double-pop chime (~190 ms).
 */

let sharedAudioCtx: AudioContext | null = null;
let lastSentToneAt = 0;
let lastReceivedToneAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

/**
 * Call inside any user gesture (tap, focus, keydown, Send click) to unlock Web Audio
 * on Android WebView, iOS Safari, and Chrome so incoming chat tones play immediately.
 */
export function unlockChatAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

/**
 * Plays a crisp, soft WhatsApp-style outgoing message "pop" tone (~65 ms).
 */
export function playMessageSentTone(enabled = true): void {
  if (!enabled) return;
  const nowMs = Date.now();
  if (nowMs - lastSentToneAt < 60) return;
  lastSentToneAt = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;

  const trigger = () => {
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      // Crisp tactile upward bubble pop (WhatsApp outgoing feel)
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.055);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.072);
    } catch {
      // Non-fatal audio playback error
    }
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}

/**
 * Plays a clean, pleasant WhatsApp-style incoming message double-chime pop (~190 ms).
 */
export function playMessageReceivedTone(enabled = true): void {
  if (!enabled) return;
  const nowMs = Date.now();
  if (nowMs - lastReceivedToneAt < 200) return;
  lastReceivedToneAt = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;

  const trigger = () => {
    try {
      const now = ctx.currentTime;

      // Note 1: warm A5 pop (880 Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, now);
      osc1.frequency.exponentialRampToValueAtTime(910, now + 0.055);
      gain1.gain.setValueAtTime(0.0001, now);
      gain1.gain.linearRampToValueAtTime(0.18, now + 0.008);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.09);

      // Note 2: bright D6 resolution (1174.66 Hz) 70ms later
      const t2 = now + 0.07;
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1174.66, t2);
      gain2.gain.setValueAtTime(0.0001, t2);
      gain2.gain.linearRampToValueAtTime(0.2, t2 + 0.008);
      gain2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.13);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(t2);
      osc2.stop(t2 + 0.135);
    } catch {
      // Non-fatal audio playback error
    }
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}
