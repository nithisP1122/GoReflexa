/**
 * Pure deterministic helpers & state rules for GoReflexa Voice Only Mode:
 * - Persistent multi-message session (never auto-exits after send)
 * - Exact 3-second silence auto-send timer (no 13s/15s delay)
 * - Pre-send Oops voice cancellation & Undo button during the 3-second pending window
 */

export const AUTO_SEND_SILENCE_MS = 3000;
export const OOPS_INTERIM_GRACE_MS = 450;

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

/**
 * Extracts newly appended words when a continuous speech engine re-emits
 * an extended interim string after a short pause.
 */
export function extractNewlyAppendedSpeech(previous: string, current: string): string {
  const prevNorm = String(previous || '').trim();
  const currNorm = String(current || '').trim();
  if (!prevNorm) return currNorm;
  if (!currNorm) return '';
  if (currNorm.toLowerCase().startsWith(prevNorm.toLowerCase())) {
    return currNorm.slice(prevNorm.length).trim();
  }
  return currNorm;
}

export interface AutoSendGuardState {
  isVoiceModeActive: boolean;
  isSending: boolean;
  transcript: string;
  generationMatches?: boolean;
  cancelled?: boolean;
  lastSentSignature?: { text: string; timestampMs: number } | null;
  nowMs?: number;
}

/**
 * Prevents duplicate auto-sends caused by stale timers, cancelled transcripts,
 * standalone Oops commands, or concurrent in-flight submissions.
 */
export function canAutoSendTranscript(state: AutoSendGuardState): boolean {
  if (!state.isVoiceModeActive || state.isSending || state.cancelled) return false;
  if (state.generationMatches === false) return false;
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

export interface VoiceAutoSendResult {
  ok: boolean;
  clientMessageId?: string;
  error?: string;
}

export interface VoiceSessionSnapshot {
  voiceModeEnabled: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  isSending: boolean;
  transcript: string;
  pendingSend: boolean;
  undoAvailable: boolean;
  generation: number;
  lastSentSignature: { text: string; timestampMs: number } | null;
}

export function createInitialVoiceSession(voiceModeEnabled = true): VoiceSessionSnapshot {
  return {
    voiceModeEnabled,
    isListening: voiceModeEnabled,
    isSpeaking: false,
    isSending: false,
    transcript: '',
    pendingSend: false,
    undoAvailable: false,
    generation: 0,
    lastSentSignature: null,
  };
}

/**
 * Cancels ONLY an active pre-send pending message via Undo tap or standalone "Oops" voice command.
 * Does nothing to already-sent messages; always keeps Voice Mode active and mic listening.
 */
export function cancelPendingVoiceSend(state: VoiceSessionSnapshot): {
  next: VoiceSessionSnapshot;
  cancelledPending: boolean;
} {
  if (!state.pendingSend || state.isSending) {
    return {
      next: {
        ...state,
        transcript: '',
        isSpeaking: false,
        pendingSend: false,
        undoAvailable: false,
        isListening: state.voiceModeEnabled,
      },
      cancelledPending: false,
    };
  }
  return {
    next: {
      ...state,
      transcript: '',
      isSpeaking: false,
      pendingSend: false,
      undoAvailable: false,
      isListening: state.voiceModeEnabled,
      generation: state.generation + 1,
    },
    cancelledPending: true,
  };
}

/**
 * Completes a message submission inside persistent Voice Mode:
 * - Clears sent transcript & pending-send/Undo flags
 * - Preserves voiceModeEnabled = true so user can send consecutive messages without re-swiping
 * - Re-enables microphone listening automatically
 */
export function completeVoiceMessageSend(
  state: VoiceSessionSnapshot,
  sentText: string,
  nowMs: number = Date.now()
): VoiceSessionSnapshot {
  return {
    ...state,
    isSending: false,
    isSpeaking: false,
    transcript: '',
    pendingSend: false,
    undoAvailable: false,
    isListening: state.voiceModeEnabled,
    generation: state.generation + 1,
    lastSentSignature: { text: sentText.trim(), timestampMs: nowMs },
  };
}

export interface ActiveUndoEntry {
  clientMessageId: string;
  serverMessageId?: string;
  text: string;
  sentAtMs: number;
  expiresAtMs: number;
}
