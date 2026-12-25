/**
 * Pure deterministic helpers & safety guards for GoReflexa Voice Only Mode.
 */

export const AUTO_SEND_SILENCE_MS = 3000;
export const UNDO_WINDOW_MS = 15000;

/**
 * Matches ONLY standalone "oops" voice commands (e.g. "oops", "Oops.", "Oops!").
 * Ordinary sentences containing "oops" (e.g. "Oops I left my keys at work") return false.
 */
export function isStandaloneOopsCommand(transcript: string): boolean {
  const cleaned = String(transcript || '')
    .trim()
    .toLowerCase()
    .replace(/^[.,!?;:"'()\s]+|[.,!?;:"'()\s]+$/g, '');
  return cleaned === 'oops';
}

/**
 * Combines committed final speech text and active interim speech without losing spaces
 * or splitting sentences across brief recognition restarts.
 */
export function mergeTranscriptChunks(committed: string, interim: string): string {
  const left = String(committed || '').trim();
  const right = String(interim || '').trim();
  if (!left) return right;
  if (!right) return left;
  return `${left} ${right}`.replace(/\s+/g, ' ').trim();
}

export interface AutoSendGuardState {
  isVoiceModeActive: boolean;
  isSending: boolean;
  transcript: string;
  lastSentSignature?: { text: string; timestampMs: number } | null;
  nowMs?: number;
}

/**
 * Prevents duplicate auto-sends caused by repeated recognition end events or concurrent timers.
 */
export function canAutoSendTranscript(state: AutoSendGuardState): boolean {
  if (!state.isVoiceModeActive || state.isSending) return false;
  const normalized = String(state.transcript || '').trim();
  if (!normalized) return false;
  if (isStandaloneOopsCommand(normalized)) return false;

  const now = state.nowMs ?? Date.now();
  if (
    state.lastSentSignature &&
    state.lastSentSignature.text === normalized &&
    now - state.lastSentSignature.timestampMs < 1200
  ) {
    return false;
  }
  return true;
}

export interface ActiveUndoEntry {
  clientMessageId: string;
  serverMessageId?: string;
  text: string;
  sentAtMs: number;
  expiresAtMs: number;
}

export interface VoiceAutoSendResult {
  ok: boolean;
  clientMessageId?: string;
  error?: string;
}

export function isUndoWindowActive(entry: ActiveUndoEntry | null, nowMs: number = Date.now()): boolean {
  if (!entry) return false;
  return nowMs <= entry.expiresAtMs;
}
