'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { MicOff, X, Clock, RotateCcw, Keyboard, AlertCircle, ChevronDown, Check } from 'lucide-react';
import {
  AUTO_SEND_SILENCE_MS,
  OOPS_INTERIM_GRACE_MS,
  isStandaloneOopsCommand,
  mergeTranscriptChunks,
  extractNewlyAppendedSpeech,
  canAutoSendTranscript,
  VoiceAutoSendResult,
} from '../../utils/voiceOnlyMode';

interface VoiceOnlyModePanelProps {
  conversationId: string;
  voiceModeEnabled: boolean;
  onAutoSendText: (
    text: string,
    existingClientMessageId?: string
  ) => Promise<VoiceAutoSendResult> | VoiceAutoSendResult;
  onTranscriptChange?: (transcript: string) => void;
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
  voiceModeEnabled,
  onAutoSendText,
  onTranscriptChange,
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

  // Explicit, independent Voice Mode state variables
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [committedText, setCommittedText] = useState<string>('');
  const [interimText, setInterimText] = useState<string>('');
  const [pendingSend, setPendingSend] = useState<boolean>(false);
  const [undoAvailable, setUndoAvailable] = useState<boolean>(false);
  const [silenceRemainingSec, setSilenceRemainingSec] = useState<number>(3);

  const [errorDetail, setErrorDetail] = useState<string>('');
  const [sessionNotice, setSessionNotice] = useState<string>('');
  const [micLevel, setMicLevel] = useState<number>(0.18);
  const [unsentExitPrompt, setUnsentExitPrompt] = useState(false);
  const [failedSendState, setFailedSendState] = useState<{
    text: string;
    clientMessageId?: string;
    error: string;
  } | null>(null);

  const isActiveRef = useRef<boolean>(voiceModeEnabled);
  isActiveRef.current = voiceModeEnabled;

  const isListeningRef = useRef<boolean>(false);
  const isSendingRef = useRef<boolean>(false);
  const pendingSendRef = useRef<boolean>(false);
  const statusStateRef = useRef(statusState);
  statusStateRef.current = statusState;

  const committedRef = useRef<string>('');
  const interimRef = useRef<string>('');
  const pauseBaselineInterimRef = useRef<string>('');
  const lastSentSigRef = useRef<{ text: string; timestampMs: number } | null>(null);

  // Monotonic generation & recognizer instance guards eliminate stale-timer and duplicate-mic races
  const pendingGenerationRef = useRef<number>(0);
  const recognitionInstanceTokenRef = useRef<number>(0);

  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const oopsGraceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const noticeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const restartTimerRef = useRef<NodeJS.Timeout | null>(null);

  const webRecognitionRef = useRef<any>(null);
  const webMediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafLevelRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);

  const transcript = mergeTranscriptChunks(committedText, interimText);

  useEffect(() => {
    onTranscriptChange?.(transcript);
  }, [transcript, onTranscriptChange]);

  const showTransientNotice = useCallback((msg: string) => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setSessionNotice(msg);
    noticeTimerRef.current = setTimeout(() => {
      setSessionNotice('');
      noticeTimerRef.current = null;
    }, 1800);
  }, []);

  const clearSilenceTimers = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (oopsGraceTimerRef.current) {
      clearTimeout(oopsGraceTimerRef.current);
      oopsGraceTimerRef.current = null;
    }
  }, []);

  const clearPendingState = useCallback(() => {
    pendingGenerationRef.current += 1;
    clearSilenceTimers();
    pendingSendRef.current = false;
    setPendingSend(false);
    setUndoAvailable(false);
    setIsSpeaking(false);
    setSilenceRemainingSec(3);
  }, [clearSilenceTimers]);

  const stopWebRecognitionInstanceOnly = useCallback(() => {
    recognitionInstanceTokenRef.current += 1;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (webRecognitionRef.current) {
      try {
        webRecognitionRef.current.onstart = null;
        webRecognitionRef.current.onend = null;
        webRecognitionRef.current.onerror = null;
        webRecognitionRef.current.onresult = null;
        webRecognitionRef.current.abort?.();
        webRecognitionRef.current.stop?.();
      } catch {
        // ignore
      }
      webRecognitionRef.current = null;
    }
  }, []);

  const stopAllCapture = useCallback(() => {
    clearPendingState();
    stopWebRecognitionInstanceOnly();

    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }

    const native = getNativeBridge();
    if (native && typeof native.stopNativeSpeechRecognition === 'function') {
      try {
        native.stopNativeSpeechRecognition();
      } catch {
        // ignore
      }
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

    isListeningRef.current = false;
    setIsListening(false);
  }, [clearPendingState, stopWebRecognitionInstanceOnly]);

  const launchWebSpeechInstance = useCallback(
    (onResultHandler: (event: any) => void) => {
      if (!isActiveRef.current) return;
      const WinSpeech =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!WinSpeech) return;

      stopWebRecognitionInstanceOnly();
      const myToken = ++recognitionInstanceTokenRef.current;

      const rec = new WinSpeech();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
      webRecognitionRef.current = rec;

      rec.onstart = () => {
        if (!isActiveRef.current || recognitionInstanceTokenRef.current !== myToken) return;
        isListeningRef.current = true;
        setIsListening(true);
        if (!isSendingRef.current) {
          setStatusState('listening');
        }
      };

      rec.onresult = (event: any) => {
        if (!isActiveRef.current || recognitionInstanceTokenRef.current !== myToken) return;
        onResultHandler(event);
      };

      rec.onerror = (event: any) => {
        if (!isActiveRef.current || recognitionInstanceTokenRef.current !== myToken) return;
        const code = String(event?.error || '');
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          isListeningRef.current = false;
          setIsListening(false);
          setStatusState('permission_denied');
          setErrorDetail('Microphone access denied. Enable permissions and retry.');
          return;
        }
        if (code === 'network') {
          isListeningRef.current = false;
          setIsListening(false);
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
        if (!isActiveRef.current || recognitionInstanceTokenRef.current !== myToken) return;
        if (
          statusStateRef.current === 'permission_denied' ||
          statusStateRef.current === 'unsupported' ||
          statusStateRef.current === 'network_error'
        ) {
          isListeningRef.current = false;
          setIsListening(false);
          return;
        }
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => {
          if (isActiveRef.current && recognitionInstanceTokenRef.current === myToken) {
            launchWebSpeechInstance(onResultHandler);
          }
        }, 160);
      };

      try {
        rec.start();
      } catch {
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => {
          if (isActiveRef.current && recognitionInstanceTokenRef.current === myToken) {
            launchWebSpeechInstance(onResultHandler);
          }
        }, 350);
      }
    },
    [stopWebRecognitionInstanceOnly]
  );

  const webOnResultRef = useRef<(event: any) => void>(() => {});

  const restartRecognizerCleanly = useCallback(() => {
    if (!isActiveRef.current) return;
    pauseBaselineInterimRef.current = '';

    const detected = detectSpeechEngine();
    if (detected === 'native_android') {
      const native = getNativeBridge();
      if (native && typeof native.startNativeSpeechRecognition === 'function') {
        try {
          const lang = typeof navigator !== 'undefined' ? navigator.language || 'en-US' : 'en-US';
          native.startNativeSpeechRecognition(lang);
          isListeningRef.current = true;
          setIsListening(true);
          setStatusState('listening');
        } catch {
          // keep listening with existing native loop
        }
      }
      return;
    }

    if (detected === 'web_speech') {
      stopWebRecognitionInstanceOnly();
      const scheduledToken = recognitionInstanceTokenRef.current;
      restartTimerRef.current = setTimeout(() => {
        if (isActiveRef.current && recognitionInstanceTokenRef.current === scheduledToken) {
          launchWebSpeechInstance((evt) => webOnResultRef.current(evt));
        }
      }, 120);
    }
  }, [launchWebSpeechInstance, stopWebRecognitionInstanceOnly]);

  /**
   * Cancels ONLY the currently pending (unsent) message during the 3-second countdown
   * via "Oops" voice command or tapping the Undo button. Never recalls already-sent messages,
   * never exits Voice Mode, and automatically resumes clean microphone listening.
   */
  const cancelPendingByCommand = useCallback(
    (reason: 'oops' | 'undo') => {
      const hadPending = pendingSendRef.current || Boolean(committedRef.current || interimRef.current);
      clearPendingState();
      committedRef.current = '';
      interimRef.current = '';
      pauseBaselineInterimRef.current = '';
      setCommittedText('');
      setInterimText('');
      setFailedSendState(null);
      setErrorDetail('');
      onTranscriptChange?.('');

      if (!isActiveRef.current) return;
      isListeningRef.current = true;
      setIsListening(true);
      setStatusState('listening');

      if (hadPending) {
        showTransientNotice(
          reason === 'oops'
            ? 'Oops detected — cancelled before sending'
            : 'Cancelled — Listening...'
        );
      }

      restartRecognizerCleanly();
    },
    [clearPendingState, onTranscriptChange, restartRecognizerCleanly, showTransientNotice]
  );

  const flushTranscriptAutoSend = useCallback(
    async (expectedGeneration?: number, retryEntry?: { text: string; clientMessageId?: string }) => {
      if (!isActiveRef.current) return;
      if (
        expectedGeneration !== undefined &&
        expectedGeneration !== pendingGenerationRef.current
      ) {
        // Timer was cancelled or invalidated by Undo, Oops, or newer speech
        return;
      }

      clearSilenceTimers();
      const combined = retryEntry
        ? String(retryEntry.text || '').trim()
        : mergeTranscriptChunks(committedRef.current, interimRef.current);

      if (!combined) {
        clearPendingState();
        return;
      }

      // Guard: standalone "Oops" must never be sent as a message
      if (isStandaloneOopsCommand(combined)) {
        cancelPendingByCommand('oops');
        return;
      }

      if (
        !retryEntry &&
        !canAutoSendTranscript({
          isVoiceModeActive: isActiveRef.current,
          isSending: isSendingRef.current,
          transcript: combined,
          generationMatches:
            expectedGeneration === undefined ||
            expectedGeneration === pendingGenerationRef.current,
          lastSentSignature: lastSentSigRef.current,
        })
      ) {
        return;
      }

      // Lock submission & immediately hide Undo control so sent messages cannot be undone after submission
      pendingGenerationRef.current += 1;
      pendingSendRef.current = false;
      setPendingSend(false);
      setUndoAvailable(false);
      setIsSpeaking(false);
      isSendingRef.current = true;
      setIsSending(true);
      setStatusState('sending');
      setErrorDetail('');
      setFailedSendState(null);
      lastSentSigRef.current = { text: combined, timestampMs: Date.now() };

      // Keep local text visible only during network flight / failure recovery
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

        // Send succeeded: clear sent transcript & pending flags, keep voiceModeEnabled = true, restart mic!
        committedRef.current = '';
        interimRef.current = '';
        pauseBaselineInterimRef.current = '';
        setCommittedText('');
        setInterimText('');
        setFailedSendState(null);
        setSilenceRemainingSec(3);
        pendingSendRef.current = false;
        setPendingSend(false);
        setUndoAvailable(false);
        setIsSpeaking(false);
        onTranscriptChange?.('');

        isListeningRef.current = true;
        setIsListening(true);
        setStatusState('listening');
        showTransientNotice('Message sent — Listening...');
        restartRecognizerCleanly();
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
        setIsSending(false);
      }
    },
    [
      cancelPendingByCommand,
      clearPendingState,
      clearSilenceTimers,
      onAutoSendText,
      onTranscriptChange,
      restartRecognizerCleanly,
      showTransientNotice,
    ]
  );

  const scheduleAutoSendSilenceTimer = useCallback(() => {
    clearSilenceTimers();
    const current = mergeTranscriptChunks(committedRef.current, interimRef.current);
    if (!current || isSendingRef.current || !isActiveRef.current) {
      pendingSendRef.current = false;
      setPendingSend(false);
      setUndoAvailable(false);
      setSilenceRemainingSec(3);
      return;
    }

    if (isStandaloneOopsCommand(current)) {
      pendingSendRef.current = false;
      setPendingSend(false);
      setUndoAvailable(false);
      setSilenceRemainingSec(3);
      return;
    }

    const scheduledGeneration = ++pendingGenerationRef.current;
    pendingSendRef.current = true;
    setPendingSend(true);
    setUndoAvailable(true);
    setIsSpeaking(false);
    pauseBaselineInterimRef.current = interimRef.current;

    const startedAt = Date.now();
    setSilenceRemainingSec(3);
    countdownIntervalRef.current = setInterval(() => {
      if (pendingGenerationRef.current !== scheduledGeneration) return;
      const elapsed = Date.now() - startedAt;
      const left = Math.max(1, Math.ceil((AUTO_SEND_SILENCE_MS - elapsed) / 1000));
      setSilenceRemainingSec(left);
    }, 200);

    silenceTimerRef.current = setTimeout(() => {
      void flushTranscriptAutoSend(scheduledGeneration);
    }, AUTO_SEND_SILENCE_MS);
  }, [clearSilenceTimers, flushTranscriptAutoSend]);

  /**
   * Handles interim/partial or final incoming speech chunks uniformly across Web Speech and Android:
   * 1. Rejects/discards incoming speech while a message is actively in-flight (`isSendingRef`).
   * 2. Prioritizes standalone "Oops" detection during the 3-second pending window without polluting transcript.
   * 3. Merges genuine new speech and resets the exact 3-second silence countdown.
   */
  const processIncomingSpeech = useCallback(
    (incomingFinal: string, incomingInterim: string) => {
      if (!isActiveRef.current || isSendingRef.current) return;

      const finalNorm = String(incomingFinal || '').trim();
      const interimNorm = String(incomingInterim || '').trim();

      if (finalNorm) {
        if (isStandaloneOopsCommand(finalNorm)) {
          if (pendingSendRef.current || committedRef.current || interimRef.current) {
            cancelPendingByCommand('oops');
          } else {
            // Spoken when nothing is pending (e.g. after message already sent): never recall, never send "Oops"
            interimRef.current = '';
            setInterimText('');
          }
          return;
        }

        if (oopsGraceTimerRef.current) {
          clearTimeout(oopsGraceTimerRef.current);
          oopsGraceTimerRef.current = null;
        }

        committedRef.current = mergeTranscriptChunks(committedRef.current, finalNorm);
        interimRef.current = '';
        pauseBaselineInterimRef.current = '';
        setCommittedText(committedRef.current);
        setInterimText('');
        setIsSpeaking(false);
        setStatusState('listening');
        scheduleAutoSendSilenceTimer();
        return;
      }

      if (interimNorm) {
        const trailingDelta = extractNewlyAppendedSpeech(
          pauseBaselineInterimRef.current,
          interimNorm
        );
        const interimLooksLikeOops =
          isStandaloneOopsCommand(interimNorm) ||
          (pendingSendRef.current &&
            Boolean(pauseBaselineInterimRef.current) &&
            isStandaloneOopsCommand(trailingDelta));

        if (interimLooksLikeOops) {
          // Pause 3s auto-send countdown immediately while verifying standalone "Oops" vs longer sentence
          clearSilenceTimers();
          setIsSpeaking(true);
          oopsGraceTimerRef.current = setTimeout(() => {
            oopsGraceTimerRef.current = null;
            if (!isActiveRef.current || isSendingRef.current) return;
            if (pendingSendRef.current || committedRef.current || interimRef.current) {
              cancelPendingByCommand('oops');
            } else {
              interimRef.current = '';
              setInterimText('');
              setIsSpeaking(false);
            }
          }, OOPS_INTERIM_GRACE_MS);
          return;
        }

        if (oopsGraceTimerRef.current) {
          clearTimeout(oopsGraceTimerRef.current);
          oopsGraceTimerRef.current = null;
        }

        interimRef.current = interimNorm;
        setInterimText(interimNorm);
        setIsSpeaking(true);
        setStatusState('listening');
        scheduleAutoSendSilenceTimer();
      }
    },
    [cancelPendingByCommand, clearSilenceTimers, scheduleAutoSendSilenceTimer]
  );

  // Keep latest Web Speech onresult handler wired without recreating SpeechRecognition
  useEffect(() => {
    webOnResultRef.current = (event: any) => {
      if (!isActiveRef.current || isSendingRef.current) return;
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
        processIncomingSpeech(newlyCommitted, '');
      }
      if (liveInterim) {
        processIncomingSpeech('', liveInterim);
      } else if (!newlyCommitted && !interimRef.current && committedRef.current && !pendingSendRef.current) {
        scheduleAutoSendSilenceTimer();
      }
    };
  }, [processIncomingSpeech, scheduleAutoSendSilenceTimer]);

  const startRecognitionSession = useCallback(async () => {
    const detected = detectSpeechEngine();
    setEngineKind(detected);

    if (detected === 'unsupported') {
      isListeningRef.current = false;
      setIsListening(false);
      setStatusState('unsupported');
      setErrorDetail('Live speech recognition is unavailable on this browser or WebView.');
      return;
    }

    setErrorDetail('');
    setStatusState('initializing');

    if (detected === 'native_android') {
      const native = getNativeBridge();
      try {
        const lang = typeof navigator !== 'undefined' ? navigator.language || 'en-US' : 'en-US';
        native.startNativeSpeechRecognition(lang);
        isListeningRef.current = true;
        setIsListening(true);
      } catch (err: any) {
        isListeningRef.current = false;
        setIsListening(false);
        setStatusState('network_error');
        setErrorDetail(err?.message || 'Unable to start native voice recognition.');
      }
      return;
    }

    // Web Speech API + single shared MediaStream / AudioContext waveform monitor
    try {
      if (!webMediaStreamRef.current && navigator.mediaDevices?.getUserMedia) {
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
          if (Ctx && !audioCtxRef.current) {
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
        isListeningRef.current = false;
        setIsListening(false);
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
      isListeningRef.current = false;
      setIsListening(false);
      setStatusState('unsupported');
      setErrorDetail('Speech recognition API not available in this browser.');
      return;
    }

    launchWebSpeechInstance((evt) => webOnResultRef.current(evt));
  }, [launchWebSpeechInstance]);

  // Listen to Native Android SpeechRecognizer events
  useEffect(() => {
    const onNativeSpeech = (evt: Event) => {
      if (!isActiveRef.current) return;
      const detail = (evt as CustomEvent<NativeSpeechEventDetail>)?.detail;
      if (!detail) return;

      if (detail.type === 'ready') {
        isListeningRef.current = true;
        setIsListening(true);
        if (!isSendingRef.current) {
          setStatusState('listening');
        }
        setErrorDetail('');
        return;
      }

      if (detail.type === 'speech_start') {
        isListeningRef.current = true;
        setIsListening(true);
        setIsSpeaking(true);
        if (!isSendingRef.current) {
          setStatusState('listening');
        }
        setErrorDetail('');
        return;
      }

      if (detail.type === 'rms' && typeof detail.level === 'number') {
        setMicLevel(Math.max(0.14, Math.min(1, detail.level)));
        return;
      }

      if (detail.type === 'partial') {
        processIncomingSpeech('', String(detail.text || ''));
        return;
      }

      if (detail.type === 'final') {
        processIncomingSpeech(String(detail.text || ''), '');
        return;
      }

      if (detail.type === 'permission_denied') {
        isListeningRef.current = false;
        setIsListening(false);
        setStatusState('permission_denied');
        setErrorDetail(
          detail.error || 'Microphone permission is required for Android Voice Only Mode.'
        );
        return;
      }

      if (detail.type === 'error') {
        isListeningRef.current = false;
        setIsListening(false);
        setStatusState('network_error');
        setErrorDetail(detail.error || 'Speech recognition interrupted. Check internet connection.');
      }
    };

    window.addEventListener('goreflexa_native_speech', onNativeSpeech);
    return () => window.removeEventListener('goreflexa_native_speech', onNativeSpeech);
  }, [processIncomingSpeech]);

  // Mount / conversation switch / unmount cleanup
  useEffect(() => {
    if (!voiceModeEnabled) {
      stopAllCapture();
      return;
    }

    isActiveRef.current = true;
    isSendingRef.current = false;
    setIsSending(false);
    committedRef.current = '';
    interimRef.current = '';
    pauseBaselineInterimRef.current = '';
    setCommittedText('');
    setInterimText('');
    setFailedSendState(null);
    setSessionNotice('');
    setUnsentExitPrompt(false);
    setPendingSend(false);
    pendingSendRef.current = false;
    setUndoAvailable(false);
    setSilenceRemainingSec(3);
    void startRecognitionSession();

    return () => {
      isActiveRef.current = false;
      stopAllCapture();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, voiceModeEnabled]);

  const exitVoiceSessionExplicitly = useCallback(
    (keepText = '') => {
      isActiveRef.current = false;
      stopAllCapture();
      committedRef.current = '';
      interimRef.current = '';
      pauseBaselineInterimRef.current = '';
      setCommittedText('');
      setInterimText('');
      setFailedSendState(null);
      setSessionNotice('');
      onTranscriptChange?.('');
      onExit(keepText);
    },
    [onExit, onTranscriptChange, stopAllCapture]
  );

  const requestExit = () => {
    const unsent = mergeTranscriptChunks(committedRef.current, interimRef.current);
    if (unsent && !isSendingRef.current) {
      clearPendingState();
      setUnsentExitPrompt(true);
      return;
    }
    exitVoiceSessionExplicitly('');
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
      {/* Top Bar: Explicit Exit Controls (Cancel / Type / Swipe Down Handle) */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="voice-cancel-btn"
            onClick={() => exitVoiceSessionExplicitly('')}
            aria-label="Exit Voice Mode"
            title="Exit Voice Mode"
            className="h-7 px-2.5 rounded-full bg-[#FAF7F0] border border-[#E3DDD0] hover:border-[#C25447] text-[#C25447] inline-flex items-center gap-1 text-[11px] font-bold shadow-xs transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>Exit</span>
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
              transform: `scale(${isListening ? 1 + micLevel * 0.14 : 1})`,
            }}
            className="absolute h-28 w-28 sm:h-32 sm:w-32 rounded-full bg-gradient-to-tr from-[#DCE7DF]/75 via-[#174F4B]/18 to-[#FAF7F0]/80 border border-[#174F4B]/20 shadow-[0_0_32px_rgba(23,79,75,0.28)] transition-transform duration-150 pointer-events-none"
          />
          {/* Inner glowing pulse ring */}
          <span
            aria-hidden="true"
            style={{
              transform: `scale(${isListening ? 1 + micLevel * 0.08 : 1})`,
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
                    isListening && !isSending
                      ? Math.round(7 + base * micLevel * 22)
                      : isSending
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
                isListening && !isSending
                  ? 'bg-[#174F4B] animate-pulse'
                  : statusState === 'send_failed' || statusState === 'permission_denied'
                  ? 'bg-[#C25447]'
                  : 'bg-[#1F635D]'
              }`}
            />
            <p className="text-xs font-extrabold text-[#174F4B]" data-testid="voice-status-text">
              {statusState === 'initializing'
                ? 'Preparing microphone...'
                : isSending
                ? 'Sending...'
                : statusState === 'send_failed'
                ? 'Delivery failed — text preserved'
                : statusState === 'permission_denied'
                ? 'Microphone access needed'
                : statusState === 'network_error'
                ? 'Recognition paused'
                : statusState === 'unsupported'
                ? 'Speech recognition unsupported'
                : pendingSend && transcript
                ? isSpeaking
                  ? `Speaking • Auto-send in ${silenceRemainingSec}s`
                  : `Sending in ${silenceRemainingSec}s...`
                : 'Listening...'}
            </p>
          </div>

          {sessionNotice && !transcript && !isSending && (
            <p
              data-testid="voice-session-notice"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#174F4B] bg-[#DCE7DF]/75 border border-[#174F4B]/20 rounded-full px-2.5 py-0.5"
            >
              <Check className="h-3 w-3" />
              <span>{sessionNotice}</span>
            </p>
          )}

          {transcript && statusState !== 'send_failed' && (
            <p
              data-testid="voice-transcript-preview"
              className="text-xs font-semibold text-[#263746] bg-[#FAF7F0] border border-[#E3DDD0] rounded-xl px-3 py-1.5 max-w-sm mx-auto truncate shadow-2xs"
            >
              &ldquo;{transcript}&rdquo;
            </p>
          )}
        </div>

        {/* Pending Pre-Send Countdown + Small Undo Control (visible ONLY while waiting 3s before send) */}
        {pendingSend && undoAvailable && !isSending && statusState !== 'send_failed' && (
          <div
            data-testid="voice-pending-undo-bar"
            className="w-full max-w-sm rounded-2xl bg-[#174F4B] text-[#FAF7F0] px-3 py-1.5 shadow-sm flex items-center justify-between gap-2 animate-in fade-in duration-150"
          >
            <div className="flex items-center gap-1.5 min-w-0 text-left">
              <Clock className="h-3.5 w-3.5 text-[#DCE7DF] shrink-0" />
              <p className="text-[11px] font-bold truncate">
                Sending in {silenceRemainingSec}s • Say &ldquo;Oops&rdquo; to cancel
              </p>
            </div>
            <button
              type="button"
              data-testid="voice-undo-btn"
              onClick={() => cancelPendingByCommand('undo')}
              className="px-2.5 py-0.5 rounded-full bg-[#FAF7F0] hover:bg-[#DCE7DF] text-[#174F4B] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer transition"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Undo</span>
            </button>
          </div>
        )}

        {/* Explicit Error / Retry / Permission Card */}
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
                onClick={() => void flushTranscriptAutoSend(undefined, failedSendState)}
                className="px-3.5 py-1 rounded-full bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Retry Send</span>
              </button>
              <button
                type="button"
                onClick={() => exitVoiceSessionExplicitly(failedSendState.text)}
                className="px-3 py-1 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] text-[#263746] text-xs font-bold cursor-pointer"
              >
                Edit in Chat
              </button>
              <button
                type="button"
                onClick={() => {
                  setFailedSendState(null);
                  cancelPendingByCommand('undo');
                }}
                className="px-2.5 py-1 text-xs font-semibold text-[#48565C] cursor-pointer"
              >
                Discard &amp; Listen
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

        {/* Unsent Transcript Guard when user taps Type while unsent text is pending */}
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
                  exitVoiceSessionExplicitly(keep);
                }}
                className="px-3 py-1 rounded-full bg-[#174F4B] text-[#FAF7F0] text-xs font-bold cursor-pointer"
              >
                Move to Text Box
              </button>
              <button
                type="button"
                onClick={() => exitVoiceSessionExplicitly('')}
                className="px-3 py-1 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] text-[#263746] text-xs font-bold cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnsentExitPrompt(false);
                  scheduleAutoSendSilenceTimer();
                }}
                className="px-2.5 py-1 text-xs font-semibold text-[#48565C] cursor-pointer"
              >
                Stay
              </button>
            </div>
          </div>
        )}

        {!transcript && !pendingSend && isListening && !isSending && (
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#48565C]">
            <Clock className="h-3 w-3 text-[#174F4B] shrink-0" />
            <span>
              Speak naturally • Auto-sends after 3s silence ({engineKind === 'native_android' ? 'Android Speech' : engineKind === 'web_speech' ? 'Web Speech' : 'Voice Mode'})
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
