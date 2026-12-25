'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { callService, GroupCallParticipant, GroupCallRoom } from '../services/callService';
import { friendService } from '../services/friendService';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { createRealtimeSubscription } from '../utils/realtimeClient';
import {
  scheduleNativeCallNotification,
  cancelNativeCallNotification,
} from '../utils/nativeNotifications';
import {
  loadCachedSoundPreferences,
  saveCachedSoundPreferences,
  normalizeSoundToneId,
  playToneSound,
  stopActiveTonePlayback,
  UserSoundPreferences,
} from '../utils/soundLibrary';
import { getMediaUrl, getDefaultAvatar } from '../utils/media';
import { AlertCircle, X } from 'lucide-react';

const CallOverlay = dynamic(
  () => import('../components/calls/CallOverlay').then((mod) => mod.CallOverlay),
  { ssr: false }
);

export interface CallUser {
  _id: string;
  name: string;
  username?: string;
  avatar?: string;
}

type CallState = 'idle' | 'calling' | 'incoming' | 'connecting' | 'connected';
type CallMode = 'none' | 'direct' | 'group';

interface CallContextType {
  startCall: (target: CallUser, callType: 'voice' | 'video') => Promise<void>;
  endActiveCall: () => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  rejectIncomingCall: () => Promise<void>;
  startGroupCall: (params: {
    participantIds?: string[];
    communityId?: string;
    callType: 'voice' | 'video';
    title?: string;
  }) => Promise<void>;
  joinGroupCall: (roomId: string) => Promise<void>;
  declineGroupCall: (roomId?: string) => Promise<void>;
  leaveGroupCall: (endForAll?: boolean) => Promise<void>;
  toggleMute: () => void;
  toggleVideo: () => void;
  toggleSpeaker: () => Promise<void>;
  switchCamera: () => Promise<void>;
  requestVideoUpgrade: () => Promise<void>;
  acceptVideoUpgrade: () => Promise<void>;
  declineVideoUpgrade: () => Promise<void>;
  cancelVideoUpgrade: () => Promise<void>;
  isInCall: boolean;
  callMode: CallMode;
  callState: CallState;
  callType: 'voice' | 'video';
  callDuration: number;
  isMuted: boolean;
  isVideoDisabled: boolean;
  isSpeakerOn: boolean;
  facingMode: 'user' | 'environment';
  videoUpgradeState: 'idle' | 'requesting' | 'incoming';
  connectionState: string;
  groupRoom: GroupCallRoom | null;
}

const CallContext = createContext<CallContextType>({
  startCall: async () => {},
  endActiveCall: async () => {},
  acceptIncomingCall: async () => {},
  rejectIncomingCall: async () => {},
  startGroupCall: async () => {},
  joinGroupCall: async () => {},
  declineGroupCall: async () => {},
  leaveGroupCall: async () => {},
  toggleMute: () => {},
  toggleVideo: () => {},
  toggleSpeaker: async () => {},
  switchCamera: async () => {},
  requestVideoUpgrade: async () => {},
  acceptVideoUpgrade: async () => {},
  declineVideoUpgrade: async () => {},
  cancelVideoUpgrade: async () => {},
  isInCall: false,
  callMode: 'none',
  callState: 'idle',
  callType: 'voice',
  callDuration: 0,
  isMuted: false,
  isVideoDisabled: false,
  isSpeakerOn: false,
  facingMode: 'user',
  videoUpgradeState: 'idle',
  connectionState: 'new',
  groupRoom: null,
});

export const useCall = () => useContext(CallContext);

const RING_TIMEOUT_MS = 45_000;

function resolveProdSafeApiUrl(): string {
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envUrl && !envUrl.includes('localhost')) {
    return envUrl.replace(/\/+$/, '').endsWith('/api')
      ? envUrl.replace(/\/+$/, '')
      : `${envUrl.replace(/\/+$/, '')}/api`;
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'app.goreflexa.com' ||
      window.location.hostname.endsWith('goreflexa.com'))
  ) {
    return 'https://api.goreflexa.com/api';
  }
  return 'http://localhost:5000/api';
}

async function dismissServiceWorkerCallNotification(callOrRoomId?: string | null) {
  if (!callOrRoomId || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    const list = await reg.getNotifications();
    for (const n of list) {
      if (
        n.tag === `call-${callOrRoomId}` ||
        n.tag === `group-call-${callOrRoomId}` ||
        n.data?.callId === callOrRoomId ||
        n.data?.roomId === callOrRoomId
      ) {
        n.close();
      }
    }
  } catch {
    // ignore
  }
}

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const currentUserId = user?.id || (user as any)?._id || '';

  const [callMode, setCallMode] = useState<CallMode>('none');
  const [callState, setCallState] = useState<CallState>('idle');
  const [callType, setCallType] = useState<'voice' | 'video'>('voice');
  const [callId, setCallId] = useState<string | null>(null);
  const [remoteUser, setRemoteUser] = useState<CallUser | null>(null);

  // Group call state
  const [groupRoom, setGroupRoom] = useState<GroupCallRoom | null>(null);
  const [groupParticipants, setGroupParticipants] = useState<GroupCallParticipant[]>([]);
  const [groupStreamTick, setGroupStreamTick] = useState(0);

  const [isMuted, setIsMuted] = useState(false);
  const [isVideoDisabled, setIsVideoDisabled] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [audioSinkId, setAudioSinkId] = useState<string>('');
  const [audioOutputLabel, setAudioOutputLabel] = useState<string>('Earpiece');
  const [callDuration, setCallDuration] = useState(0);
  const [connectionState, setConnectionState] = useState<string>('new');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);
  const [localCameraStatus, setLocalCameraStatus] = useState<'idle' | 'initializing' | 'ready' | 'error'>('idle');
  const [localCameraError, setLocalCameraError] = useState<string | null>(null);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [videoUpgradeState, setVideoUpgradeState] = useState<'idle' | 'requesting' | 'incoming'>('idle');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [streamVersion, setStreamVersion] = useState(0);

  // WhatsApp-style More popover & Add Participant drawer state
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showAddParticipant, setShowAddParticipant] = useState(false);
  const [invitableFriends, setInvitableFriends] = useState<
    Array<{ _id: string; name: string; username: string; displayId?: string; avatar?: string }>
  >([]);
  const [loadingFriendsForCall, setLoadingFriendsForCall] = useState(false);
  const [friendSearchQuery, setFriendSearchQuery] = useState('');
  const [invitingFriendId, setInvitingFriendId] = useState<string | null>(null);

  // Refs to avoid stale closures
  const callModeRef = useRef<CallMode>('none');
  const callStateRef = useRef<CallState>('idle');
  const callIdRef = useRef<string | null>(null);
  const callTypeRef = useRef<'voice' | 'video'>('voice');
  const remoteUserRef = useRef<CallUser | null>(null);
  const callDurationRef = useRef<number>(0);
  const groupRoomRef = useRef<GroupCallRoom | null>(null);
  const facingModeRef = useRef<'user' | 'environment'>('user');
  const isVideoDisabledRef = useRef<boolean>(false);
  const isSpeakerOnRef = useRef<boolean>(false);
  const videoUpgradeStateRef = useRef<'idle' | 'requesting' | 'incoming'>('idle');

  // 1-to-1 PeerConnection & streams
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const currentVideoDeviceIdRef = useRef<string | null>(null);
  const cameraSwitchInFlightRef = useRef<boolean>(false);
  const pendingVideoUpgradeOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const audioUpgradeLocalTrackRef = useRef<MediaStreamTrack | null>(null);

  // Multi-participant WebRTC Mesh maps (peerUserId -> PC / remote stream / queued ICE)
  const groupPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const groupPeerInitPromisesRef = useRef<Map<string, Promise<RTCPeerConnection>>>(new Map());
  const groupRemoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const groupPendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const groupProcessedSignalIdsRef = useRef<Set<string>>(new Set());
  const groupLastSyncIsoRef = useRef<string>('');
  const groupMakingOfferRef = useRef<Set<string>>(new Set());
  const iceConfigCacheRef = useRef<{ iceServers: RTCIceServer[]; iceCandidatePoolSize?: number } | null>(null);

  // 1-to-1 polling dedupe
  const seenDirectIceKeysRef = useRef<Set<string>>(new Set());
  const seenRenegotiateIdsRef = useRef<Set<string>>(new Set());
  const dismissedIncomingIdsRef = useRef<Set<string>>(new Set());
  const pendingAutoAnswerCallIdRef = useRef<string | null>(null);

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

  // Ringtone Web Audio & 10-Sound Library refs (kept strictly separate: incoming vs outgoing ringback)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const incomingRingStopRef = useRef<(() => void) | null>(null);
  const outgoingAudioRef = useRef<HTMLAudioElement | null>(null);
  const soundPrefsRef = useRef<UserSoundPreferences>(loadCachedSoundPreferences());

  const applyNativeAudioRouteState = useCallback((raw: any) => {
    if (!raw) return;
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (typeof parsed?.isSpeakerOn === 'boolean') {
        isSpeakerOnRef.current = parsed.isSpeakerOn;
        setIsSpeakerOn(parsed.isSpeakerOn);
      }
      if (typeof parsed?.label === 'string' && parsed.label.trim()) {
        setAudioOutputLabel(parsed.label.trim());
      }
    } catch {
      // ignore malformed native audio route state
    }
  }, []);

  const syncNativeCallAudioStart = useCallback(
    (preferSpeaker: boolean) => {
      if (typeof window === 'undefined') return;
      const nativeBridge = (window as any).GoReflexaNative;
      if (nativeBridge && typeof nativeBridge.startCallAudio === 'function') {
        try {
          const stateJson = nativeBridge.startCallAudio(preferSpeaker);
          applyNativeAudioRouteState(stateJson);
          return;
        } catch {}
      }
      isSpeakerOnRef.current = preferSpeaker;
      setIsSpeakerOn(preferSpeaker);
      setAudioOutputLabel(preferSpeaker ? 'Speaker' : 'Earpiece');
    },
    [applyNativeAudioRouteState]
  );

  const stopNativeCallAudio = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      (window as any).GoReflexaNative?.stopCallAudio?.();
    } catch {}
  }, []);

  // Keep UI audio route badge/icon synced with real Android OS audio route changes (Bluetooth/wired headset plug/unplug)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onNativeAudioRouteChanged = (evt: any) => {
      if (evt?.detail) {
        applyNativeAudioRouteState(evt.detail);
      }
    };
    window.addEventListener('goreflexa_audio_route_changed', onNativeAudioRouteChanged);
    return () => {
      window.removeEventListener('goreflexa_audio_route_changed', onNativeAudioRouteChanged);
    };
  }, [applyNativeAudioRouteState]);

  const evaluateRemoteVideoAvailability = useCallback(() => {
    const stream = remoteStreamRef.current;
    if (!stream) {
      setHasRemoteVideo(false);
      return false;
    }
    const videoTracks = stream.getVideoTracks();
    const hasLiveTrack = videoTracks.some((t) => t.readyState === 'live' && t.enabled && !t.muted);
    const videoElReady = Boolean(
      remoteVideoRef.current &&
        remoteVideoRef.current.readyState >= 2 &&
        remoteVideoRef.current.videoWidth > 0 &&
        videoTracks.some((t) => t.readyState === 'live' && t.enabled)
    );
    const available = hasLiveTrack || videoElReady;
    setHasRemoteVideo(available);
    return available;
  }, []);

  const resolveTrackFacingMode = useCallback(
    (track: MediaStreamTrack, fallback: 'user' | 'environment'): 'user' | 'environment' => {
      try {
        const settings = track.getSettings?.();
        if (settings?.facingMode === 'user' || settings?.facingMode === 'environment') {
          return settings.facingMode;
        }
      } catch {}
      const label = (track.label || '').toLowerCase();
      if (/(back|rear|environment|world)/i.test(label)) return 'environment';
      if (/(front|user|selfie|facetime)/i.test(label)) return 'user';
      return fallback;
    },
    []
  );

  const findVideoSender = useCallback((pc: RTCPeerConnection): RTCRtpSender | null => {
    const byTrack = pc.getSenders().find((s) => s.track?.kind === 'video');
    if (byTrack) return byTrack;
    if (typeof pc.getTransceivers === 'function') {
      const tx = pc
        .getTransceivers()
        .find((t) => t.sender && (t.sender.track?.kind === 'video' || t.receiver?.track?.kind === 'video'));
      if (tx?.sender) return tx.sender;
    }
    return null;
  }, []);

  const acquireCameraVideoTrack = useCallback(
    async (
      targetFacing: 'user' | 'environment',
      excludeDeviceId?: string | null
    ): Promise<{ track: MediaStreamTrack; resolvedFacing: 'user' | 'environment' }> => {
      const tryGet = async (videoConstraint: MediaTrackConstraints | boolean) => {
        const s = await navigator.mediaDevices.getUserMedia({ video: videoConstraint, audio: false });
        const track = s.getVideoTracks()[0];
        if (!track) {
          s.getTracks().forEach((t) => t.stop());
          throw new Error('No video track returned');
        }
        try {
          const caps = track.getCapabilities?.() as any;
          if (caps && typeof caps.zoom === 'object' && caps.zoom !== null && track.applyConstraints) {
            const minZoom = typeof caps.zoom.min === 'number' ? caps.zoom.min : 1;
            const maxZoom = typeof caps.zoom.max === 'number' ? caps.zoom.max : minZoom;
            await track.applyConstraints({ advanced: [{ zoom: Math.max(minZoom, Math.min(1, maxZoom)) } as any] });
          }
        } catch {}
        return track;
      };

      const errors: any[] = [];

      // Tier 1: Exact facingMode (most reliable on Android Camera2 WebView for front <-> rear switching)
      try {
        const track = await tryGet({
          facingMode: { exact: targetFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        });
        return { track, resolvedFacing: resolveTrackFacingMode(track, targetFacing) };
      } catch (e: any) {
        errors.push(e);
        if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') throw e;
      }

      // Tier 2: Enumerate videoinput devices and pick matching rear/front lens (or alternate webcam on desktop)
      try {
        if (navigator.mediaDevices?.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
          const pattern =
            targetFacing === 'environment'
              ? /(back|rear|environment|world)/i
              : /(front|user|selfie|facetime)/i;

          const matched =
            videoInputs.find((d) => pattern.test(d.label || '') && d.deviceId !== excludeDeviceId) ||
            videoInputs.find((d) => pattern.test(d.label || '')) ||
            videoInputs.find((d) => d.deviceId !== excludeDeviceId);

          if (matched?.deviceId) {
            const track = await tryGet({
              deviceId: { exact: matched.deviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            });
            return { track, resolvedFacing: resolveTrackFacingMode(track, targetFacing) };
          }
        }
      } catch (e: any) {
        errors.push(e);
        if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') throw e;
      }

      // Tier 3: Ideal facingMode without strict resolution constraints
      try {
        const track = await tryGet({ facingMode: { ideal: targetFacing } });
        return { track, resolvedFacing: resolveTrackFacingMode(track, targetFacing) };
      } catch (e: any) {
        errors.push(e);
        if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') throw e;
      }

      // Tier 4: Bare video: true fallback
      try {
        const track = await tryGet(true);
        return { track, resolvedFacing: resolveTrackFacingMode(track, targetFacing) };
      } catch (e: any) {
        errors.push(e);
      }

      throw errors[0] || new Error('Unable to access camera');
    },
    [resolveTrackFacingMode]
  );

  // Sync user's saved ringtone & vibration preferences from backend
  useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined') return;
    api
      .get('/notifications/settings')
      .then((res) => {
        const s = res.data?.data?.settings;
        if (s) {
          const synced = saveCachedSoundPreferences({
            audioCallRingtone: normalizeSoundToneId(s.audioCallRingtone, 'reflexa_pulse'),
            videoCallRingtone: normalizeSoundToneId(s.videoCallRingtone, 'cherry_bloom'),
            ringtoneVolume: typeof s.ringtoneVolume === 'number' ? s.ringtoneVolume : 0.85,
            ringtoneVibrate: s.ringtoneVibrate !== false,
            alarmSound: normalizeSoundToneId(s.alarmSound, 'morning_horizon'),
            alarmVolume: typeof s.alarmVolume === 'number' ? s.alarmVolume : 1.0,
            alarmVibrate: s.alarmVibrate !== false,
          });
          soundPrefsRef.current = synced;
        }
      })
      .catch(() => {});

    const onPrefsUpdated = (evt: any) => {
      if (evt?.detail) {
        soundPrefsRef.current = saveCachedSoundPreferences(evt.detail);
      } else {
        soundPrefsRef.current = loadCachedSoundPreferences();
      }
    };
    window.addEventListener('goreflexa_sound_prefs_updated', onPrefsUpdated);
    return () => window.removeEventListener('goreflexa_sound_prefs_updated', onPrefsUpdated);
  }, [isAuthenticated]);

  useEffect(() => { callModeRef.current = callMode; }, [callMode]);
  useEffect(() => { callStateRef.current = callState; }, [callState]);
  useEffect(() => { callIdRef.current = callId; }, [callId]);
  useEffect(() => { callTypeRef.current = callType; }, [callType]);
  useEffect(() => { remoteUserRef.current = remoteUser; }, [remoteUser]);
  useEffect(() => { callDurationRef.current = callDuration; }, [callDuration]);
  useEffect(() => { groupRoomRef.current = groupRoom; }, [groupRoom]);
  useEffect(() => { facingModeRef.current = facingMode; }, [facingMode]);
  useEffect(() => { isVideoDisabledRef.current = isVideoDisabled; }, [isVideoDisabled]);
  useEffect(() => { isSpeakerOnRef.current = isSpeakerOn; }, [isSpeakerOn]);
  useEffect(() => { videoUpgradeStateRef.current = videoUpgradeState; }, [videoUpgradeState]);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setStatusNotice(null);
    }, 4500);
  }, []);

  const stopRingtone = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        (window as any).GoReflexaNative?.stopOutgoingRingback?.();
      } catch {}
      try {
        (window as any).GoReflexaNative?.stopCallRingtone?.(
          callIdRef.current || groupRoomRef.current?.roomId || ''
        );
      } catch {}
    }
    if (outgoingAudioRef.current) {
      try {
        outgoingAudioRef.current.pause();
        outgoingAudioRef.current.currentTime = 0;
        outgoingAudioRef.current.src = '';
      } catch {}
      outgoingAudioRef.current = null;
    }
    if (incomingRingStopRef.current) {
      try {
        incomingRingStopRef.current();
      } catch {}
      incomingRingStopRef.current = null;
    }
    stopActiveTonePlayback();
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
      if (typeof window === 'undefined') return;

      // Avoid double-ringing when Android native RingtonePlayerManager is already ringing
      if (mode === 'incoming') {
        try {
          if ((window as any).GoReflexaNative?.isNativeRingtonePlaying?.()) {
            return;
          }
        } catch {}
      }

      stopRingtone();

      // Incoming call: play user's saved ringtone via native Android RingtonePlayerManager first
      // so audio plays reliably on USAGE_NOTIFICATION_RINGTONE without WebView autoplay restrictions
      if (mode === 'incoming') {
        const prefs = loadCachedSoundPreferences();
        soundPrefsRef.current = prefs;
        const selectedTone =
          callTypeRef.current === 'video' ? prefs.videoCallRingtone : prefs.audioCallRingtone;
        const nativeBridge = (window as any).GoReflexaNative;
        const activeKey = callIdRef.current || groupRoomRef.current?.roomId || 'incoming-call';
        if (nativeBridge && typeof nativeBridge.startCallRingtone === 'function') {
          try {
            nativeBridge.startCallRingtone(
              activeKey,
              selectedTone,
              prefs.ringtoneVolume,
              prefs.ringtoneVibrate
            );
            return;
          } catch {}
        }
        incomingRingStopRef.current = playToneSound({
          toneId: selectedTone,
          volume: prefs.ringtoneVolume,
          loop: true,
          vibrate: prefs.ringtoneVibrate,
          isAlarm: false,
          exclusive: true,
        });
        return;
      }

      // Outgoing call ringback ("Ring... Ring... pause... Ring... Ring...")
      // Strictly separate from incoming-call ringtone: uses USAGE_VOICE_COMMUNICATION on Android
      // or /sounds/outgoing_ringback.wav in browser/WebView. Never start unless still dialing.
      if (callStateRef.current !== 'calling') return;

      const nativeBridge = (window as any).GoReflexaNative;
      const activeOutgoingId = callIdRef.current || 'outgoing-call';
      if (nativeBridge && typeof nativeBridge.startOutgoingRingback === 'function') {
        try {
          nativeBridge.startOutgoingRingback(activeOutgoingId, Boolean(isSpeakerOnRef.current));
          return;
        } catch {}
      }

      let fallbackStarted = false;
      const startWebAudioRingbackCadence = () => {
        if (fallbackStarted || callStateRef.current !== 'calling') return;
        fallbackStarted = true;
        const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        try {
          const ctx: AudioContext = new AudioCtx();
          audioCtxRef.current = ctx;

          const playDoubleRingCycle = () => {
            if (
              callStateRef.current !== 'calling' ||
              !audioCtxRef.current ||
              audioCtxRef.current.state === 'closed'
            ) {
              return;
            }
            if (ctx.state === 'suspended') {
              ctx.resume().catch(() => {});
            }
            const now = ctx.currentTime;
            // Realistic dual-burst telephone ringback: "Ring... (0.45s) gap (0.22s) Ring... (0.45s) + 2.88s pause"
            for (const offset of [0.02, 0.69]) {
              const osc1 = ctx.createOscillator();
              const osc2 = ctx.createOscillator();
              const gain = ctx.createGain();
              osc1.type = 'sine';
              osc2.type = 'sine';
              osc1.frequency.setValueAtTime(440, now + offset);
              osc2.frequency.setValueAtTime(480, now + offset);
              gain.gain.setValueAtTime(0.0001, now + offset);
              gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.025);
              gain.gain.setValueAtTime(0.18, now + offset + 0.42);
              gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.45);
              osc1.connect(gain);
              osc2.connect(gain);
              gain.connect(ctx.destination);
              osc1.start(now + offset);
              osc2.start(now + offset);
              osc1.stop(now + offset + 0.47);
              osc2.stop(now + offset + 0.47);
            }
          };

          playDoubleRingCycle();
          ringIntervalRef.current = setInterval(playDoubleRingCycle, 4000);
        } catch {
          // Ignore audio context autoplay restrictions
        }
      };

      try {
        const ringbackEl = new Audio('/sounds/outgoing_ringback.wav');
        ringbackEl.loop = true;
        ringbackEl.preload = 'auto';
        ringbackEl.volume = 0.72;
        outgoingAudioRef.current = ringbackEl;
        const p = ringbackEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (outgoingAudioRef.current === ringbackEl) {
              try {
                ringbackEl.pause();
                ringbackEl.src = '';
              } catch {}
              outgoingAudioRef.current = null;
            }
            if (callStateRef.current === 'calling') {
              startWebAudioRingbackCadence();
            }
          });
        }
      } catch {
        startWebAudioRingbackCadence();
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

  const closeGroupPeer = useCallback((peerId: string) => {
    const pc = groupPeersRef.current.get(peerId);
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        pc.close();
      } catch {}
      groupPeersRef.current.delete(peerId);
    }
    const stream = groupRemoteStreamsRef.current.get(peerId);
    if (stream) {
      stream.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      groupRemoteStreamsRef.current.delete(peerId);
    }
    groupPendingIceRef.current.delete(peerId);
    groupPeerInitPromisesRef.current.delete(peerId);
    groupMakingOfferRef.current.delete(peerId);
    setGroupStreamTick((t) => t + 1);
  }, []);

  const cleanupCall = useCallback(() => {
    stopRingtone();
    stopNativeCallAudio();
    const activeCallOrRoom = callIdRef.current || groupRoomRef.current?.roomId;
    const endedPeerId = remoteUserRef.current?._id || null;
    if (activeCallOrRoom) {
      cancelNativeCallNotification(activeCallOrRoom).catch(() => {});
      dismissServiceWorkerCallNotification(activeCallOrRoom).catch(() => {});
      if (typeof window !== 'undefined') {
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('goreflexa_call_ended', {
              detail: { callId: activeCallOrRoom, peerId: endedPeerId },
            })
          );
        }, 450);
      }
    }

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

    if (audioUpgradeLocalTrackRef.current) {
      try { audioUpgradeLocalTrackRef.current.stop(); } catch {}
      audioUpgradeLocalTrackRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try { track.stop(); } catch {}
      });
      localStreamRef.current = null;
    }

    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => {
        try { track.stop(); } catch {}
      });
      remoteStreamRef.current = null;
    }

    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;

    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }

    // Close all group mesh peer connections & streams
    Array.from(groupPeersRef.current.keys()).forEach((peerId) => {
      closeGroupPeer(peerId);
    });
    groupPeersRef.current.clear();
    groupPeerInitPromisesRef.current.clear();
    groupRemoteStreamsRef.current.clear();
    groupPendingIceRef.current.clear();
    groupProcessedSignalIdsRef.current.clear();
    groupMakingOfferRef.current.clear();
    groupLastSyncIsoRef.current = '';

    pendingOutgoingCandidatesRef.current = [];
    pendingIncomingCandidatesRef.current = [];
    seenDirectIceKeysRef.current.clear();
    seenRenegotiateIdsRef.current.clear();
    pendingAutoAnswerCallIdRef.current = null;
    incomingOfferRef.current = null;
    pendingVideoUpgradeOfferRef.current = null;
    iceRestartAttemptedRef.current = false;
    currentVideoDeviceIdRef.current = null;
    cameraSwitchInFlightRef.current = false;

    callModeRef.current = 'none';
    callStateRef.current = 'idle';
    callIdRef.current = null;
    remoteUserRef.current = null;
    groupRoomRef.current = null;
    callDurationRef.current = 0;
    facingModeRef.current = 'user';
    isVideoDisabledRef.current = false;
    isSpeakerOnRef.current = false;
    videoUpgradeStateRef.current = 'idle';

    setCallMode('none');
    setCallState('idle');
    setCallId(null);
    setRemoteUser(null);
    setGroupRoom(null);
    setGroupParticipants([]);
    setIsMuted(false);
    setIsVideoDisabled(false);
    setIsSpeakerOn(false);
    setAudioOutputLabel('Earpiece');
    setCallDuration(0);
    setConnectionState('new');
    setCanSwitchCamera(false);
    setFacingMode('user');
    setIsSwitchingCamera(false);
    setLocalCameraStatus('idle');
    setLocalCameraError(null);
    setHasRemoteVideo(false);
    setVideoUpgradeState('idle');
    setShowMoreMenu(false);
    setShowAddParticipant(false);
    setFriendSearchQuery('');
    setInvitingFriendId(null);
    setStreamVersion((v) => v + 1);
    setGroupStreamTick((t) => t + 1);
  }, [stopRingtone, stopNativeCallAudio, closeGroupPeer]);

  // Attach MediaStreams to mounted <video> and <audio> elements
  useEffect(() => {
    if (callState === 'idle') return;

    const hasNativeAudioRouter =
      typeof window !== 'undefined' &&
      typeof (window as any).GoReflexaNative?.setSpeakerphone === 'function';
    const targetVolume = hasNativeAudioRouter ? 1 : isSpeakerOn ? 1 : 0.35;

    const shouldBindLocalVideo =
      (callType === 'video' || videoUpgradeState === 'requesting') &&
      Boolean(localStreamRef.current && localStreamRef.current.getVideoTracks().length > 0);

    if (localVideoRef.current && localStreamRef.current && shouldBindLocalVideo) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play().catch(() => {});
    }

    if (callMode === 'direct' && remoteStreamRef.current) {
      if (callType === 'video' && remoteVideoRef.current) {
        if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
          remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
        remoteVideoRef.current.muted = false;
        remoteVideoRef.current.volume = targetVolume;
        if (!hasNativeAudioRouter && audioSinkId && typeof (remoteVideoRef.current as any).setSinkId === 'function') {
          (remoteVideoRef.current as any).setSinkId(audioSinkId).catch(() => {});
        }
        remoteVideoRef.current.play().catch(() => {});
        evaluateRemoteVideoAvailability();
      }

      if (remoteAudioRef.current) {
        if (callType === 'voice') {
          if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
            remoteAudioRef.current.srcObject = remoteStreamRef.current;
          }
          remoteAudioRef.current.muted = false;
          remoteAudioRef.current.volume = targetVolume;
          if (!hasNativeAudioRouter && audioSinkId && typeof (remoteAudioRef.current as any).setSinkId === 'function') {
            (remoteAudioRef.current as any).setSinkId(audioSinkId).catch(() => {});
          }
          remoteAudioRef.current.play().catch(() => {});
        } else {
          remoteAudioRef.current.srcObject = null;
        }
      }
    }
  }, [
    callMode,
    callState,
    callType,
    streamVersion,
    isVideoDisabled,
    isSpeakerOn,
    audioSinkId,
    videoUpgradeState,
    localCameraStatus,
    evaluateRemoteVideoAvailability,
  ]);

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
      const isTouchMobile =
        typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
      if (!navigator.mediaDevices?.enumerateDevices) {
        setCanSwitchCamera(isTouchMobile);
        return;
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setCanSwitchCamera(videoInputs.length > 1 || isTouchMobile);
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
        if (!remoteStreamRef.current) {
          remoteStreamRef.current = new MediaStream();
        }
        const incomingTrack = event.track;
        if (incomingTrack) {
          const alreadyPresent = remoteStreamRef.current
            .getTracks()
            .some((t) => t.id === incomingTrack.id);
          if (!alreadyPresent) {
            remoteStreamRef.current.addTrack(incomingTrack);
          }
          if (incomingTrack.kind === 'video') {
            const onTrackStateChange = () => {
              evaluateRemoteVideoAvailability();
              setStreamVersion((v) => v + 1);
            };
            incomingTrack.onunmute = onTrackStateChange;
            incomingTrack.onmute = onTrackStateChange;
            incomingTrack.onended = onTrackStateChange;
          }
        }
        if (event.streams && event.streams[0]) {
          event.streams[0].getTracks().forEach((t) => {
            if (!remoteStreamRef.current?.getTracks().some((et) => et.id === t.id)) {
              remoteStreamRef.current?.addTrack(t);
            }
          });
        }
        evaluateRemoteVideoAvailability();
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
                // fall through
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
          if (!iceRestartAttemptedRef.current && callIdRef.current) {
            iceRestartAttemptedRef.current = true;
            pc.createOffer({ iceRestart: true })
              .then(async (restartOffer) => {
                await pc.setLocalDescription(restartOffer);
                if (callIdRef.current) {
                  await callService.renegotiateCall(callIdRef.current, { offer: restartOffer });
                }
              })
              .catch(() => {
                const activeId = callIdRef.current;
                const dur = callDurationRef.current;
                cleanupCall();
                showNotice('Call connection failed. Please try again.');
                if (activeId) {
                  callService.endCall(activeId, dur, 'failed').catch(() => {});
                }
              });
            return;
          }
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
        if (state === 'connected') {
          stopRingtone();
          if (callStateRef.current !== 'connected') {
            callStateRef.current = 'connected';
            setCallState('connected');
          }
        }
      };

      return pc;
    },
    [cleanupCall, showNotice, stopRingtone]
  );

  // --- MULTI-PARTICIPANT GROUP CALL MESH HELPERS ---

  const getOrCreateGroupPeerConnection = useCallback(
    async (roomId: string, peerUserId: string): Promise<RTCPeerConnection> => {
      const existing = groupPeersRef.current.get(peerUserId);
      if (existing && existing.signalingState !== 'closed') {
        return existing;
      }

      const inFlightPromise = groupPeerInitPromisesRef.current.get(peerUserId);
      if (inFlightPromise) {
        return inFlightPromise;
      }

      const initPromise = (async () => {
        let iceConfig = iceConfigCacheRef.current;
        if (!iceConfig) {
          iceConfig = await callService.getIceConfig();
          iceConfigCacheRef.current = iceConfig;
        }

        const rechecked = groupPeersRef.current.get(peerUserId);
        if (rechecked && rechecked.signalingState !== 'closed') {
          return rechecked;
        }

        const pc = new RTCPeerConnection({
          iceServers: iceConfig.iceServers,
          iceCandidatePoolSize: iceConfig.iceCandidatePoolSize ?? 4,
        });
        groupPeersRef.current.set(peerUserId, pc);

        if (!groupRemoteStreamsRef.current.has(peerUserId)) {
          groupRemoteStreamsRef.current.set(peerUserId, new MediaStream());
        }

        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((track) => {
            pc.addTrack(track, localStreamRef.current!);
          });
        }

        pc.onicecandidate = (event) => {
          if (!event.candidate) return;
          callService.sendGroupCallSignal(roomId, peerUserId, 'ice', event.candidate).catch(() => {});
        };

        pc.ontrack = (event) => {
          if (event.streams && event.streams[0]) {
            groupRemoteStreamsRef.current.set(peerUserId, event.streams[0]);
          } else if (event.track) {
            const s = groupRemoteStreamsRef.current.get(peerUserId) || new MediaStream();
            s.addTrack(event.track);
            groupRemoteStreamsRef.current.set(peerUserId, s);
          }
          setGroupStreamTick((t) => t + 1);
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setConnectionState('connected');
          } else if (pc.connectionState === 'failed') {
            closeGroupPeer(peerUserId);
          }
        };

        return pc;
      })().finally(() => {
        groupPeerInitPromisesRef.current.delete(peerUserId);
      });

      groupPeerInitPromisesRef.current.set(peerUserId, initPromise);
      return initPromise;
    },
    [closeGroupPeer]
  );

  const flushGroupPeerIce = useCallback(async (peerUserId: string, pc: RTCPeerConnection) => {
    if (!pc.remoteDescription) return;
    const queued = groupPendingIceRef.current.get(peerUserId);
    if (!queued || queued.length === 0) return;
    groupPendingIceRef.current.delete(peerUserId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {}
    }
  }, []);

  const handleGroupSignal = useCallback(
    async (signal: { signalId?: string; from: string; type: 'offer' | 'answer' | 'ice'; payload: any }) => {
      const activeRoom = groupRoomRef.current;
      if (!activeRoom || callModeRef.current !== 'group' || callStateRef.current !== 'connected') return;
      if (!signal.from || signal.from === currentUserId) return;
      if (signal.signalId && groupProcessedSignalIdsRef.current.has(signal.signalId)) return;
      if (signal.signalId) groupProcessedSignalIdsRef.current.add(signal.signalId);

      try {
        const pc = await getOrCreateGroupPeerConnection(activeRoom.roomId, signal.from);
        if (signal.type === 'offer') {
          if (pc.signalingState !== 'stable') {
            await Promise.all([
              pc.setLocalDescription({ type: 'rollback' } as any).catch(() => {}),
              pc.setRemoteDescription(new RTCSessionDescription(signal.payload)),
            ]);
          } else {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.payload));
          }
          await flushGroupPeerIce(signal.from, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await callService.sendGroupCallSignal(activeRoom.roomId, signal.from, 'answer', answer);
        } else if (signal.type === 'answer') {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.payload));
            await flushGroupPeerIce(signal.from, pc);
          }
        } else if (signal.type === 'ice') {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.payload)).catch(() => {});
          } else {
            const list = groupPendingIceRef.current.get(signal.from) || [];
            list.push(signal.payload);
            groupPendingIceRef.current.set(signal.from, list);
          }
        }
      } catch (err) {
        console.warn('[GroupCall] Signal processing warning:', err);
      }
    },
    [currentUserId, getOrCreateGroupPeerConnection, flushGroupPeerIce]
  );

  const reconcileGroupPeers = useCallback(
    async (roomId: string, participants: GroupCallParticipant[]) => {
      if (!currentUserId || callModeRef.current !== 'group' || callStateRef.current !== 'connected') return;

      const joinedPeers = participants.filter(
        (p) => p.status === 'joined' && p.userId !== currentUserId
      );
      const joinedPeerIds = new Set(joinedPeers.map((p) => p.userId));

      // Remove peers that left
      Array.from(groupPeersRef.current.keys()).forEach((peerId) => {
        if (!joinedPeerIds.has(peerId)) {
          closeGroupPeer(peerId);
        }
      });

      // Deterministic initiator rule: lexicographically larger userId creates the offer (prevents glare)
      for (const peer of joinedPeers) {
        const shouldInitiate = currentUserId > peer.userId;
        const existingPc = groupPeersRef.current.get(peer.userId);
        if (shouldInitiate && !existingPc && !groupMakingOfferRef.current.has(peer.userId)) {
          groupMakingOfferRef.current.add(peer.userId);
          try {
            const pc = await getOrCreateGroupPeerConnection(roomId, peer.userId);
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: callTypeRef.current === 'video',
            });
            await pc.setLocalDescription(offer);
            await callService.sendGroupCallSignal(roomId, peer.userId, 'offer', offer);
          } catch (err) {
            console.warn('[GroupCall] Offer creation failed for peer:', peer.userId, err);
          } finally {
            groupMakingOfferRef.current.delete(peer.userId);
          }
        }
      }
    },
    [currentUserId, closeGroupPeer, getOrCreateGroupPeerConnection]
  );

  const handleIncomingDirectCallPayload = useCallback(
    (data: any, options?: { suppressAlert?: boolean }) => {
      if (!data?.callId || !data?.caller) return;
      if (dismissedIncomingIdsRef.current.has(data.callId)) return;
      if (callIdRef.current === data.callId) return;

      if (callStateRef.current !== 'idle') {
        callService.rejectCall(data.callId, 'busy').catch(() => {});
        return;
      }

      callModeRef.current = 'direct';
      callIdRef.current = data.callId;
      callTypeRef.current = data.callType === 'video' ? 'video' : 'voice';
      remoteUserRef.current = data.caller;
      incomingOfferRef.current = data.offer;
      pendingIncomingCandidatesRef.current = Array.isArray(data.remoteCandidates)
        ? [...data.remoteCandidates]
        : [];
      seenDirectIceKeysRef.current.clear();
      for (const c of pendingIncomingCandidatesRef.current) {
        seenDirectIceKeysRef.current.add(JSON.stringify(c));
      }
      callStateRef.current = 'incoming';

      setCallMode('direct');
      setCallId(data.callId);
      setCallType(callTypeRef.current);
      setRemoteUser(data.caller);
      setCallState('incoming');

      if (ringTimeoutRef.current) {
        clearTimeout(ringTimeoutRef.current);
      }
      ringTimeoutRef.current = setTimeout(() => {
        if (callStateRef.current === 'incoming' && callIdRef.current === data.callId) {
          dismissedIncomingIdsRef.current.add(data.callId);
          cleanupCall();
          showNotice('Missed call.');
        }
      }, RING_TIMEOUT_MS);

      if (!options?.suppressAlert) {
        startRingtone('incoming');
        const hasAndroidNativeCallBridge =
          typeof window !== 'undefined' && Boolean((window as any).GoReflexaNative);
        if (!hasAndroidNativeCallBridge) {
          scheduleNativeCallNotification({
            callId: data.callId,
            callerName: data.caller?.name || 'GoReflexa User',
            callType: callTypeRef.current,
            callerAvatar: data.caller?.avatar,
          });
        }
      }
    },
    [cleanupCall, showNotice, startRingtone]
  );

  const handleIncomingGroupCallPayload = useCallback(
    (room: GroupCallRoom) => {
      if (!room?.roomId) return;
      if (dismissedIncomingIdsRef.current.has(room.roomId)) return;
      if (groupRoomRef.current?.roomId === room.roomId) return;
      if (callStateRef.current !== 'idle') return;

      callModeRef.current = 'group';
      callTypeRef.current = room.callType === 'video' ? 'video' : 'voice';
      groupRoomRef.current = room;
      callStateRef.current = 'incoming';

      setCallMode('group');
      setCallType(callTypeRef.current);
      setGroupRoom(room);
      setGroupParticipants(room.participants || []);
      setRemoteUser(room.host || { _id: '', name: room.title });
      setCallState('incoming');

      if (ringTimeoutRef.current) {
        clearTimeout(ringTimeoutRef.current);
      }
      ringTimeoutRef.current = setTimeout(() => {
        if (callStateRef.current === 'incoming' && groupRoomRef.current?.roomId === room.roomId) {
          dismissedIncomingIdsRef.current.add(room.roomId);
          cleanupCall();
          showNotice('Missed group call.');
        }
      }, RING_TIMEOUT_MS);

      startRingtone('incoming');

      const hasAndroidNativeCallBridge =
        typeof window !== 'undefined' && Boolean((window as any).GoReflexaNative);
      if (!hasAndroidNativeCallBridge) {
        scheduleNativeCallNotification({
          callId: room.roomId,
          roomId: room.roomId,
          isGroupCall: true,
          callerName: room.host?.name || room.title,
          callType: callTypeRef.current,
          callerAvatar: room.host?.avatar,
        });
      }
    },
    [cleanupCall, showNotice, startRingtone]
  );

  const cleanupPendingVideoUpgradeTrack = useCallback(async () => {
    const tempTrack = audioUpgradeLocalTrackRef.current;
    audioUpgradeLocalTrackRef.current = null;
    if (tempTrack) {
      if (localStreamRef.current) {
        localStreamRef.current.removeTrack(tempTrack);
      }
      if (pcRef.current) {
        const sender = pcRef.current.getSenders().find((s) => s.track === tempTrack);
        if (sender) {
          try {
            await sender.replaceTrack(null);
            pcRef.current.removeTrack(sender);
          } catch {}
        }
      }
      try {
        tempTrack.stop();
      } catch {}
    }
    if (pcRef.current && pcRef.current.signalingState === 'have-local-offer') {
      await pcRef.current.setLocalDescription({ type: 'rollback' } as any).catch(() => {});
    }
  }, []);

  const handleDirectRenegotiateSignal = useCallback(
    async (data: {
      signalId?: string;
      callId?: string;
      kind?: string;
      offer?: RTCSessionDescriptionInit | null;
      answer?: RTCSessionDescriptionInit | null;
      senderId?: string;
    }) => {
      try {
        if (!pcRef.current || !data?.callId || callIdRef.current !== data.callId) return;
        if (data.senderId && data.senderId === currentUserId) return;

        const dedupeKey =
          data.signalId ||
          `${data.kind || 'renegotiate'}:${data.offer?.sdp?.slice(0, 64) || ''}:${data.answer?.sdp?.slice(0, 64) || ''}`;
        if (seenRenegotiateIdsRef.current.has(dedupeKey)) return;
        seenRenegotiateIdsRef.current.add(dedupeKey);

        const kind = data.kind || 'renegotiate';

        if (kind === 'video_upgrade_request' && data.offer) {
          if (callModeRef.current !== 'direct' || callStateRef.current !== 'connected') return;
          pendingVideoUpgradeOfferRef.current = data.offer;
          videoUpgradeStateRef.current = 'incoming';
          setVideoUpgradeState('incoming');
          return;
        }

        if (kind === 'video_upgrade_accept' && data.answer) {
          if (pcRef.current.signalingState === 'have-local-offer') {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
            await flushIncomingCandidates(pcRef.current);
          }
          audioUpgradeLocalTrackRef.current = null;
          videoUpgradeStateRef.current = 'idle';
          setVideoUpgradeState('idle');
          callTypeRef.current = 'video';
          setCallType('video');
          isVideoDisabledRef.current = false;
          setIsVideoDisabled(false);
          setLocalCameraStatus('ready');
          setLocalCameraError(null);
          syncNativeCallAudioStart(true);
          evaluateRemoteVideoAvailability();
          setStreamVersion((v) => v + 1);
          showNotice('Switched to video call.');
          return;
        }

        if (kind === 'video_upgrade_decline') {
          await cleanupPendingVideoUpgradeTrack();
          videoUpgradeStateRef.current = 'idle';
          setVideoUpgradeState('idle');
          setLocalCameraStatus('idle');
          setLocalCameraError(null);
          setStreamVersion((v) => v + 1);
          showNotice(`${remoteUserRef.current?.name || 'Participant'} declined the video request.`);
          return;
        }

        if (kind === 'video_upgrade_cancel') {
          pendingVideoUpgradeOfferRef.current = null;
          videoUpgradeStateRef.current = 'idle';
          setVideoUpgradeState('idle');
          showNotice('Video switch request cancelled.');
          return;
        }

        // Standard WebRTC renegotiation (ICE restart / mid-call SDP update)
        if (data.offer) {
          if (pcRef.current.signalingState !== 'stable') {
            await pcRef.current.setLocalDescription({ type: 'rollback' } as any).catch(() => {});
          }
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.offer));
          await flushIncomingCandidates(pcRef.current);
          const answer = await pcRef.current.createAnswer();
          await pcRef.current.setLocalDescription(answer);
          await callService.renegotiateCall(data.callId, { answer, kind: 'renegotiate' });
          evaluateRemoteVideoAvailability();
          setStreamVersion((v) => v + 1);
        } else if (data.answer) {
          if (pcRef.current.signalingState === 'have-local-offer') {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
            await flushIncomingCandidates(pcRef.current);
          }
          evaluateRemoteVideoAvailability();
          setStreamVersion((v) => v + 1);
        }
      } catch (err) {
        console.warn('[CallContext] Renegotiation failed:', err);
      }
    },
    [
      currentUserId,
      cleanupPendingVideoUpgradeTrack,
      evaluateRemoteVideoAvailability,
      flushIncomingCandidates,
      showNotice,
      syncNativeCallAudioStart,
    ]
  );

  // Realtime signaling listener (Pusher / SSE)
  useEffect(() => {
    if (!isAuthenticated || !currentUserId || typeof window === 'undefined') return;

    const token = localStorage.getItem('token');
    if (!token) return;
    const sub = createRealtimeSubscription(currentUserId, token);

    sub.on('call_incoming', (data: any) => {
      try {
        handleIncomingDirectCallPayload(data);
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
          if (callStateRef.current !== 'connected') {
            callStateRef.current = 'connected';
            setCallState('connected');
            startTimer();
          }
          evaluateRemoteVideoAvailability();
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
      showNotice(reason === 'busy' ? 'User is busy on another call.' : 'Call was declined.');
    });

    sub.on('call_ended', (data: any) => {
      if (data?.callId && callIdRef.current && callIdRef.current !== data.callId) return;
      const wasIncoming = callStateRef.current === 'incoming';
      cleanupCall();
      showNotice(wasIncoming ? 'Caller cancelled the call.' : 'Call ended.');
    });

    sub.on('ice_candidate', async (data: any) => {
      try {
        if (!data?.candidate) return;
        if (data.callId && callIdRef.current && data.callId !== callIdRef.current) return;
        const key = JSON.stringify(data.candidate);
        if (seenDirectIceKeysRef.current.has(key)) return;
        seenDirectIceKeysRef.current.add(key);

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
      await handleDirectRenegotiateSignal(data);
    });

    // Group Call realtime events
    sub.on('group_call_incoming', (room: GroupCallRoom) => {
      handleIncomingGroupCallPayload(room);
    });

    sub.on('group_call_participant_joined', (data: any) => {
      if (!groupRoomRef.current || data?.roomId !== groupRoomRef.current.roomId) return;
      if (Array.isArray(data.participants)) {
        setGroupParticipants(data.participants);
        reconcileGroupPeers(data.roomId, data.participants);
      }
    });

    sub.on('group_call_participant_left', (data: any) => {
      if (!groupRoomRef.current || data?.roomId !== groupRoomRef.current.roomId) return;
      if (data.userId) closeGroupPeer(data.userId);
      if (Array.isArray(data.participants)) {
        setGroupParticipants(data.participants);
      }
    });

    sub.on('group_call_updated', (data: any) => {
      if (!groupRoomRef.current || data?.roomId !== groupRoomRef.current.roomId) return;
      if (Array.isArray(data.participants)) {
        setGroupParticipants(data.participants);
      }
    });

    sub.on('group_call_signal', (sig: any) => {
      if (!groupRoomRef.current || sig?.roomId !== groupRoomRef.current.roomId) return;
      handleGroupSignal(sig);
    });

    sub.on('group_call_ended', (data: any) => {
      if (!groupRoomRef.current || data?.roomId !== groupRoomRef.current.roomId) return;
      cleanupCall();
      showNotice('Group call ended.');
    });

    return () => {
      sub.disconnect();
    };
  }, [
    isAuthenticated,
    currentUserId,
    cleanupCall,
    closeGroupPeer,
    evaluateRemoteVideoAvailability,
    flushIncomingCandidates,
    handleDirectRenegotiateSignal,
    handleGroupSignal,
    handleIncomingDirectCallPayload,
    handleIncomingGroupCallPayload,
    reconcileGroupPeers,
    showNotice,
    startTimer,
    stopRingtone,
  ]);

  // Serverless-safe MongoDB signaling sync (guarantees 1-to-1 and 3+ Group Calls work reliably on Vercel without Pusher)
  useEffect(() => {
    if (!isAuthenticated || !currentUserId) return;

    let cancelled = false;
    let pollInFlight = false;
    const poll = async () => {
      if (cancelled || pollInFlight) return;
      pollInFlight = true;
      try {
        if (callStateRef.current === 'idle') {
          const syncRes = await callService.getIncomingSync().catch(() => null);
          if (cancelled || callStateRef.current !== 'idle' || !syncRes) return;
          if (syncRes.incomingCall) {
            handleIncomingDirectCallPayload(syncRes.incomingCall);
            return;
          }
          const incomingGroup = (syncRes.groupCalls || []).find((g) =>
            (g.participants || []).some((p) => p.userId === currentUserId && p.status === 'invited')
          );
          if (incomingGroup) {
            handleIncomingGroupCallPayload(incomingGroup);
          }
        } else if (callModeRef.current === 'direct' && callIdRef.current) {
          const activeId = callIdRef.current;
          const stateRes = await callService.getCallState(activeId).catch(() => null);
          const callDoc = stateRes?.call;
          if (!callDoc || cancelled || callIdRef.current !== activeId) return;

          if (['completed', 'missed', 'cancelled', 'failed'].includes(callDoc.status)) {
            const wasIncoming = callStateRef.current === 'incoming';
            cleanupCall();
            showNotice(wasIncoming ? 'Caller cancelled the call.' : 'Call ended.');
            return;
          }
          if (callDoc.status === 'rejected' || callDoc.status === 'busy') {
            cleanupCall();
            showNotice(callDoc.status === 'busy' ? 'User is busy on another call.' : 'Call was declined.');
            return;
          }

          // Cross-device sync: if this device is still ringing but the call was answered on another device, silence immediately
          if (callDoc.status === 'connected' && callStateRef.current === 'incoming') {
            dismissedIncomingIdsRef.current.add(activeId);
            cleanupCall();
            showNotice('Call answered on another device.');
            return;
          }

          // If caller and receiver accepted, apply remote answer
          if (
            callDoc.status === 'connected' &&
            callDoc.answer &&
            pcRef.current &&
            pcRef.current.signalingState === 'have-local-offer'
          ) {
            if (ringTimeoutRef.current) {
              clearTimeout(ringTimeoutRef.current);
              ringTimeoutRef.current = null;
            }
            stopRingtone();
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(callDoc.answer));
            await flushIncomingCandidates(pcRef.current);
            if (callStateRef.current !== 'connected') {
              callStateRef.current = 'connected';
              setCallState('connected');
              startTimer();
            }
            setStreamVersion((v) => v + 1);
          }

          // Drain remote ICE candidates buffered in MongoDB
          const remoteCands = (callDoc.iceCandidates || [])
            .filter((c: any) => c.senderId !== currentUserId)
            .map((c: any) => c.candidate);

          for (const cand of remoteCands) {
            const key = JSON.stringify(cand);
            if (seenDirectIceKeysRef.current.has(key)) continue;
            seenDirectIceKeysRef.current.add(key);
            if (pcRef.current && pcRef.current.remoteDescription) {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            } else {
              pendingIncomingCandidatesRef.current.push(cand);
            }
          }

          // Drain remote renegotiation / audio->video upgrade signals buffered in MongoDB (serverless-safe)
          const remoteRenegSignals = (callDoc.renegotiateSignals || []).filter(
            (s: any) => s.senderId !== currentUserId
          );
          for (const sig of remoteRenegSignals) {
            await handleDirectRenegotiateSignal({
              signalId: sig.signalId,
              callId: activeId,
              kind: sig.kind,
              offer: sig.offer,
              answer: sig.answer,
              senderId: sig.senderId,
            });
          }
        } else if (callModeRef.current === 'group' && groupRoomRef.current) {
          const roomId = groupRoomRef.current.roomId;
          const state = await callService
            .getGroupCallState(roomId, groupLastSyncIsoRef.current || undefined)
            .catch(() => null);
          if (!state || cancelled || groupRoomRef.current?.roomId !== roomId) return;

          if (state.status === 'ended') {
            cleanupCall();
            showNotice('Group call ended.');
            return;
          }

          if (Array.isArray(state.participants)) {
            setGroupParticipants(state.participants);
            if (callStateRef.current === 'connected') {
              await reconcileGroupPeers(roomId, state.participants);
            }
          }

          if (callStateRef.current === 'connected' && Array.isArray(state.signals)) {
            const priority: Record<string, number> = { offer: 0, answer: 1, ice: 2 };
            const orderedSignals = [...state.signals].sort(
              (a: any, b: any) => (priority[a.type] ?? 9) - (priority[b.type] ?? 9)
            );
            for (const sig of orderedSignals) {
              await handleGroupSignal(sig);
            }
          }

          if (state.serverTime) {
            groupLastSyncIsoRef.current = state.serverTime;
          }
        }
      } catch {
        // non-fatal poll failure
      } finally {
        pollInFlight = false;
      }
    };

    const pollIfVisible = () => {
      if (
        callStateRef.current === 'idle' &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return;
      }
      poll();
    };

    let lastResumePollAt = 0;
    const handleResume = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      const now = Date.now();
      if (callStateRef.current === 'idle' && now - lastResumePollAt < 10_000) {
        return;
      }
      lastResumePollAt = now;
      poll();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleResume);
      document.addEventListener('visibilitychange', handleResume);
    }

    // Defer initial idle poll so it never competes with initial screen load & JS chunk downloads.
    // Realtime Pusher/SSE + FCM push handle instant incoming calls; combined /incoming-sync runs at 30s when idle,
    // 1.5s during signaling handshake (calling/incoming/connecting), and 3s once connected.
    const intervalMs =
      callState === 'idle' ? 30000 : callState === 'connected' ? 3000 : 1500;
    const initialDelayMs = callState === 'idle' ? 3500 : 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const startTimerId = setTimeout(() => {
      if (cancelled) return;
      pollIfVisible();
      timer = setInterval(pollIfVisible, intervalMs);
    }, initialDelayMs);

    return () => {
      cancelled = true;
      clearTimeout(startTimerId);
      if (timer) clearInterval(timer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleResume);
        document.removeEventListener('visibilitychange', handleResume);
      }
    };
  }, [
    isAuthenticated,
    currentUserId,
    callState,
    cleanupCall,
    flushIncomingCandidates,
    handleGroupSignal,
    handleIncomingDirectCallPayload,
    handleIncomingGroupCallPayload,
    reconcileGroupPeers,
    showNotice,
    startTimer,
    stopRingtone,
  ]);

  // Cleanly end active call if browser tab closes
  useEffect(() => {
    const handleUnload = () => {
      const token = localStorage.getItem('token');
      const apiUrl = resolveProdSafeApiUrl();
      if (callModeRef.current === 'direct' && callIdRef.current && callStateRef.current !== 'idle') {
        fetch(`${apiUrl}/calls/end`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ callId: callIdRef.current, duration: callDurationRef.current }),
          keepalive: true,
        }).catch(() => {});
      } else if (callModeRef.current === 'group' && groupRoomRef.current && callStateRef.current === 'connected') {
        fetch(`${apiUrl}/calls/group/${groupRoomRef.current.roomId}/leave`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ endForAll: false }),
          keepalive: true,
        }).catch(() => {});
      }
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
  }, []);

  // --- 1-TO-1 CALL ACTIONS ---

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
        callModeRef.current = 'direct';
        remoteUserRef.current = target;
        callTypeRef.current = type;
        callStateRef.current = 'calling';
        pendingOutgoingCandidatesRef.current = [];
        pendingIncomingCandidatesRef.current = [];
        seenDirectIceKeysRef.current.clear();

        setCallMode('direct');
        setRemoteUser(target);
        setCallType(type);
        setCallState('calling');
        setIsMuted(false);
        setIsVideoDisabled(false);
        isVideoDisabledRef.current = false;
        setHasRemoteVideo(false);
        facingModeRef.current = 'user';
        setFacingMode('user');
        setLocalCameraError(null);
        setLocalCameraStatus(type === 'video' ? 'initializing' : 'idle');

        // Configure native Android audio routing: earpiece/headset for voice, speaker/headset for video
        syncNativeCallAudioStart(type === 'video');

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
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
        } catch (mediaErr: any) {
          if (type === 'video' && (mediaErr?.name === 'OverconstrainedError' || mediaErr?.name === 'ConstraintNotSatisfiedError')) {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
              video: true,
            });
          } else {
            throw mediaErr;
          }
        }

        localStreamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          const resolvedFacing = resolveTrackFacingMode(videoTrack, 'user');
          facingModeRef.current = resolvedFacing;
          setFacingMode(resolvedFacing);
          currentVideoDeviceIdRef.current = videoTrack.getSettings().deviceId || null;
          setLocalCameraStatus('ready');
          setLocalCameraError(null);
          detectCameras();
        } else if (type === 'video') {
          setLocalCameraStatus('error');
          setLocalCameraError('Camera stream unavailable on this device.');
        }
        setStreamVersion((v) => v + 1);

        const pc = await createPeerConnection(target._id);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: type === 'video',
        });
        await pc.setLocalDescription(offer);

        const res = await callService.initiateCall(target._id, type, offer);
        if (callStateRef.current !== 'calling') {
          // Caller hung up or call transitioned before initiateCall resolved
          if (res?.callId && !res?.isBusy) {
            callService.endCall(res.callId, 0, 'cancelled').catch(() => {});
          }
          stopRingtone();
          return;
        }
        if (res?.isBusy) {
          cleanupCall();
          showNotice(`${target.name} is busy on another call.`);
          return;
        }
        if (!res?.callId || (res?.status && res.status !== 'ringing')) {
          cleanupCall();
          showNotice(`${target.name} is unavailable right now.`);
          return;
        }
        callIdRef.current = res.callId;
        setCallId(res.callId);

        if (pendingOutgoingCandidatesRef.current.length > 0) {
          const queued = [...pendingOutgoingCandidatesRef.current];
          pendingOutgoingCandidatesRef.current = [];
          for (const cand of queued) {
            callService.sendIceCandidate(res.callId, target._id, cand).catch(() => {});
          }
        }

        // Server confirmed call is in ringing state -> start outgoing ringback tone
        if (callStateRef.current === 'calling' && callIdRef.current === res.callId) {
          startRingtone('outgoing');
        }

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
        setLocalCameraStatus('error');
        setLocalCameraError(msg);
        cleanupCall();
        showNotice(msg);
      }
    },
    [
      cleanupCall,
      createPeerConnection,
      detectCameras,
      resolveTrackFacingMode,
      showNotice,
      startRingtone,
      syncNativeCallAudioStart,
    ]
  );

  const acceptIncomingCall = useCallback(async () => {
    if (callModeRef.current === 'group' && groupRoomRef.current) {
      await joinGroupCall(groupRoomRef.current.roomId);
      return;
    }

    const activeCallId = callIdRef.current;
    const caller = remoteUserRef.current;
    const type = callTypeRef.current;
    const offer = incomingOfferRef.current;

    if (!activeCallId || !caller || !offer) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      showNotice('Microphone/camera access requires HTTPS or localhost.');
      return;
    }

    pendingAutoAnswerCallIdRef.current = null;
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    stopRingtone();
    cancelNativeCallNotification(activeCallId).catch(() => {});
    dismissServiceWorkerCallNotification(activeCallId).catch(() => {});
    callStateRef.current = 'connecting';
    setCallState('connecting');
    setHasRemoteVideo(false);
    facingModeRef.current = 'user';
    setFacingMode('user');
    setLocalCameraError(null);
    setLocalCameraStatus(type === 'video' ? 'initializing' : 'idle');

    // Configure native Android audio routing: earpiece/headset for voice, speaker/headset for video
    syncNativeCallAudioStart(type === 'video');

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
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
      } catch (mediaErr: any) {
        if (type === 'video' && (mediaErr?.name === 'OverconstrainedError' || mediaErr?.name === 'ConstraintNotSatisfiedError')) {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: true,
          });
        } else {
          throw mediaErr;
        }
      }

      localStreamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const resolvedFacing = resolveTrackFacingMode(videoTrack, 'user');
        facingModeRef.current = resolvedFacing;
        setFacingMode(resolvedFacing);
        currentVideoDeviceIdRef.current = videoTrack.getSettings().deviceId || null;
        setLocalCameraStatus('ready');
        setLocalCameraError(null);
        detectCameras();
      } else if (type === 'video') {
        setLocalCameraStatus('error');
        setLocalCameraError('Camera stream unavailable on this device.');
      }
      setStreamVersion((v) => v + 1);

      const pc = await createPeerConnection(caller._id, activeCallId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      const acceptRes = await callService.acceptCall(activeCallId, answer);

      if (acceptRes?.remoteCandidates && Array.isArray(acceptRes.remoteCandidates)) {
        for (const c of acceptRes.remoteCandidates) {
          const key = JSON.stringify(c);
          if (!seenDirectIceKeysRef.current.has(key)) {
            seenDirectIceKeysRef.current.add(key);
            pendingIncomingCandidatesRef.current.push(c);
          }
        }
      }
      await flushIncomingCandidates(pc);

      callStateRef.current = 'connected';
      setCallState('connected');
      startTimer();
      evaluateRemoteVideoAvailability();
      setStreamVersion((v) => v + 1);
    } catch (err: any) {
      console.error('[CallContext] Error accepting call:', err);
      const msg =
        err?.response?.data?.message ||
        (err?.name === 'NotAllowedError'
          ? 'Microphone or camera permission denied.'
          : 'Failed to connect call.');
      setLocalCameraStatus('error');
      setLocalCameraError(msg);
      await callService.rejectCall(activeCallId, 'failed').catch(() => {});
      cleanupCall();
      showNotice(msg);
    }
  }, [
    cleanupCall,
    createPeerConnection,
    detectCameras,
    evaluateRemoteVideoAvailability,
    flushIncomingCandidates,
    resolveTrackFacingMode,
    showNotice,
    startTimer,
    stopRingtone,
    syncNativeCallAudioStart,
  ]);

  // --- MULTI-PARTICIPANT GROUP CALL ACTIONS ---

  const startGroupCall = useCallback(
    async (params: {
      participantIds?: string[];
      communityId?: string;
      callType: 'voice' | 'video';
      title?: string;
    }) => {
      if (callStateRef.current !== 'idle') {
        showNotice('You are already in a call.');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        showNotice('Microphone/camera access requires HTTPS or localhost.');
        return;
      }

      try {
        callModeRef.current = 'group';
        callTypeRef.current = params.callType;
        callStateRef.current = 'connecting';
        setCallMode('group');
        setCallType(params.callType);
        setCallState('connecting');
        setIsMuted(false);
        setIsVideoDisabled(params.callType !== 'video');

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video:
              params.callType === 'video'
                ? { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 } }
                : false,
          });
        } catch (mediaErr: any) {
          if (params.callType === 'video') {
            await new Promise((r) => setTimeout(r, 350));
            try {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
            } catch {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
              setIsVideoDisabled(true);
            }
          } else {
            throw mediaErr;
          }
        }

        localStreamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          currentVideoDeviceIdRef.current = videoTrack.getSettings().deviceId || null;
          detectCameras();
        }
        setStreamVersion((v) => v + 1);

        const room = await callService.startGroupCall(params);
        groupRoomRef.current = room;
        groupLastSyncIsoRef.current = '';
        callStateRef.current = 'connected';

        setGroupRoom(room);
        setGroupParticipants(room.participants || []);
        setCallState('connected');
        startTimer();
        await reconcileGroupPeers(room.roomId, room.participants || []);
      } catch (err: any) {
        console.error('[GroupCall] Failed starting group call:', err);
        const msg =
          err?.response?.data?.message ||
          (err?.name === 'NotAllowedError'
            ? 'Microphone or camera permission denied.'
            : 'Could not start group call.');
        cleanupCall();
        showNotice(msg);
      }
    },
    [cleanupCall, detectCameras, reconcileGroupPeers, showNotice, startTimer]
  );

  const joinGroupCall = useCallback(
    async (roomId: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        showNotice('Microphone/camera access requires HTTPS or localhost.');
        return;
      }

      if (ringTimeoutRef.current) {
        clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = null;
      }
      stopRingtone();
      cancelNativeCallNotification(roomId).catch(() => {});
      dismissServiceWorkerCallNotification(roomId).catch(() => {});

      let didJoinRoom = false;
      try {
        callModeRef.current = 'group';
        callStateRef.current = 'connecting';
        setCallMode('group');
        setCallState('connecting');

        const joined = await callService.joinGroupCall(roomId);
        didJoinRoom = true;
        const resolvedType: 'voice' | 'video' = joined.callType === 'video' ? 'video' : 'voice';
        callTypeRef.current = resolvedType;
        setCallType(resolvedType);
        setIsMuted(false);
        setIsVideoDisabled(resolvedType !== 'video');

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video:
              resolvedType === 'video'
                ? { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 } }
                : false,
          });
        } catch (mediaErr: any) {
          if (resolvedType === 'video') {
            await new Promise((r) => setTimeout(r, 350));
            try {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
            } catch {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
              setIsVideoDisabled(true);
            }
          } else {
            throw mediaErr;
          }
        }

        localStreamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          currentVideoDeviceIdRef.current = videoTrack.getSettings().deviceId || null;
          detectCameras();
        }
        setStreamVersion((v) => v + 1);

        groupRoomRef.current = joined;
        groupLastSyncIsoRef.current = '';
        callStateRef.current = 'connected';

        setGroupRoom(joined);
        setGroupParticipants(joined.participants || []);
        setCallState('connected');
        startTimer();
        await reconcileGroupPeers(joined.roomId, joined.participants || []);
      } catch (err: any) {
        console.error('[GroupCall] Failed joining group call:', err);
        if (didJoinRoom) {
          callService.leaveGroupCall(roomId, false).catch(() => {});
        }
        cleanupCall();
        showNotice(err?.response?.data?.message || 'Could not join group call.');
      }
    },
    [cleanupCall, detectCameras, reconcileGroupPeers, showNotice, startTimer, stopRingtone]
  );

  const declineGroupCall = useCallback(
    async (targetRoomId?: string) => {
      const rid = targetRoomId || groupRoomRef.current?.roomId;
      if (rid) dismissedIncomingIdsRef.current.add(rid);
      cleanupCall();
      if (rid) {
        await callService.declineGroupCall(rid).catch(() => {});
      }
    },
    [cleanupCall]
  );

  const leaveGroupCall = useCallback(
    async (endForAll = false) => {
      const rid = groupRoomRef.current?.roomId;
      if (rid) dismissedIncomingIdsRef.current.add(rid);
      cleanupCall();
      if (rid) {
        await callService.leaveGroupCall(rid, endForAll).catch(() => {});
      }
    },
    [cleanupCall]
  );

  // Deep-link auto-join from background/Android notification (?callId=...&action=answer OR ?groupRoomId=...&action=join)
  useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined') return;

    // Complete deferred single-tap answer after cold-start call hydration
    if (
      pendingAutoAnswerCallIdRef.current &&
      callState === 'incoming' &&
      callId === pendingAutoAnswerCallIdRef.current
    ) {
      pendingAutoAnswerCallIdRef.current = null;
      acceptIncomingCall();
      return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const action = urlParams.get('action');
    const paramCallId = urlParams.get('callId');
    const paramGroupRoomId = urlParams.get('groupRoomId');

    if (action === 'decline') {
      window.history.replaceState({}, '', window.location.pathname);
      if (paramGroupRoomId) {
        dismissedIncomingIdsRef.current.add(paramGroupRoomId);
        callService.declineGroupCall(paramGroupRoomId).catch(() => {});
        cleanupCall();
      } else if (paramCallId) {
        dismissedIncomingIdsRef.current.add(paramCallId);
        callService.rejectCall(paramCallId, 'declined').catch(() => {});
        cleanupCall();
      }
      return;
    }

    if (action === 'join' && paramGroupRoomId && callState === 'idle') {
      window.history.replaceState({}, '', window.location.pathname);
      joinGroupCall(paramGroupRoomId);
      return;
    }

    if (action === 'answer' && paramCallId) {
      try {
        (window as any).GoReflexaNative?.stopCallRingtone?.(paramCallId);
      } catch {}
      if (callState === 'incoming' && callId === paramCallId) {
        window.history.replaceState({}, '', window.location.pathname);
        pendingAutoAnswerCallIdRef.current = null;
        acceptIncomingCall();
      } else if (callState === 'idle') {
        window.history.replaceState({}, '', window.location.pathname);
        pendingAutoAnswerCallIdRef.current = paramCallId;
        callService
          .getCallState(paramCallId)
          .then((res) => {
            const c = res?.call;
            if (c && c.status === 'ringing' && c.offer) {
              handleIncomingDirectCallPayload(
                {
                  callId: c._id,
                  callType: c.callType,
                  offer: c.offer,
                  caller: c.caller,
                  remoteCandidates: (c.iceCandidates || [])
                    .filter((ic: any) => ic.senderId !== currentUserId)
                    .map((ic: any) => ic.candidate),
                },
                { suppressAlert: true }
              );
            } else {
              pendingAutoAnswerCallIdRef.current = null;
              if (c && c.status && c.status !== 'ringing') {
                showNotice('This call has already ended.');
              }
            }
          })
          .catch(() => {
            pendingAutoAnswerCallIdRef.current = null;
          });
      }
    }
  }, [
    isAuthenticated,
    callState,
    callId,
    currentUserId,
    acceptIncomingCall,
    cleanupCall,
    joinGroupCall,
    handleIncomingDirectCallPayload,
    showNotice,
  ]);

  const rejectIncomingCall = useCallback(async () => {
    if (callModeRef.current === 'group') {
      await declineGroupCall();
      return;
    }
    const activeId = callIdRef.current;
    if (activeId) dismissedIncomingIdsRef.current.add(activeId);
    cleanupCall();
    if (activeId) {
      await callService.rejectCall(activeId, 'declined').catch(() => {});
    }
  }, [cleanupCall, declineGroupCall]);

  const endActiveCall = useCallback(async () => {
    if (callModeRef.current === 'group') {
      await leaveGroupCall(false);
      return;
    }
    const activeId = callIdRef.current;
    const duration = callDurationRef.current;
    if (activeId) dismissedIncomingIdsRef.current.add(activeId);
    cleanupCall();
    if (activeId) {
      await callService.endCall(activeId, duration).catch(() => {});
    }
  }, [cleanupCall, leaveGroupCall]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const audioTracks = localStreamRef.current.getAudioTracks();
    if (audioTracks.length === 0) return;
    const nextMuted = !isMuted;
    audioTracks.forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
    if (callModeRef.current === 'group' && groupRoomRef.current) {
      callService
        .updateGroupCallMediaState(groupRoomRef.current.roomId, { isMuted: nextMuted })
        .catch(() => {});
    }
  }, [isMuted]);

  const toggleVideo = useCallback(() => {
    if (!localStreamRef.current) return;
    const videoTracks = localStreamRef.current.getVideoTracks();
    if (videoTracks.length === 0) return;
    const nextDisabled = !isVideoDisabled;
    videoTracks.forEach((t) => {
      t.enabled = !nextDisabled;
    });
    setIsVideoDisabled(nextDisabled);
    if (callModeRef.current === 'group' && groupRoomRef.current) {
      callService
        .updateGroupCallMediaState(groupRoomRef.current.roomId, { isVideoOff: nextDisabled })
        .catch(() => {});
    }
  }, [isVideoDisabled]);

  // Speaker / Earpiece / Bluetooth / Wired Headset audio output routing toggle
  const toggleSpeaker = useCallback(async () => {
    const nextSpeaker = !isSpeakerOnRef.current;

    // On Android native WebView, route through native AudioManager (CallAudioRouter) so Speaker OFF
    // genuinely switches hardware audio to phone earpiece (or connected Bluetooth/wired headset).
    if (typeof window !== 'undefined') {
      const nativeBridge = (window as any).GoReflexaNative;
      if (nativeBridge && typeof nativeBridge.setSpeakerphone === 'function') {
        try {
          const stateJson = nativeBridge.setSpeakerphone(nextSpeaker);
          applyNativeAudioRouteState(stateJson);
          return;
        } catch (err) {
          console.warn('[CallContext] Native setSpeakerphone failed:', err);
        }
      }
    }

    isSpeakerOnRef.current = nextSpeaker;
    setIsSpeakerOn(nextSpeaker);
    setAudioOutputLabel(nextSpeaker ? 'Speaker' : 'Earpiece');

    try {
      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const audioOutputs = devices.filter((d) => d.kind === 'audiooutput' && d.deviceId);
        if (audioOutputs.length > 1) {
          const currentIdx = audioOutputs.findIndex((d) => d.deviceId === audioSinkId);
          const nextDevice = audioOutputs[(currentIdx + 1) % audioOutputs.length];
          if (nextDevice) {
            setAudioSinkId(nextDevice.deviceId);
            const rawLabel = (nextDevice.label || '').trim();
            if (/bluetooth|headset|headphone|airpod|buds/i.test(rawLabel)) {
              setAudioOutputLabel(rawLabel.slice(0, 22));
            } else if (/speaker/i.test(rawLabel)) {
              setAudioOutputLabel('Speaker');
            } else {
              setAudioOutputLabel(nextSpeaker ? 'Speaker' : rawLabel.slice(0, 22) || 'Earpiece');
            }
          }
        }
      }
    } catch {
      // Graceful web browser fallback
    }
  }, [applyNativeAudioRouteState, audioSinkId]);

  // Android-safe front <-> rear camera switch using RTCRtpSender.replaceTrack() without restarting the call
  const switchCamera = useCallback(async () => {
    if (callTypeRef.current !== 'video' || !localStreamRef.current) return;
    if (cameraSwitchInFlightRef.current) return;

    cameraSwitchInFlightRef.current = true;
    setIsSwitchingCamera(true);

    const prevFacing = facingModeRef.current;
    const nextFacing: 'user' | 'environment' = prevFacing === 'user' ? 'environment' : 'user';
    const prevDeviceId = currentVideoDeviceIdRef.current;

    // Locate all active video senders BEFORE stopping the current camera track
    const directVideoSender = pcRef.current ? findVideoSender(pcRef.current) : null;
    const groupVideoSenders: RTCRtpSender[] = [];
    for (const pc of Array.from(groupPeersRef.current.values())) {
      const s = findVideoSender(pc);
      if (s) groupVideoSenders.push(s);
    }

    try {
      // Release the current camera hardware first so Android Camera2 HAL does not reject opening the opposite lens
      const oldVideoTracks = localStreamRef.current.getVideoTracks();
      oldVideoTracks.forEach((t) => {
        localStreamRef.current?.removeTrack(t);
        try {
          t.stop();
        } catch {}
      });

      const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
      if (isAndroid) {
        await new Promise((resolve) => setTimeout(resolve, 120));
      }

      const { track: newVideoTrack, resolvedFacing } = await acquireCameraVideoTrack(
        nextFacing,
        prevDeviceId
      );

      newVideoTrack.enabled = !isVideoDisabledRef.current;
      facingModeRef.current = resolvedFacing;
      setFacingMode(resolvedFacing);
      currentVideoDeviceIdRef.current = newVideoTrack.getSettings?.().deviceId || null;

      localStreamRef.current.addTrack(newVideoTrack);

      // Replace outgoing video track seamlessly on the existing RTCPeerConnection(s)
      if (directVideoSender) {
        await directVideoSender.replaceTrack(newVideoTrack);
      } else if (pcRef.current) {
        pcRef.current.addTrack(newVideoTrack, localStreamRef.current);
      }

      for (const sender of groupVideoSenders) {
        await sender.replaceTrack(newVideoTrack).catch(() => {});
      }

      setLocalCameraStatus('ready');
      setLocalCameraError(null);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
        localVideoRef.current.play().catch(() => {});
      }
      setStreamVersion((v) => v + 1);
    } catch (err: any) {
      console.warn('[CallContext] Failed to switch camera:', err);
      const errMsg =
        err?.name === 'NotAllowedError'
          ? 'Camera permission was denied.'
          : 'Could not open the other camera on this device.';
      showNotice(errMsg);

      // Attempt clean rollback to the previous camera so the call stays uninterrupted
      try {
        const { track: recoveredTrack, resolvedFacing } = await acquireCameraVideoTrack(prevFacing);
        recoveredTrack.enabled = !isVideoDisabledRef.current;
        facingModeRef.current = resolvedFacing;
        setFacingMode(resolvedFacing);
        currentVideoDeviceIdRef.current = recoveredTrack.getSettings?.().deviceId || null;
        localStreamRef.current?.addTrack(recoveredTrack);
        if (directVideoSender) {
          await directVideoSender.replaceTrack(recoveredTrack).catch(() => {});
        }
        for (const sender of groupVideoSenders) {
          await sender.replaceTrack(recoveredTrack).catch(() => {});
        }
        setLocalCameraStatus('ready');
        setStreamVersion((v) => v + 1);
      } catch {
        setLocalCameraStatus('error');
        setLocalCameraError(errMsg);
      }
    } finally {
      cameraSwitchInFlightRef.current = false;
      setIsSwitchingCamera(false);
    }
  }, [acquireCameraVideoTrack, findVideoSender, showNotice]);

  // Upgrade an active 1-to-1 audio call to a video call via in-place WebRTC renegotiation
  const requestVideoUpgrade = useCallback(async () => {
    if (
      callModeRef.current !== 'direct' ||
      callStateRef.current !== 'connected' ||
      callTypeRef.current !== 'voice' ||
      videoUpgradeStateRef.current !== 'idle' ||
      !pcRef.current ||
      !callIdRef.current ||
      !localStreamRef.current
    ) {
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      showNotice('Camera access requires HTTPS or a supported browser.');
      return;
    }

    setLocalCameraStatus('initializing');
    setLocalCameraError(null);

    try {
      const { track: videoTrack, resolvedFacing } = await acquireCameraVideoTrack('user');
      videoTrack.enabled = true;
      facingModeRef.current = resolvedFacing;
      setFacingMode(resolvedFacing);
      currentVideoDeviceIdRef.current = videoTrack.getSettings?.().deviceId || null;
      audioUpgradeLocalTrackRef.current = videoTrack;

      localStreamRef.current.addTrack(videoTrack);

      const existingSender = findVideoSender(pcRef.current);
      if (existingSender) {
        await existingSender.replaceTrack(videoTrack);
      } else {
        pcRef.current.addTrack(videoTrack, localStreamRef.current);
      }

      setLocalCameraStatus('ready');
      detectCameras();

      const offer = await pcRef.current.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      await pcRef.current.setLocalDescription(offer);

      videoUpgradeStateRef.current = 'requesting';
      setVideoUpgradeState('requesting');
      setStreamVersion((v) => v + 1);

      await callService.renegotiateCall(callIdRef.current, {
        offer,
        kind: 'video_upgrade_request',
      });
    } catch (err: any) {
      console.error('[CallContext] Failed requesting video upgrade:', err);
      await cleanupPendingVideoUpgradeTrack();
      videoUpgradeStateRef.current = 'idle';
      setVideoUpgradeState('idle');
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Camera permission denied. Continuing as audio call.'
          : err?.name === 'NotFoundError'
          ? 'No camera found on this device.'
          : 'Could not switch to video right now.';
      setLocalCameraStatus('error');
      setLocalCameraError(msg);
      showNotice(msg);
    }
  }, [acquireCameraVideoTrack, cleanupPendingVideoUpgradeTrack, detectCameras, findVideoSender, showNotice]);

  const cancelVideoUpgrade = useCallback(async () => {
    if (videoUpgradeStateRef.current !== 'requesting') return;
    await cleanupPendingVideoUpgradeTrack();
    videoUpgradeStateRef.current = 'idle';
    setVideoUpgradeState('idle');
    setLocalCameraStatus('idle');
    setLocalCameraError(null);
    setStreamVersion((v) => v + 1);
    if (callIdRef.current) {
      await callService
        .renegotiateCall(callIdRef.current, { kind: 'video_upgrade_cancel' })
        .catch(() => {});
    }
  }, [cleanupPendingVideoUpgradeTrack]);

  const declineVideoUpgrade = useCallback(async () => {
    pendingVideoUpgradeOfferRef.current = null;
    videoUpgradeStateRef.current = 'idle';
    setVideoUpgradeState('idle');
    if (callIdRef.current) {
      await callService
        .renegotiateCall(callIdRef.current, { kind: 'video_upgrade_decline' })
        .catch(() => {});
    }
  }, []);

  const acceptVideoUpgrade = useCallback(async () => {
    const pendingOffer = pendingVideoUpgradeOfferRef.current;
    const pc = pcRef.current;
    const activeCallId = callIdRef.current;
    if (!pendingOffer || !pc || !activeCallId || !localStreamRef.current) return;

    setLocalCameraStatus('initializing');
    setLocalCameraError(null);

    try {
      const { track: videoTrack, resolvedFacing } = await acquireCameraVideoTrack('user');
      videoTrack.enabled = true;
      facingModeRef.current = resolvedFacing;
      setFacingMode(resolvedFacing);
      currentVideoDeviceIdRef.current = videoTrack.getSettings?.().deviceId || null;

      localStreamRef.current.addTrack(videoTrack);

      const existingSender = findVideoSender(pc);
      if (existingSender) {
        await existingSender.replaceTrack(videoTrack);
      } else {
        pc.addTrack(videoTrack, localStreamRef.current);
      }

      if (pc.signalingState !== 'stable') {
        await pc.setLocalDescription({ type: 'rollback' } as any).catch(() => {});
      }
      await pc.setRemoteDescription(new RTCSessionDescription(pendingOffer));
      await flushIncomingCandidates(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await callService.renegotiateCall(activeCallId, {
        answer,
        kind: 'video_upgrade_accept',
      });

      pendingVideoUpgradeOfferRef.current = null;
      videoUpgradeStateRef.current = 'idle';
      setVideoUpgradeState('idle');
      callTypeRef.current = 'video';
      setCallType('video');
      isVideoDisabledRef.current = false;
      setIsVideoDisabled(false);
      setLocalCameraStatus('ready');
      setLocalCameraError(null);
      detectCameras();
      syncNativeCallAudioStart(true);
      evaluateRemoteVideoAvailability();
      setStreamVersion((v) => v + 1);
    } catch (err: any) {
      console.error('[CallContext] Failed accepting video upgrade:', err);
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Camera permission denied. Staying on audio call.'
          : 'Could not enable camera for video upgrade.';
      setLocalCameraStatus('error');
      setLocalCameraError(msg);
      showNotice(msg);
      await declineVideoUpgrade();
    }
  }, [
    acquireCameraVideoTrack,
    declineVideoUpgrade,
    detectCameras,
    evaluateRemoteVideoAvailability,
    findVideoSender,
    flushIncomingCandidates,
    showNotice,
    syncNativeCallAudioStart,
  ]);

  const openAddParticipantDrawer = useCallback(async () => {
    setShowMoreMenu(false);
    setShowAddParticipant(true);
    setFriendSearchQuery('');
    setLoadingFriendsForCall(true);
    try {
      const friendsRes: any = await friendService.getFriends();
      const friends = Array.isArray(friendsRes)
        ? friendsRes
        : Array.isArray(friendsRes?.data)
        ? friendsRes.data
        : [];
      const existingIds = new Set<string>([currentUserId]);
      if (remoteUserRef.current?._id) existingIds.add(remoteUserRef.current._id);
      for (const p of groupParticipants) {
        if (p.status === 'joined' || p.status === 'invited') existingIds.add(p.userId);
      }
      const normalized = (Array.isArray(friends) ? friends : [])
        .map((f: any) => ({
          _id: String(f._id || f.id || ''),
          name: f.name || f.username || 'Friend',
          username: f.username || '',
          displayId: f.displayId || '',
          avatar: f.avatar || '',
        }))
        .filter((f) => f._id && !existingIds.has(f._id));
      setInvitableFriends(normalized);
    } catch {
      setInvitableFriends([]);
    } finally {
      setLoadingFriendsForCall(false);
    }
  }, [currentUserId, groupParticipants]);

  const handleInviteFriendToCall = useCallback(
    async (friend: { _id: string; name: string }) => {
      if (invitingFriendId) return;
      setInvitingFriendId(friend._id);
      try {
        if (callModeRef.current === 'group' && groupRoomRef.current) {
          const res = await callService.inviteToGroupCall(groupRoomRef.current.roomId, friend._id);
          if (Array.isArray(res.participants)) {
            setGroupParticipants(res.participants);
          }
          setInvitableFriends((prev) => prev.filter((f) => f._id !== friend._id));
          showNotice(`Invited ${friend.name} to the group call.`);
          setShowAddParticipant(false);
        } else if (callModeRef.current === 'direct' && remoteUserRef.current) {
          // Upgrade 1-to-1 direct call cleanly into a 3-way group call with the current peer + newly added friend
          const currentPeer = remoteUserRef.current;
          const activeDirectId = callIdRef.current;
          const activeType = callTypeRef.current;
          const dur = callDurationRef.current;
          setShowAddParticipant(false);
          cleanupCall();
          if (activeDirectId) {
            await callService.endCall(activeDirectId, dur).catch(() => {});
          }
          await startGroupCall({
            participantIds: [currentPeer._id, friend._id],
            callType: activeType,
            title: `${currentPeer.name}, ${friend.name}`,
          });
        }
      } catch (err: any) {
        showNotice(err?.response?.data?.message || 'Could not add participant.');
      } finally {
        setInvitingFriendId(null);
      }
    },
    [invitingFriendId, cleanupCall, showNotice, startGroupCall]
  );

  const filteredInvitableFriends = invitableFriends.filter((f) => {
    const q = friendSearchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      f.name.toLowerCase().includes(q) ||
      f.username.toLowerCase().includes(q) ||
      (f.displayId || '').toLowerCase().includes(q)
    );
  });

  const remoteAvatarUrl = useMemo(
    () =>
      remoteUser?.avatar
        ? getMediaUrl(remoteUser.avatar)
        : getDefaultAvatar(remoteUser?.name),
    [remoteUser?.avatar, remoteUser?.name]
  );

  const otherGroupParticipants = useMemo(
    () =>
      groupParticipants.filter(
        (p) => p.userId !== currentUserId && (p.status === "joined" || p.status === "invited")
      ),
    [groupParticipants, currentUserId]
  );

  const joinedGroupCount = useMemo(
    () => groupParticipants.filter((p) => p.status === "joined").length,
    [groupParticipants]
  );

  const isGroupHost =
    callMode === "group" &&
    Boolean(
      groupRoom &&
        (groupRoom.host?._id === currentUserId || groupRoom.hostId === currentUserId)
    );

  // Ensure ringback/ringtone and native audio always halt cleanly if provider unmounts or window closes
  useEffect(() => {
    if (typeof window === "undefined") return;
    const stopAll = () => {
      stopRingtone();
      stopNativeCallAudio();
    };
    window.addEventListener("pagehide", stopAll);
    window.addEventListener("beforeunload", stopAll);
    return () => {
      window.removeEventListener("pagehide", stopAll);
      window.removeEventListener("beforeunload", stopAll);
      stopAll();
    };
  }, [stopRingtone, stopNativeCallAudio]);

  // Mirror ONLY the local front-camera self-preview; never mirror rear camera or remote/outgoing video
  const shouldMirrorLocalPreview = facingMode === "user";

  // Keep frequently ticking callDuration out of Context deps; live callDuration goes directly to lazy CallOverlay
  const contextValue = useMemo<CallContextType>(
    () => ({
      startCall,
      endActiveCall,
      acceptIncomingCall,
      rejectIncomingCall,
      startGroupCall,
      joinGroupCall,
      declineGroupCall,
      leaveGroupCall,
      toggleMute,
      toggleVideo,
      toggleSpeaker,
      switchCamera,
      requestVideoUpgrade,
      acceptVideoUpgrade,
      declineVideoUpgrade,
      cancelVideoUpgrade,
      isInCall: callState !== "idle",
      callMode,
      callState,
      callType,
      callDuration: 0,
      isMuted,
      isVideoDisabled,
      isSpeakerOn,
      facingMode,
      videoUpgradeState,
      connectionState,
      groupRoom,
    }),
    [
      startCall,
      endActiveCall,
      acceptIncomingCall,
      rejectIncomingCall,
      startGroupCall,
      joinGroupCall,
      declineGroupCall,
      leaveGroupCall,
      toggleMute,
      toggleVideo,
      toggleSpeaker,
      switchCamera,
      requestVideoUpgrade,
      acceptVideoUpgrade,
      declineVideoUpgrade,
      cancelVideoUpgrade,
      callMode,
      callState,
      callType,
      isMuted,
      isVideoDisabled,
      isSpeakerOn,
      facingMode,
      videoUpgradeState,
      connectionState,
      groupRoom,
    ]
  );

  return (
    <CallContext.Provider value={contextValue}>
      {children}

      {/* Hidden dedicated audio playback element for 1-to-1 voice calls */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" data-testid="remote-audio" />

      {/* Non-blocking Call Status Toast */}
      {statusNotice && callState === "idle" && (
        <div
          data-testid="call-status-toast"
          className="fixed bottom-6 right-6 z-[70] flex items-center gap-3 rounded-xl bg-zinc-900 border border-zinc-700 px-4 py-3 text-sm text-zinc-100 shadow-2xl"
        >
          <AlertCircle className="h-4 w-4 text-[#174F4B] shrink-0" />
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

      {/* Lazy-loaded Call Overlay — chunk only downloads when a call starts */}
      {callState !== "idle" && (
        <CallOverlay
          callMode={callMode}
          callState={callState}
          callType={callType}
          callId={callId}
          connectionState={connectionState}
          remoteUser={remoteUser}
          remoteAvatarUrl={remoteAvatarUrl}
          groupRoom={groupRoom}
          otherGroupParticipants={otherGroupParticipants}
          joinedGroupCount={joinedGroupCount}
          isGroupHost={isGroupHost}
          groupStreamTick={groupStreamTick}
          groupRemoteStreams={groupRemoteStreamsRef.current}
          audioSinkId={audioSinkId}
          user={user}
          localVideoRef={localVideoRef}
          remoteVideoRef={remoteVideoRef}
          shouldMirrorLocalPreview={shouldMirrorLocalPreview}
          facingMode={facingMode}
          localCameraStatus={localCameraStatus}
          localCameraError={localCameraError}
          setLocalCameraStatus={setLocalCameraStatus}
          hasRemoteVideo={hasRemoteVideo}
          evaluateRemoteVideoAvailability={evaluateRemoteVideoAvailability}
          isVideoDisabled={isVideoDisabled}
          isSwitchingCamera={isSwitchingCamera}
          isSpeakerOn={isSpeakerOn}
          audioOutputLabel={audioOutputLabel}
          isMuted={isMuted}
          callDuration={callDuration}
          videoUpgradeState={videoUpgradeState}
          showMoreMenu={showMoreMenu}
          setShowMoreMenu={setShowMoreMenu}
          showAddParticipant={showAddParticipant}
          setShowAddParticipant={setShowAddParticipant}
          friendSearchQuery={friendSearchQuery}
          setFriendSearchQuery={setFriendSearchQuery}
          loadingFriendsForCall={loadingFriendsForCall}
          filteredInvitableFriends={filteredInvitableFriends}
          invitingFriendId={invitingFriendId}
          handleInviteFriendToCall={handleInviteFriendToCall}
          openAddParticipantDrawer={openAddParticipantDrawer}
          rejectIncomingCall={rejectIncomingCall}
          acceptIncomingCall={acceptIncomingCall}
          endActiveCall={endActiveCall}
          leaveGroupCall={leaveGroupCall}
          switchCamera={switchCamera}
          toggleSpeaker={toggleSpeaker}
          toggleMute={toggleMute}
          toggleVideo={toggleVideo}
          requestVideoUpgrade={requestVideoUpgrade}
          acceptVideoUpgrade={acceptVideoUpgrade}
          declineVideoUpgrade={declineVideoUpgrade}
          cancelVideoUpgrade={cancelVideoUpgrade}
        />
      )}
    </CallContext.Provider>
  );
};
