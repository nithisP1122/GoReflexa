'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Mic, MicOff, X, Clock, RotateCcw, Keyboard, AlertCircle, ChevronDown } from 'lucide-react';
import {
  AUTO_SEND_SILENCE_MS,
  isStandaloneOopsCommand,
  mergeTranscriptChunks,
  canAutoSendTranscript,
  ActiveUndoEntry,
  VoiceAutoSendResult,
} from '../../utils/voiceOnlyMode';

interface VoiceOnlyModePanelProps {
  conversationId: string;
  onAutoSendText: (
    text: string,
    existingClientMessageId?: string
  ) => Promise<VoiceAutoSendResult> | VoiceAutoSendResult;
  onTranscriptChange?: (transcript: string) => void;
  onRecallLastSent: () => void;
  activeUndo: ActiveUndoEntry | null;
  undoSecondsRemaining: number;
  onDismissUndo: () => void;
  onExit: (unsentTranscriptToKeep?: string) => void;
}

type SpeechEngineKind = 'native_android' | 'web_speech' | 'unsupported';

interface NativeSpeechEventDetail {
  type?: 'ready' | 'speech_start' | 'rms' | 'partial' | 'final' | 'idle_timeout' | 'permission_denied' | 'error';
  text?: string;
  level?: number;
  error?: string;
}

function getNativeBridge(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).GoReflexaNative || null;
}

function detectSpeechEngine(): SpeechEngineKind {
  if (typeof window === 'undefined') return 'unsupported';
  const native = getNativeBridge();
  if (native && typeof native.isNativeSpeechRecognitionAvailable === 'function') {
    try {
      if (native.isNativeSpeechRecognitionAvailable()) {
        return 'native_android';
      }
    } catch {
      // fall through
    }
  }
  const WinSpeech =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (typeof WinSpeech === 'function') {
    return 'web_speech';
  }
  return 'unsupported';
}

export const VoiceOnlyModePanel: React.FC<VoiceOnlyModePanelProps> = ({
  conversationId,
  onAutoSendText,
  onTranscriptChange,
  onRecallLastSent,
  activeUndo,
  undoSecondsRemaining,
  onDismissUndo,
  onExit,
}) => {
  const [engineKind, setEngineKind] = useState<SpeechEngineKind>('unsupported');
  const [statusState, setStatusState] = useState<
    | 'initializing'
    | 'listening'
    | 'sending'
    | 'send_failed'
    | 'permission_denied'
    | 'network_error'
    | 'unsupported'
  >('initializing');
  const [errorDetail, setErrorDetail] = useState<string>('');
  const [committedText, setCommittedText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [silenceRemainingSec, setSilenceRemainingSec] = useState<number>(3);
  const [micLevel, setMicLevel] = useState<number>(0.18);
  const [unsentExitPrompt, setUnsentExitPrompt] = useState(false);
  const [failedSendState, setFailedSendState] = useState<{
    text: string;
    clientMessageId?: string;
    error: string;
  } | null>(null);

  const isActiveRef = useRef(true);
  const isSendingRef = useRef(false);
  const committedRef = useRef('');
  const interimRef = useRef('');
  const lastSentSigRef = useRef<{ text: string; timestampMs: number } | null>(null);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const webRecognitionRef = useRef<any>(null);
  const webMediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafLevelRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);
  const activeUndoRef = useRef<ActiveUndoEntry | null>(activeUndo);
  activeUndoRef.current = activeUndo;

  const fullTranscript = mergeTranscriptChunks(committedText, interimText);

  useEffect(() => {
    onTranscriptChange?.(fullTranscript);
  }, [fullTranscript, onTranscriptChange]);

  const clearSilenceTimers = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  const stopAllCapture = useCallback(() => {
    clearSilenceTimers();

    const native = getNativeBridge();
    if (native && typeof native.stopNativeSpeechRecognition === 'function') {
      try {
        native.stopNativeSpeechRecognition();
      } catch {
        // ignore
      }
    }

    if (webRecognitionRef.current) {
      try {
        webRecognitionRef.current.onend = null;
        webRecognitionRef.current.onerror = null;
        webRecognitionRef.current.onresult = null;
        webRecognitionRef.current.stop();
      } catch {
        // ignore
      }
      webRecognitionRef.current = null;
    }

    if (rafLevelRef.current !== null) {
      cancelAnimationFrame(rafLevelRef.current);
      rafLevelRef.current = null;
    }

    if (webMediaStreamRef.current) {
      webMediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      webMediaStreamRef.current = null;
    }

    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, [clearSilenceTimers]);

  const flushTranscriptAutoSend = useCallback(
    async (retryEntry?: { text: string; clientMessageId?: string }) => {
      clearSilenceTimers();
      const combined = retryEntry
        ? String(retryEntry.text || '').trim()
        : mergeTranscriptChunks(committedRef.current, interimRef.current);
      if (!combined) return;

      // Standalone "Oops" cancels the most recent auto-sent message instead of sending "Oops"
      if (isStandaloneOopsCommand(combined)) {
        committedRef.current = '';
        interimRef.current = '';
        setCommittedText('');
        setInterimText('');
        setSilenceRemainingSec(3);
        onTranscriptChange?.('');
        if (activeUndoRef.current) {
          onRecallLastSent();
        }
        return;
      }

      if (
        !retryEntry &&
        !canAutoSendTranscript({
          isVoiceModeActive: isActiveRef.current,
          isSending: isSendingRef.current,
          transcript: combined,
          lastSentSignature: lastSentSigRef.current,
        })
      ) {
        return;
      }

      isSendingRef.current = true;
      setStatusState('sending');
      setErrorDetail('');
      setFailedSendState(null);
      lastSentSigRef.current = { text: combined, timestampMs: Date.now() };
      // Preserve text in refs/composer until server confirms delivery
      committedRef.current = combined;
      interimRef.current = '';
      setCommittedText(combined);
      setInterimText('');
      setSilenceRemainingSec(3);

      try {
        const res = await onAutoSendText(combined, retryEntry?.clientMessageId);
        if (!isActiveRef.current) return;

        if (res && res.ok === false) {
          const errMsg =
            res.error || 'Message delivery failed. Check your connection and retry.';
          setFailedSendState({
            text: combined,
            clientMessageId: res.clientMessageId,
            error: errMsg,
          });
          setErrorDetail(errMsg);
          setStatusState('send_failed');
          onTranscriptChange?.(combined);
          return;
        }

        // Send succeeded: clear local buffers, stop mic capture, and exit Voice Mode cleanly to normal chat
        committedRef.current = '';
        interimRef.current = '';
        setCommittedText('');
        setInterimText('');
        setFailedSendState(null);
        onTranscriptChange?.('');
        isActiveRef.current = false;
        stopAllCapture();
        onExit('');
      } catch (err: any) {
        if (!isActiveRef.current) return;
        const errMsg = err?.message || 'Message delivery failed. Check your connection and retry.';
        setFailedSendState({
          text: combined,
          clientMessageId: retryEntry?.clientMessageId,
          error: errMsg,
        });
        setErrorDetail(errMsg);
        setStatusState('send_failed');
        onTranscriptChange?.(combined);
      } finally {
        isSendingRef.current = false;
      }
    },
    [clearSilenceTimers, onAutoSendText, onExit, onRecallLastSent, onTranscriptChange, stopAllCapture]
  );

  const scheduleAutoSendSilenceTimer = useCallback(() => {
    clearSilenceTimers();
    const current = mergeTranscriptChunks(committedRef.current, interimRef.current);
    if (!current) {
      setSilenceRemainingSec(3);
      return;
    }

    // Fast-path standalone "Oops" command when Undo banner is active
    if (isStandaloneOopsCommand(current) && activeUndoRef.current) {
      silenceTimerRef.current = setTimeout(() => {
        void flushTranscriptAutoSend();
      }, 650);
      return;
    }

    const startedAt = Date.now();
    setSilenceRemainingSec(3);
    countdownIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const left = Math.max(1, Math.ceil((AUTO_SEND_SILENCE_MS - elapsed) / 1000));
      setSilenceRemainingSec(left);
    }, 250);

    silenceTimerRef.current = setTimeout(() => {
      void flushTranscriptAutoSend();
    }, AUTO_SEND_SILENCE_MS);
  }, [clearSilenceTimers, flushTranscriptAutoSend]);

  const startRecognitionSession = useCallback(async () => {
    const detected = detectSpeechEngine();
    setEngineKind(detected);

    if (detected === 'unsupported') {
      setStatusState('unsupported');
      setErrorDetail(
        'Live speech recognition is unavailable on this browser or WebView.'
      );
      return;
    }

    setErrorDetail('');
    setStatusState('initializing');

    if (detected === 'native_android') {
      const native = getNativeBridge();
      try {
        const lang = typeof navigator !== 'undefined' ? navigator.language || 'en-US' : 'en-US';
        native.startNativeSpeechRecognition(lang);
      } catch (err: any) {
        setStatusState('network_error');
        setErrorDetail(err?.message || 'Unable to start native voice recognition.');
      }
      return;
    }

    // Web Speech API + getUserMedia microphone waveform monitor
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        if (!isActiveRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        webMediaStreamRef.current = stream;

        try {
          const Ctx = window.AudioContext || (window as any).webkitAudioContext;
          if (Ctx) {
            const ctx = new Ctx();
            audioCtxRef.current = ctx;
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 64;
            src.connect(analyser);
            const dataArr = new Uint8Array(analyser.frequencyBinCount);
            const tickLevel = () => {
              if (!isActiveRef.current) return;
              analyser.getByteFrequencyData(dataArr);
              let sum = 0;
              for (let i = 0; i < dataArr.length; i++) sum += dataArr[i];
              const avg = sum / (dataArr.length || 1) / 255;
              setMicLevel(Math.max(0.14, Math.min(1, avg * 2.2)));
              rafLevelRef.current = requestAnimationFrame(tickLevel);
            };
            rafLevelRef.current = requestAnimationFrame(tickLevel);
          }
        } catch {
          // AudioContext meter is enhancement-only
        }
      }
    } catch (permErr: any) {
      const name = String(permErr?.name || '');
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setStatusState('permission_denied');
        setErrorDetail(
          'Microphone permission was denied. Please allow microphone access to use Voice Only Mode.'
        );
        return;
      }
    }

    const WinSpeech =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!WinSpeech) {
      setStatusState('unsupported');
      setErrorDetail('Speech recognition API not available in this browser.');
      return;
    }

    const launchWebSpeech = () => {
      if (!isActiveRef.current) return;
      const rec = new WinSpeech();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
      webRecognitionRef.current = rec;

      rec.onstart = () => {
        if (!isActiveRef.current) return;
        setStatusState('listening');
      };

      rec.onresult = (event: any) => {
        if (!isActiveRef.current) return;
        let newlyCommitted = '';
        let liveInterim = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const chunk = res[0]?.transcript || '';
          if (res.isFinal) {
            newlyCommitted = mergeTranscriptChunks(newlyCommitted, chunk);
          } else {
            liveInterim = mergeTranscriptChunks(liveInterim, chunk);
          }
        }

        if (newlyCommitted) {
          // Handle immediate standalone "Oops" vocal command when Undo window is active
          if (
            !committedRef.current &&
            isStandaloneOopsCommand(newlyCommitted) &&
            activeUndoRef.current
          ) {
            committedRef.current = '';
            interimRef.current = '';
            setCommittedText('');
            setInterimText('');
            clearSilenceTimers();
            onRecallLastSent();
            return;
          }
          committedRef.current = mergeTranscriptChunks(committedRef.current, newlyCommitted);
          setCommittedText(committedRef.current);
        }

        interimRef.current = liveInterim;
        setInterimText(liveInterim);
        scheduleAutoSendSilenceTimer();
      };

      rec.onerror = (event: any) => {
        if (!isActiveRef.current) return;
        const code = String(event?.error || '');
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setStatusState('permission_denied');
          setErrorDetail('Microphone access denied. Enable permissions and retry.');
          return;
        }
        if (code === 'network') {
          setStatusState('network_error');
          setErrorDetail('Network connection interrupted speech recognition.');
          return;
        }
        if (code === 'no-speech' || code === 'aborted') {
          return;
        }
        setErrorDetail(`Speech recognition issue (${code}). Retrying...`);
      };

      rec.onend = () => {
        if (!isActiveRef.current) return;
        if (
          webRecognitionRef.current === rec &&
          statusState !== 'permission_denied' &&
          statusState !== 'unsupported'
        ) {
          setTimeout(() => {
            if (isActiveRef.current) launchWebSpeech();
          }, 220);
        }
      };

      try {
        rec.start();
      } catch {
        setTimeout(() => {
          if (isActiveRef.current) launchWebSpeech();
        }, 450);
      }
    };

    launchWebSpeech();
  }, [clearSilenceTimers, onRecallLastSent, scheduleAutoSendSilenceTimer, statusState]);

  // Listen to Native Android SpeechRecognizer events
  useEffect(() => {
    const onNativeSpeech = (evt: Event) => {
      if (!isActiveRef.current) return;
      const detail = (evt as CustomEvent<NativeSpeechEventDetail>)?.detail;
      if (!detail) return;

      if (detail.type === 'ready' || detail.type === 'speech_start') {
        setStatusState('listening');
        setErrorDetail('');
        return;
      }

      if (detail.type === 'rms' && typeof detail.level === 'number') {
        setMicLevel(Math.max(0.14, Math.min(1, detail.level)));
        return;
      }

      if (detail.type === 'partial') {
        const partial = String(detail.text || '').trim();
        interimRef.current = partial;
        setInterimText(partial);
        setStatusState('listening');
        scheduleAutoSendSilenceTimer();
        return;
      }

      if (detail.type === 'final') {
        const finalChunk = String(detail.text || '').trim();
        interimRef.current = '';
        setInterimText('');
        if (finalChunk) {
          if (
            !committedRef.current &&
            isStandaloneOopsCommand(finalChunk) &&
            activeUndoRef.current
          ) {
            committedRef.current = '';
            setCommittedText('');
            clearSilenceTimers();
            onRecallLastSent();
            return;
          }
          committedRef.current = mergeTranscriptChunks(committedRef.current, finalChunk);
          setCommittedText(committedRef.current);
          scheduleAutoSendSilenceTimer();
        }
        return;
      }

      if (detail.type === 'permission_denied') {
        setStatusState('permission_denied');
        setErrorDetail(
          detail.error || 'Microphone permission is required for Android Voice Only Mode.'
        );
        return;
      }

      if (detail.type === 'error') {
        setStatusState('network_error');
        setErrorDetail(detail.error || 'Speech recognition interrupted. Check internet connection.');
      }
    };

    window.addEventListener('goreflexa_native_speech', onNativeSpeech);
    return () => window.removeEventListener('goreflexa_native_speech', onNativeSpeech);
  }, [clearSilenceTimers, onRecallLastSent, scheduleAutoSendSilenceTimer]);

  // Mount & cleanup across conversation switches or chat exit
  useEffect(() => {
    isActiveRef.current = true;
    committedRef.current = '';
    interimRef.current = '';
    setCommittedText('');
    setInterimText('');
    setFailedSendState(null);
    setSilenceRemainingSec(3);
    void startRecognitionSession();

    return () => {
      isActiveRef.current = false;
      stopAllCapture();
    };
  }, [conversationId]);

  const cancelVoiceSession = () => {
    isActiveRef.current = false;
    stopAllCapture();
    committedRef.current = '';
    interimRef.current = '';
    setCommittedText('');
    setInterimText('');
    setFailedSendState(null);
    onTranscriptChange?.('');
    onExit('');
  };

  const requestExit = () => {
    const unsent = mergeTranscriptChunks(committedRef.current, interimRef.current);
    if (unsent) {
      setUnsentExitPrompt(true);
      return;
    }
    cancelVoiceSession();
  };

  const waveformHeights = [0.42, 0.72, 0.98, 0.56, 0.85, 0.64, 0.92, 0.5, 0.76, 0.46];

  return (
    <div
      data-testid="voice-only-mode-panel"
      onTouchStart={(e) => {
        swipeStartYRef.current = e.touches[0]?.clientY ?? null;
      }}
      onTouchEnd={(e) => {
        if (swipeStartYRef.current === null) return;
        const endY = e.changedTouches[0]?.clientY ?? swipeStartYRef.current;
        if (endY - swipeStartYRef.current > 48) {
          requestExit();
        }
        swipeStartYRef.current = null;
      }}
      className="shrink-0 relative bg-gradient-to-t from-[#FAF7F0] via-[#F5F0E6]/96 to-[#F5F0E6]/88 border-t border-[#E3DDD0] px-4 pt-2.5 pb-3 animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      {/* Top Bar: Compact Cancel / Type / Swipe Down Handle */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="voice-cancel-btn"
            onClick={cancelVoiceSession}
            aria-label="Cancel voice recording"
            title="Cancel Voice Mode"
            className="h-7 px-2.5 rounded-full bg-[#FAF7F0] border border-[#E3DDD0] hover:border-[#C25447] text-[#C25447] inline-flex items-center gap-1 text-[11px] font-bold shadow-xs transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>Cancel</span>
          </button>

          <button
            type="button"
            data-testid="voice-only-close-btn"
            onClick={requestExit}
            aria-label="Return to normal texting"
            title="Switch to typing"
            className="h-7 px-2.5 rounded-full bg-[#FAF7F0] border border-[#E3DDD0] hover:border-[#174F4B] text-[#263746] inline-flex items-center gap-1 text-[11px] font-bold shadow-xs transition cursor-pointer"
          >
            <Keyboard className="h-3 w-3 text-[#174F4B]" />
            <span>Type</span>
          </button>
        </div>

        <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#48565C]">
          <ChevronDown className="h-3.5 w-3.5 text-[#174F4B]" />
          <span>Swipe down to close</span>
        </div>
      </div>

      {/* Floating Circular Animated Voice Orb (GoReflexa Deep Teal & Warm Ivory) */}
      <div className="flex flex-col items-center text-center max-w-md mx-auto w-full space-y-2">
        <div className="relative flex items-center justify-center h-32 w-32 sm:h-36 sm:w-36 shrink-0">
          {/* Outer glowing aura ring */}
          <span
            aria-hidden="true"
            style={{
              transform: `scale(${statusState === 'listening' ? 1 + micLevel * 0.14 : 1})`,
            }}
            className="absolute h-28 w-28 sm:h-32 sm:w-32 rounded-full bg-gradient-to-tr from-[#DCE7DF]/75 via-[#174F4B]/18 to-[#FAF7F0]/80 border border-[#174F4B]/20 shadow-[0_0_32px_rgba(23,79,75,0.28)] transition-transform duration-150 pointer-events-none"
          />
          {/* Inner glowing pulse ring */}
          <span
            aria-hidden="true"
            style={{
              transform: `scale(${statusState === 'listening' ? 1 + micLevel * 0.08 : 1})`,
            }}
            className="absolute h-24 w-24 sm:h-28 sm:w-28 rounded-full bg-[#174F4B]/20 border border-[#FAF7F0]/70 transition-transform duration-150 pointer-events-none"
          />
          {/* Main Floating Deep Teal Orb with live Waveform */}
          <div className="relative h-20 w-20 sm:h-24 sm:w-24 rounded-full bg-gradient-to-br from-[#1F635D] via-[#174F4B] to-[#113D3A] text-[#FAF7F0] shadow-[0_12px_32px_-4px_rgba(23,79,75,0.65),inset_0_2px_10px_rgba(250,247,240,0.25)] flex items-center justify-center border-2 border-[#FAF7F0]/85">
            {statusState === 'permission_denied' || statusState === 'unsupported' ? (
              <MicOff className="h-7 w-7 text-[#FAF7F0]" />
            ) : (
              <div className="flex items-center justify-center gap-1 h-9 px-2" aria-hidden="true">
                {waveformHeights.slice(0, 7).map((base, idx) => {
                  const barPx =
                    statusState === 'listening'
                      ? Math.round(7 + base * micLevel * 22)
                      : statusState === 'sending'
                      ? 12
                      : 7;
                  return (
                    <span
                      key={idx}
                      style={{ height: `${barPx}px` }}
                      className="w-1 rounded-full bg-[#FAF7F0] shadow-[0_0_8px_rgba(250,247,240,0.55)] transition-all duration-100"
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Status + Countdown Subtitle below Orb */}
        <div className="space-y-1 w-full">
          <div className="inline-flex items-center justify-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                statusState === 'listening'
                  ? 'bg-[#174F4B] animate-pulse'
                  : statusState === 'send_failed' || statusState === 'permission_denied'
                  ? 'bg-[#C25447]'
                  : 'bg-[#1F635D]'
              }`}
            />
            <p className="text-xs font-extrabold text-[#174F4B]" data-testid="voice-status-text">
              {statusState === 'initializing'
                ? 'Preparing microphone...'
                : statusState === 'sending'
                ? 'Sending...'
                : statusState === 'send_failed'
                ? 'Delivery failed — text preserved'
                : statusState === 'permission_denied'
                ? 'Microphone access needed'
                : statusState === 'network_error'
                ? 'Recognition paused'
                : statusState === 'unsupported'
                ? 'Speech recognition unsupported'
                : fullTranscript
                ? `Listening • Auto-send in ${silenceRemainingSec}s`
                : 'Listening...'}
            </p>
          </div>

          {fullTranscript && statusState !== 'send_failed' && (
            <p
              data-testid="voice-transcript-preview"
              className="text-xs font-semibold text-[#263746] bg-[#FAF7F0] border border-[#E3DDD0] rounded-xl px-3 py-1.5 max-w-sm mx-auto truncate shadow-2xs"
            >
              &ldquo;{fullTranscript}&rdquo;
            </p>
          )}
        </div>

        {/* Explicit Error / Retry / Permission Card (compact above composer) */}
        {statusState === 'send_failed' && failedSendState ? (
          <div
            data-testid="voice-send-error-card"
            className="w-full rounded-2xl border border-[#C25447]/40 bg-[#FAF7F0] p-3 text-left space-y-2 shadow-xs"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-[#C25447] shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-bold text-[#C25447]">{failedSendState.error}</p>
                <p className="text-xs font-semibold text-[#263746] truncate">
                  &ldquo;{failedSendState.text}&rdquo;
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="voice-retry-btn"
                onClick={() => void flushTranscriptAutoSend(failedSendState)}
                className="px-3.5 py-1 rounded-full bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Retry Send</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const keep = failedSendState.text;
                  isActiveRef.current = false;
                  stopAllCapture();
                  onExit(keep);
                }}
                className="px-3 py-1 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] text-[#263746] text-xs font-bold cursor-pointer"
              >
                Edit in Chat
              </button>
              <button
                type="button"
                onClick={cancelVoiceSession}
                className="px-2.5 py-1 text-xs font-semibold text-[#48565C] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : statusState === 'permission_denied' ||
          statusState === 'network_error' ||
          statusState === 'unsupported' ? (
          <div className="w-full rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-3 text-left space-y-2 shadow-xs">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5" />
              <p className="text-xs font-medium text-[#263746] leading-snug">{errorDetail}</p>
            </div>
            <div className="flex items-center gap-2">
              {statusState !== 'unsupported' && (
                <button
                  type="button"
                  onClick={() => void startRecognitionSession()}
                  className="px-3 py-1 rounded-full bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] text-xs font-bold cursor-pointer"
                >
                  Retry Mic
                </button>
              )}
              <button
                type="button"
                onClick={requestExit}
                className="px-3 py-1 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] text-[#263746] text-xs font-bold cursor-pointer"
              >
                Switch to Typing
              </button>
            </div>
          </div>
        ) : null}

        {/* Active Undo Toast inside Voice Mode */}
        {activeUndo && (
          <div
            data-testid="voice-undo-banner"
            className="w-full rounded-2xl bg-[#174F4B] text-[#FAF7F0] px-3.5 py-2 shadow-md flex items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 min-w-0 text-left">
              <RotateCcw className="h-3.5 w-3.5 text-[#DCE7DF] shrink-0" />
              <p className="text-xs font-bold truncate">
                Message sent ({undoSecondsRemaining}s) — Say &ldquo;Oops&rdquo; or Undo
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="voice-undo-btn"
                onClick={onRecallLastSent}
                className="px-2.5 py-0.5 rounded-full bg-[#FAF7F0] hover:bg-[#DCE7DF] text-[#174F4B] text-xs font-extrabold cursor-pointer transition"
              >
                Undo
              </button>
              <button
                type="button"
                onClick={onDismissUndo}
                aria-label="Dismiss undo bar"
                className="p-0.5 text-[#DCE7DF] hover:text-[#FAF7F0] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Unsent Transcript Guard */}
        {unsentExitPrompt && (
          <div className="w-full rounded-2xl border border-[#174F4B]/30 bg-[#FAF7F0] p-3 shadow-sm space-y-2 text-left">
            <p className="text-xs font-bold text-[#263746]">
              Keep your unsent voice transcript in the message box?
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const keep = mergeTranscriptChunks(committedRef.current, interimRef.current);
                  isActiveRef.current = false;
                  stopAllCapture();
                  onExit(keep);
                }}
                className="px-3 py-1 rounded-full bg-[#174F4B] text-[#FAF7F0] text-xs font-bold cursor-pointer"
              >
                Move to Text Box
              </button>
              <button
                type="button"
                onClick={() => {
                  isActiveRef.current = false;
                  stopAllCapture();
                  onExit('');
                }}
                className="px-3 py-1 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] text-[#263746] text-xs font-bold cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => setUnsentExitPrompt(false)}
                className="px-2.5 py-1 text-xs font-semibold text-[#48565C] cursor-pointer"
              >
                Stay
              </button>
            </div>
          </div>
        )}

        {!fullTranscript && statusState === 'listening' && (
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#48565C]">
            <Clock className="h-3 w-3 text-[#174F4B] shrink-0" />
            <span>
              Auto-send in 3s ({engineKind === 'native_android' ? 'Android Speech' : engineKind === 'web_speech' ? 'Web Speech' : 'Voice Mode'})
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
