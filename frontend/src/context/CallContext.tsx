'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { callService } from '../services/callService';
import { useAuth } from './AuthContext';
import { createRealtimeSubscription } from '../utils/realtimeClient';
import { scheduleNativeCallNotification } from '../utils/nativeNotifications';
import { getMediaUrl, getDefaultAvatar } from '../utils/media';
import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Volume2,
  SwitchCamera,
  AlertCircle,
  WifiOff,
  X,
} from 'lucide-react';

export interface CallUser {
  _id: string;
  name: string;
  username?: string;
  avatar?: string;
}

type CallState = 'idle' | 'calling' | 'incoming' | 'connecting' | 'connected';

interface CallContextType {
  startCall: (target: CallUser, callType: 'voice' | 'video') => Promise<void>;
  endActiveCall: () => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  rejectIncomingCall: () => Promise<void>;
  toggleMute: () => void;
  toggleVideo: () => void;
  switchCamera: () => Promise<void>;
  isInCall: boolean;
  callState: CallState;
  callType: 'voice' | 'video';
  callDuration: number;
  isMuted: boolean;
  isVideoDisabled: boolean;
  connectionState: string;
}

const CallContext = createContext<CallContextType>({
  startCall: async () => {},
  endActiveCall: async () => {},
  acceptIncomingCall: async () => {},
  rejectIncomingCall: async () => {},
  toggleMute: () => {},
  toggleVideo: () => {},
  switchCamera: async () => {},
  isInCall: false,
  callState: 'idle',
  callType: 'voice',
  callDuration: 0,
  isMuted: false,
  isVideoDisabled: false,
  connectionState: 'new',
});

export const useCall = () => useContext(CallContext);

const RING_TIMEOUT_MS = 45_000;

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();

  const [callState, setCallState] = useState<CallState>('idle');
  const [callType, setCallType] = useState<'voice' | 'video'>('voice');
  const [callId, setCallId] = useState<string | null>(null);
  const [remoteUser, setRemoteUser] = useState<CallUser | null>(null);

  const [isMuted, setIsMuted] = useState(false);
  const [isVideoDisabled, setIsVideoDisabled] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [connectionState, setConnectionState] = useState<string>('new');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [streamVersion, setStreamVersion] = useState(0);

  // Refs to avoid stale closures in realtime listeners and PeerConnection callbacks
  const callStateRef = useRef<CallState>('idle');
  const callIdRef = useRef<string | null>(null);
  const callTypeRef = useRef<'voice' | 'video'>('voice');
  const remoteUserRef = useRef<CallUser | null>(null);
  const callDurationRef = useRef<number>(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const currentVideoDeviceIdRef = useRef<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const incomingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const pendingOutgoingCandidatesRef = useRef<RTCIceCandidate[]>([]);
  const pendingIncomingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const iceRestartAttemptedRef = useRef<boolean>(false);

  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ringtone Web Audio API refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);
  useEffect(() => {
    callIdRef.current = callId;
  }, [callId]);
  useEffect(() => {
    callTypeRef.current = callType;
  }, [callType]);
  useEffect(() => {
    remoteUserRef.current = remoteUser;
  }, [remoteUser]);
  useEffect(() => {
    callDurationRef.current = callDuration;
  }, [callDuration]);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setStatusNotice(null);
    }, 4500);
  }, []);

  const stopRingtone = useCallback(() => {
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const startRingtone = useCallback(
    (mode: 'incoming' | 'outgoing') => {
      stopRingtone();
      if (typeof window === 'undefined') return;
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      try {
        const ctx: AudioContext = new AudioCtx();
        audioCtxRef.current = ctx;

        const playBurst = () => {
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') return;
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          const now = ctx.currentTime;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();

          if (mode === 'incoming') {
            // Soft melodic double-ringtone
            osc1.type = 'sine';
            osc2.type = 'triangle';
            osc1.frequency.setValueAtTime(523.25, now); // C5
            osc2.frequency.setValueAtTime(659.25, now); // E5
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.exponentialRampToValueAtTime(0.12, now + 0.04);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ctx.destination);
            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + 0.48);
            osc2.stop(now + 0.48);

            // Second chime
            const osc3 = ctx.createOscillator();
            const gain2 = ctx.createGain();
            osc3.type = 'sine';
            osc3.frequency.setValueAtTime(783.99, now + 0.55); // G5
            gain2.gain.setValueAtTime(0.001, now + 0.55);
            gain2.gain.exponentialRampToValueAtTime(0.1, now + 0.59);
            gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
            osc3.connect(gain2);
            gain2.connect(ctx.destination);
            osc3.start(now + 0.55);
            osc3.stop(now + 1.08);
          } else {
            // Outgoing ringback tone
            osc1.type = 'sine';
            osc2.type = 'sine';
            osc1.frequency.setValueAtTime(440, now);
            osc2.frequency.setValueAtTime(480, now);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.exponentialRampToValueAtTime(0.04, now + 0.04);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ctx.destination);
            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + 0.9);
            osc2.stop(now + 0.9);
          }
        };

        playBurst();
        ringIntervalRef.current = setInterval(playBurst, mode === 'incoming' ? 2400 : 3000);
      } catch {
        // Ignore audio context autoplay restrictions
      }
    },
    [stopRingtone]
  );

  const startTimer = useCallback(() => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setCallDuration(0);
    callDurationRef.current = 0;
    timerIntervalRef.current = setInterval(() => {
      callDurationRef.current += 1;
      setCallDuration(callDurationRef.current);
    }, 1000);
  }, []);

  const cleanupCall = useCallback(() => {
    stopRingtone();

    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (disconnectTimerRef.current) {
      clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      localStreamRef.current = null;
    }

    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      remoteStreamRef.current = null;
    }

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }

    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }

    pendingOutgoingCandidatesRef.current = [];
    pendingIncomingCandidatesRef.current = [];
    incomingOfferRef.current = null;
    iceRestartAttemptedRef.current = false;
    currentVideoDeviceIdRef.current = null;

    callStateRef.current = 'idle';
    callIdRef.current = null;
    remoteUserRef.current = null;
    callDurationRef.current = 0;

    setCallState('idle');
    setCallId(null);
    setRemoteUser(null);
    setIsMuted(false);
    setIsVideoDisabled(false);
    setCallDuration(0);
    setConnectionState('new');
    setCanSwitchCamera(false);
    setStreamVersion((v) => v + 1);
  }, [stopRingtone]);

  // Attach MediaStreams to mounted <video> and <audio> elements whenever state or tracks update
  useEffect(() => {
    if (callState === 'idle') return;

    if (localVideoRef.current && localStreamRef.current && callType === 'video') {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play().catch(() => {});
    }

    if (remoteStreamRef.current) {
      if (callType === 'video' && remoteVideoRef.current) {
        if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
          remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
        remoteVideoRef.current.muted = false;
        remoteVideoRef.current.play().catch(() => {});
      }

      if (remoteAudioRef.current) {
        // For voice calls, play through <audio>. For video calls, mute <audio> if <video> is playing to avoid echo.
        if (callType === 'voice') {
          if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
            remoteAudioRef.current.srcObject = remoteStreamRef.current;
          }
          remoteAudioRef.current.muted = false;
          remoteAudioRef.current.play().catch(() => {});
        } else {
          remoteAudioRef.current.srcObject = null;
        }
      }
    }
  }, [callState, callType, streamVersion, isVideoDisabled]);

  const flushIncomingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription || pendingIncomingCandidatesRef.current.length === 0) return;
    const queued = [...pendingIncomingCandidatesRef.current];
    pendingIncomingCandidatesRef.current = [];
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch (err) {
        console.warn('[WebRTC] Failed adding buffered ICE candidate:', err);
      }
    }
  }, []);

  const detectCameras = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setCanSwitchCamera(videoInputs.length > 1);
    } catch {
      setCanSwitchCamera(false);
    }
  }, []);

  const createPeerConnection = useCallback(
    async (targetUserId: string, existingCallId?: string | null): Promise<RTCPeerConnection> => {
      const iceConfig = await callService.getIceConfig();
      const pc = new RTCPeerConnection({
        iceServers: iceConfig.iceServers,
        iceCandidatePoolSize: iceConfig.iceCandidatePoolSize ?? 4,
      });
      pcRef.current = pc;

      const remoteMediaStream = new MediaStream();
      remoteStreamRef.current = remoteMediaStream;

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const activeId = callIdRef.current || existingCallId;
        if (activeId) {
          callService.sendIceCandidate(activeId, targetUserId, event.candidate).catch(() => {});
        } else {
          pendingOutgoingCandidatesRef.current.push(event.candidate);
        }
      };

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          remoteStreamRef.current = event.streams[0];
        } else if (event.track) {
          remoteStreamRef.current?.addTrack(event.track);
        }
        setStreamVersion((v) => v + 1);
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        setConnectionState(state);

        if (state === 'connected' || state === 'completed') {
          if (disconnectTimerRef.current) {
            clearTimeout(disconnectTimerRef.current);
            disconnectTimerRef.current = null;
          }
          iceRestartAttemptedRef.current = false;
          if (callStateRef.current === 'connecting') {
            callStateRef.current = 'connected';
            setCallState('connected');
          }
        } else if (state === 'disconnected') {
          // Give ICE 5s to recover; attempt ICE restart once if still disconnected
          if (disconnectTimerRef.current) clearTimeout(disconnectTimerRef.current);
          disconnectTimerRef.current = setTimeout(async () => {
            if (!pcRef.current || pcRef.current !== pc) return;
            if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') return;

            if (!iceRestartAttemptedRef.current && callIdRef.current) {
              iceRestartAttemptedRef.current = true;
              try {
                const restartOffer = await pc.createOffer({ iceRestart: true });
                await pc.setLocalDescription(restartOffer);
                await callService.renegotiateCall(callIdRef.current, { offer: restartOffer });
                return;
              } catch {
                // fall through to disconnect
              }
            }
            const activeId = callIdRef.current;
            const dur = callDurationRef.current;
            cleanupCall();
            showNotice('Call disconnected due to network issue.');
            if (activeId) {
              callService.endCall(activeId, dur, 'disconnected').catch(() => {});
            }
          }, 5000);
        } else if (state === 'failed') {
          const activeId = callIdRef.current;
          const dur = callDurationRef.current;
          cleanupCall();
          showNotice('Call connection failed. Please try again.');
          if (activeId) {
            callService.endCall(activeId, dur, 'failed').catch(() => {});
          }
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        setConnectionState(state);
        if (state === 'connected' && callStateRef.current !== 'connected') {
          callStateRef.current = 'connected';
          setCallState('connected');
        }
      };

      return pc;
    },
    [cleanupCall, showNotice]
  );

  // Realtime signaling listener
  useEffect(() => {
    const myId = user?.id || (user as any)?._id;
    if (!isAuthenticated || !myId || typeof window === 'undefined') return;

    const token = localStorage.getItem('token');
    if (!token) return;
    const sub = createRealtimeSubscription(myId, token);

    sub.on('call_incoming', (data: any) => {
      try {
        if (!data?.callId || !data?.caller) return;

        // Ignore duplicate incoming event for same call
        if (callIdRef.current === data.callId) return;

        // If already busy in another call, reject as busy without disrupting current call
        if (callStateRef.current !== 'idle') {
          callService.rejectCall(data.callId, 'busy').catch(() => {});
          return;
        }

        callIdRef.current = data.callId;
        callTypeRef.current = data.callType === 'video' ? 'video' : 'voice';
        remoteUserRef.current = data.caller;
        incomingOfferRef.current = data.offer;
        pendingIncomingCandidatesRef.current = [];
        callStateRef.current = 'incoming';

        setCallId(data.callId);
        setCallType(callTypeRef.current);
        setRemoteUser(data.caller);
        setCallState('incoming');
        startRingtone('incoming');

        scheduleNativeCallNotification({
          callId: data.callId,
          callerName: data.caller?.name || 'GoReflexa User',
          callType: callTypeRef.current,
          callerAvatar: data.caller?.avatar,
        });
      } catch (err) {
        console.error('[CallContext] Error handling call_incoming:', err);
      }
    });

    sub.on('call_accepted', async (data: any) => {
      try {
        if (!data?.callId || callIdRef.current !== data.callId) return;
        if (ringTimeoutRef.current) {
          clearTimeout(ringTimeoutRef.current);
          ringTimeoutRef.current = null;
        }
        stopRingtone();

        if (pcRef.current && data.answer) {
          if (pcRef.current.signalingState === 'have-local-offer') {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
            await flushIncomingCandidates(pcRef.current);
          }
          callStateRef.current = 'connected';
          setCallState('connected');
          startTimer();
          setStreamVersion((v) => v + 1);
        }
      } catch (err) {
        console.error('[CallContext] Error handling call_accepted:', err);
      }
    });

    sub.on('call_rejected', (data: any) => {
      if (data?.callId && callIdRef.current && callIdRef.current !== data.callId) return;
      const reason = data?.reason || 'declined';
      cleanupCall();
      if (reason === 'busy') {
        showNotice('User is busy on another call.');
      } else {
        showNotice('Call was declined.');
      }
    });

    sub.on('call_ended', (data: any) => {
      if (data?.callId && callIdRef.current && callIdRef.current !== data.callId) return;
      const wasIncoming = callStateRef.current === 'incoming';
      cleanupCall();
      if (wasIncoming) {
        showNotice('Caller cancelled the call.');
      } else {
        showNotice('Call ended.');
      }
    });

    sub.on('ice_candidate', async (data: any) => {
      try {
        if (!data?.candidate) return;
        if (data.callId && callIdRef.current && data.callId !== callIdRef.current) return;

        if (pcRef.current && pcRef.current.remoteDescription) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate));
        } else {
          pendingIncomingCandidatesRef.current.push(data.candidate);
        }
      } catch (err) {
        console.warn('[CallContext] Error adding ICE candidate:', err);
      }
    });

    sub.on('call_renegotiate', async (data: any) => {
      try {
        if (!pcRef.current || !data?.callId || callIdRef.current !== data.callId) return;
        if (data.offer) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.offer));
          const answer = await pcRef.current.createAnswer();
          await pcRef.current.setLocalDescription(answer);
          await callService.renegotiateCall(data.callId, { answer });
        } else if (data.answer) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
        }
      } catch (err) {
        console.warn('[CallContext] Renegotiation failed:', err);
      }
    });

    return () => {
      sub.disconnect();
    };
  }, [isAuthenticated, user?.id, (user as any)?._id, cleanupCall, flushIncomingCandidates, showNotice, startRingtone, startTimer, stopRingtone]);

  // Cleanly end active call if browser tab closes
  useEffect(() => {
    const handleUnload = () => {
      const activeId = callIdRef.current;
      if (activeId && callStateRef.current !== 'idle') {
        const token = localStorage.getItem('token');
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
        try {
          fetch(`${apiUrl}/calls/end`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ callId: activeId, duration: callDurationRef.current }),
            keepalive: true,
          }).catch(() => {});
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
  }, []);

  // Start outgoing call
  const startCall = useCallback(
    async (target: CallUser, type: 'voice' | 'video') => {
      if (callStateRef.current !== 'idle') {
        showNotice('You are already in a call.');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        showNotice('Microphone/camera access requires HTTPS or localhost in a supported browser.');
        return;
      }

      try {
        remoteUserRef.current = target;
        callTypeRef.current = type;
        callStateRef.current = 'calling';
        pendingOutgoingCandidatesRef.current = [];
        pendingIncomingCandidatesRef.current = [];

        setRemoteUser(target);
        setCallType(type);
        setCallState('calling');
        setIsMuted(false);
        setIsVideoDisabled(false);

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video:
            type === 'video'
              ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
              : false,
        });

        localStreamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          currentVideoDeviceIdRef.current = videoTrack.getSettings().deviceId || null;
          detectCameras();
        }
        setStreamVersion((v) => v + 1);

        // Create PeerConnection and wire handlers BEFORE setLocalDescription so no ICE candidates are lost
        const pc = await createPeerConnection(target._id);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: type === 'video',
        });
        await pc.setLocalDescription(offer);

        const res = await callService.initiateCall(target._id, type, offer);
        if (res?.isBusy) {
          cleanupCall();
          showNotice(`${target.name} is busy on another call.`);
          return;
        }
        callIdRef.current = res.callId;
        setCallId(res.callId);

        // Flush any ICE candidates gathered while initiateCall was in flight
        if (pendingOutgoingCandidatesRef.current.length > 0) {
          const queued = [...pendingOutgoingCandidatesRef.current];
          pendingOutgoingCandidatesRef.current = [];
          for (const cand of queued) {
            callService.sendIceCandidate(res.callId, target._id, cand).catch(() => {});
          }
        }

        startRingtone('outgoing');

        // Auto-cancel unanswered call after 45s (marks missed)
        ringTimeoutRef.current = setTimeout(async () => {
          if (callStateRef.current === 'calling' && callIdRef.current === res.callId) {
            const activeId = callIdRef.current;
            cleanupCall();
            showNotice(`${target.name} did not answer.`);
            if (activeId) {
              await callService.endCall(activeId, 0, 'missed').catch(() => {});
            }
          }
        }, RING_TIMEOUT_MS);
      } catch (err: any) {
        console.error('[CallContext] Error starting call:', err);
        const msg =
          err?.response?.data?.message ||
          (err?.name === 'NotAllowedError'
            ? 'Microphone or camera permission was denied. Please allow access in your browser.'
            : err?.name === 'NotFoundError'
            ? 'No microphone or camera device was found.'
            : 'Could not start the call.');
        cleanupCall();
        showNotice(msg);
      }
    },
    [cleanupCall, createPeerConnection, detectCameras, showNotice, startRingtone]
  );

  // Accept incoming call
  const acceptIncomingCall = useCallback(async () => {
    const activeCallId = callIdRef.current;
    const caller = remoteUserRef.current;
    const type = callTypeRef.current;
    const offer = incomingOfferRef.current;

    if (!activeCallId || !caller || !offer) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      showNotice('Microphone/camera access requires HTTPS or localhost.');
      return;
    }

    stopRingtone();
    callStateRef.current = 'connecting';
    setCallState('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video:
          type === 'video'
            ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
            : false,
      });

      localStreamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        currentVideoDeviceIdRef.current = videoTrack.getSettings().deviceId || null;
        detectCameras();
      }
      setStreamVersion((v) => v + 1);

      const pc = await createPeerConnection(caller._id, activeCallId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      const acceptRes = await callService.acceptCall(activeCallId, answer);

      // Drain any caller ICE candidates buffered on the backend before we accepted
      if (acceptRes?.remoteCandidates && Array.isArray(acceptRes.remoteCandidates)) {
        for (const c of acceptRes.remoteCandidates) {
          pendingIncomingCandidatesRef.current.push(c);
        }
      }
      await flushIncomingCandidates(pc);

      callStateRef.current = 'connected';
      setCallState('connected');
      startTimer();
      setStreamVersion((v) => v + 1);
    } catch (err: any) {
      console.error('[CallContext] Error accepting call:', err);
      const msg =
        err?.response?.data?.message ||
        (err?.name === 'NotAllowedError'
          ? 'Microphone or camera permission denied.'
          : 'Failed to connect call.');
      await callService.rejectCall(activeCallId, 'failed').catch(() => {});
      cleanupCall();
      showNotice(msg);
    }
  }, [cleanupCall, createPeerConnection, detectCameras, flushIncomingCandidates, showNotice, startTimer, stopRingtone]);

  // Auto-answer if opened via notification deep link with action=answer
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const urlParams = new URLSearchParams(window.location.search);
    const action = urlParams.get('action');
    const paramCallId = urlParams.get('callId');

    if (action === 'answer' && callState === 'incoming' && (!paramCallId || paramCallId === callId)) {
      acceptIncomingCall();
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [callState, callId, acceptIncomingCall]);

  // Reject incoming call
  const rejectIncomingCall = useCallback(async () => {
    const activeId = callIdRef.current;
    cleanupCall();
    if (activeId) {
      await callService.rejectCall(activeId, 'declined').catch(() => {});
    }
  }, [cleanupCall]);

  // End active/outgoing call
  const endActiveCall = useCallback(async () => {
    const activeId = callIdRef.current;
    const duration = callDurationRef.current;
    cleanupCall();
    if (activeId) {
      await callService.endCall(activeId, duration).catch(() => {});
    }
  }, [cleanupCall]);

  // Toggle microphone mute/unmute
  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const audioTracks = localStreamRef.current.getAudioTracks();
    if (audioTracks.length === 0) return;
    const nextMuted = !isMuted;
    audioTracks.forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  }, [isMuted]);

  // Toggle camera on/off
  const toggleVideo = useCallback(() => {
    if (!localStreamRef.current) return;
    const videoTracks = localStreamRef.current.getVideoTracks();
    if (videoTracks.length === 0) return;
    const nextDisabled = !isVideoDisabled;
    videoTracks.forEach((t) => {
      t.enabled = !nextDisabled;
    });
    setIsVideoDisabled(nextDisabled);
  }, [isVideoDisabled]);

  // Switch between available cameras (front/back or multiple webcams)
  const switchCamera = useCallback(async () => {
    if (callTypeRef.current !== 'video' || !localStreamRef.current || !pcRef.current) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      let constraints: MediaTrackConstraints;

      if (videoInputs.length > 1) {
        const currentIdx = videoInputs.findIndex((d) => d.deviceId === currentVideoDeviceIdRef.current);
        const nextDevice = videoInputs[(currentIdx + 1) % videoInputs.length];
        constraints = { deviceId: { exact: nextDevice.deviceId } };
        currentVideoDeviceIdRef.current = nextDevice.deviceId;
      } else {
        const nextFacing = facingMode === 'user' ? 'environment' : 'user';
        constraints = { facingMode: nextFacing };
        setFacingMode(nextFacing);
      }

      const newStream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      newVideoTrack.enabled = !isVideoDisabled;

      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(newVideoTrack);
      }

      const oldVideoTracks = localStreamRef.current.getVideoTracks();
      oldVideoTracks.forEach((t) => {
        localStreamRef.current?.removeTrack(t);
        t.stop();
      });
      localStreamRef.current.addTrack(newVideoTrack);
      setStreamVersion((v) => v + 1);
    } catch (err) {
      console.warn('[CallContext] Failed to switch camera:', err);
      showNotice('Could not switch camera on this device.');
    }
  }, [facingMode, isVideoDisabled, showNotice]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const remoteAvatarUrl = remoteUser?.avatar
    ? getMediaUrl(remoteUser.avatar)
    : getDefaultAvatar(remoteUser?.name);

  return (
    <CallContext.Provider
      value={{
        startCall,
        endActiveCall,
        acceptIncomingCall,
        rejectIncomingCall,
        toggleMute,
        toggleVideo,
        switchCamera,
        isInCall: callState !== 'idle',
        callState,
        callType,
        callDuration,
        isMuted,
        isVideoDisabled,
        connectionState,
      }}
    >
      {children}

      {/* Hidden dedicated audio playback element for voice calls */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" data-testid="remote-audio" />

      {/* Non-blocking Call Status Toast */}
      {statusNotice && callState === 'idle' && (
        <div
          data-testid="call-status-toast"
          className="fixed bottom-6 right-6 z-[70] flex items-center gap-3 rounded-xl bg-zinc-900 border border-zinc-700 px-4 py-3 text-sm text-zinc-100 shadow-2xl"
        >
          <AlertCircle className="h-4 w-4 text-[#A63D46] shrink-0" />
          <span>{statusNotice}</span>
          <button
            onClick={() => setStatusNotice(null)}
            className="text-zinc-400 hover:text-white ml-1"
            aria-label="Dismiss notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* CALL MODAL OVERLAY */}
      {callState !== 'idle' && (
        <div
          data-testid="call-overlay"
          data-call-state={callState}
          data-call-type={callType}
          data-connection-state={connectionState}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4"
        >
          <div className="relative w-full max-w-lg max-h-[95dvh] overflow-hidden rounded-2xl sm:rounded-3xl bg-[#16171C] border border-zinc-800 shadow-2xl text-white">
            {/* INCOMING CALL SCREEN */}
            {callState === 'incoming' && (
              <div className="flex flex-col items-center justify-center p-8 text-center space-y-6">
                <div className="relative">
                  <div className="absolute -inset-3 rounded-full bg-emerald-500/15 animate-ping" />
                  <div className="h-28 w-28 rounded-full overflow-hidden border-2 border-emerald-500/70 bg-[#2E3036] flex items-center justify-center shadow-lg relative">
                    <img
                      src={remoteAvatarUrl}
                      alt={remoteUser?.name || 'Caller'}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>

                <div>
                  <h3 className="text-2xl font-bold" data-testid="call-remote-name">
                    {remoteUser?.name}
                  </h3>
                  <p className="text-emerald-400 font-medium text-sm mt-1 animate-pulse">
                    Incoming {callType === 'video' ? 'Video' : 'Audio'} Call...
                  </p>
                </div>

                <div className="flex items-center gap-8 pt-4">
                  <button
                    onClick={rejectIncomingCall}
                    data-testid="call-reject-btn"
                    className="flex flex-col items-center gap-2 group"
                  >
                    <div className="h-16 w-16 rounded-full bg-[#A63D46] hover:bg-[#B64B54] flex items-center justify-center shadow-lg transition-transform active:scale-95">
                      <PhoneOff className="h-7 w-7 text-white" />
                    </div>
                    <span className="text-xs text-zinc-400 group-hover:text-zinc-200">Reject</span>
                  </button>

                  <button
                    onClick={acceptIncomingCall}
                    data-testid="call-accept-btn"
                    className="flex flex-col items-center gap-2 group"
                  >
                    <div className="h-16 w-16 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center shadow-lg transition-transform active:scale-95">
                      {callType === 'video' ? (
                        <Video className="h-7 w-7 text-white" />
                      ) : (
                        <Phone className="h-7 w-7 text-white" />
                      )}
                    </div>
                    <span className="text-xs text-zinc-400 group-hover:text-emerald-400">Accept</span>
                  </button>
                </div>
              </div>
            )}

            {/* OUTGOING / CONNECTING SCREEN */}
            {(callState === 'calling' || callState === 'connecting') && (
              <div className="flex flex-col items-center justify-center p-8 text-center space-y-6">
                <div className="relative">
                  <div className="absolute -inset-3 rounded-full bg-[#A63D46]/20 animate-pulse" />
                  <div className="h-28 w-28 rounded-full overflow-hidden border-2 border-[#A63D46] bg-[#2E3036] flex items-center justify-center shadow-lg relative">
                    <img
                      src={remoteAvatarUrl}
                      alt={remoteUser?.name || 'User'}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>

                <div>
                  <h3 className="text-2xl font-bold" data-testid="call-remote-name">
                    {remoteUser?.name}
                  </h3>
                  <p className="text-[#C77D84] font-medium text-sm mt-1 animate-pulse">
                    {callState === 'connecting'
                      ? 'Connecting...'
                      : `Calling (${callType === 'video' ? 'Video' : 'Audio'})...`}
                  </p>
                </div>

                <div className="pt-4">
                  <button
                    onClick={endActiveCall}
                    data-testid="call-cancel-btn"
                    className="flex flex-col items-center gap-2 group"
                  >
                    <div className="h-16 w-16 rounded-full bg-[#A63D46] hover:bg-[#B64B54] flex items-center justify-center shadow-lg transition-transform active:scale-95">
                      <PhoneOff className="h-7 w-7 text-white" />
                    </div>
                    <span className="text-xs text-zinc-400 group-hover:text-zinc-200">End Call</span>
                  </button>
                </div>
              </div>
            )}

            {/* CONNECTED / ACTIVE CALL SCREEN */}
            {callState === 'connected' && (
              <div className="relative flex flex-col h-[min(82dvh,540px)] sm:h-[500px]">
                <div className="relative flex-1 min-h-0 bg-black flex items-center justify-center overflow-hidden">
                  {callType === 'video' ? (
                    <>
                      {/* Remote Video Stream */}
                      <video
                        ref={remoteVideoRef}
                        data-testid="remote-video"
                        autoPlay
                        playsInline
                        className="w-full h-full object-cover"
                      />

                      {/* Local Video Picture-in-Picture */}
                      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 w-24 h-32 sm:w-32 sm:h-44 rounded-xl sm:rounded-2xl overflow-hidden border border-white/20 bg-zinc-900 shadow-xl">
                        <video
                          ref={localVideoRef}
                          data-testid="local-video"
                          autoPlay
                          playsInline
                          muted
                          className={`w-full h-full object-cover ${isVideoDisabled ? 'hidden' : ''}`}
                        />
                        {isVideoDisabled && (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-800 text-xs text-zinc-400 gap-1">
                            <VideoOff className="h-5 w-5" />
                            <span>Camera Off</span>
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    /* Audio Call Layout */
                    <div className="flex flex-col items-center justify-center space-y-4">
                      <div className="h-28 w-28 rounded-full overflow-hidden border-2 border-[#A63D46]/60 bg-[#2E3036] flex items-center justify-center shadow-2xl">
                        <img
                          src={remoteAvatarUrl}
                          alt={remoteUser?.name || 'User'}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <h4 className="text-xl font-bold" data-testid="call-remote-name">
                        {remoteUser?.name}
                      </h4>
                      <div className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                        {connectionState === 'disconnected' ? (
                          <>
                            <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                            <span className="text-amber-300">Reconnecting...</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5 animate-pulse" />
                            <span>Audio Connected</span>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Top-left duration pill */}
                  <div className="absolute top-4 left-4 bg-black/50 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/10 flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        connectionState === 'disconnected'
                          ? 'bg-amber-400 animate-ping'
                          : 'bg-emerald-500 animate-pulse'
                      }`}
                    />
                    <span className="text-xs font-mono font-medium" data-testid="call-duration">
                      {formatTimer(callDuration)}
                    </span>
                  </div>
                </div>

                {/* BOTTOM CONTROLS BAR */}
                <div className="bg-[#16171C] border-t border-zinc-800 p-3 sm:p-4 flex items-center justify-center gap-3 sm:gap-5 flex-wrap shrink-0">
                  {/* Mic mute/unmute */}
                  <button
                    onClick={toggleMute}
                    data-testid="call-mute-btn"
                    title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                    className={`h-12 w-12 rounded-full flex items-center justify-center border transition active:scale-95 ${
                      isMuted
                        ? 'bg-[#A63D46]/20 border-[#A63D46]/50 text-[#D48A90]'
                        : 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                    }`}
                  >
                    {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </button>

                  {/* Camera toggle (video call) */}
                  {callType === 'video' && (
                    <button
                      onClick={toggleVideo}
                      data-testid="call-video-btn"
                      title={isVideoDisabled ? 'Turn camera on' : 'Turn camera off'}
                      className={`h-12 w-12 rounded-full flex items-center justify-center border transition active:scale-95 ${
                        isVideoDisabled
                          ? 'bg-[#A63D46]/20 border-[#A63D46]/50 text-[#D48A90]'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                      }`}
                    >
                      {isVideoDisabled ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                    </button>
                  )}

                  {/* Switch Camera (video call when multiple cameras or mobile supported) */}
                  {callType === 'video' && canSwitchCamera && (
                    <button
                      onClick={switchCamera}
                      data-testid="call-switch-camera-btn"
                      title="Switch camera"
                      className="h-12 w-12 rounded-full flex items-center justify-center border bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700 transition active:scale-95"
                    >
                      <SwitchCamera className="h-5 w-5" />
                    </button>
                  )}

                  {/* End Call */}
                  <button
                    onClick={endActiveCall}
                    data-testid="call-end-btn"
                    title="End call"
                    className="h-14 w-14 rounded-full bg-[#A63D46] hover:bg-[#B64B54] text-white flex items-center justify-center shadow-lg transition-transform active:scale-95"
                  >
                    <PhoneOff className="h-6 w-6" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </CallContext.Provider>
  );
};
