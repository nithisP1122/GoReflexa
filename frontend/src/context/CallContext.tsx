'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { callService, GroupCallParticipant, GroupCallRoom } from '../services/callService';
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
import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  SwitchCamera,
  AlertCircle,
  WifiOff,
  Users,
  X,
  Headphones,
  Shield,
} from 'lucide-react';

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
  isInCall: boolean;
  callMode: CallMode;
  callState: CallState;
  callType: 'voice' | 'video';
  callDuration: number;
  isMuted: boolean;
  isVideoDisabled: boolean;
  isSpeakerOn: boolean;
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
  isInCall: false,
  callMode: 'none',
  callState: 'idle',
  callType: 'voice',
  callDuration: 0,
  isMuted: false,
  isVideoDisabled: false,
  isSpeakerOn: true,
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

interface RemotePeerTileProps {
  participant: GroupCallParticipant;
  stream: MediaStream | undefined;
  streamTick: number;
  callType: 'voice' | 'video';
  isSpeakerOn: boolean;
  sinkId: string;
}

const RemotePeerTile: React.FC<RemotePeerTileProps> = ({
  participant,
  stream,
  streamTick,
  callType,
  isSpeakerOn,
  sinkId,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const hasVideo = Boolean(stream && stream.getVideoTracks().length > 0);
    if (callType === 'video' && videoRef.current && stream && hasVideo) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
      videoRef.current.volume = isSpeakerOn ? 1 : 0.35;
      if (sinkId && typeof (videoRef.current as any).setSinkId === 'function') {
        (videoRef.current as any).setSinkId(sinkId).catch(() => {});
      }
      videoRef.current.play().catch(() => {});
    }
    if (audioRef.current && stream) {
      if (callType === 'voice' || !hasVideo) {
        if (audioRef.current.srcObject !== stream) {
          audioRef.current.srcObject = stream;
        }
        audioRef.current.volume = isSpeakerOn ? 1 : 0.35;
        if (sinkId && typeof (audioRef.current as any).setSinkId === 'function') {
          (audioRef.current as any).setSinkId(sinkId).catch(() => {});
        }
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.srcObject = null;
      }
    }
  }, [stream, streamTick, callType, isSpeakerOn, sinkId, participant.isVideoOff]);

  const avatarSrc = participant.avatar
    ? getMediaUrl(participant.avatar)
    : getDefaultAvatar(participant.name);
  const showVideo =
    callType === 'video' &&
    !participant.isVideoOff &&
    Boolean(stream && stream.getVideoTracks().some((t) => t.readyState === 'live'));

  return (
    <div
      data-testid={`group-peer-tile-${participant.userId}`}
      className="relative rounded-2xl overflow-hidden bg-[#141416] border border-[#2C2D31] flex items-center justify-center min-h-[160px] sm:min-h-[210px]"
    >
      <video
        ref={videoRef}
        data-testid={`group-remote-video-${participant.userId}`}
        autoPlay
        playsInline
        className={`w-full h-full object-cover ${showVideo ? '' : 'opacity-0 pointer-events-none absolute inset-0'}`}
      />
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      {!showVideo && (
        <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
          <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full overflow-hidden border-2 border-[#A63D46]/60 bg-[#2E3036]">
            <img src={avatarSrc} alt={participant.name} className="h-full w-full object-cover" />
          </div>
          <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[160px]">
            {participant.name}
          </span>
          <span className="text-[10px] text-[#8A8D93]">
            {participant.status === 'invited'
              ? 'Ringing...'
              : participant.isVideoOff
              ? 'Camera Off'
              : stream
              ? 'Audio Connected'
              : 'Connecting...'}
          </span>
        </div>
      )}

      {/* Bottom overlay name + mute/camera badges */}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-xs text-[11px] font-semibold text-white truncate">
          {participant.name}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {participant.isMuted && (
            <span className="h-6 w-6 rounded-full bg-[#A63D46]/90 text-white flex items-center justify-center">
              <MicOff className="h-3 w-3" />
            </span>
          )}
          {callType === 'video' && participant.isVideoOff && (
            <span className="h-6 w-6 rounded-full bg-zinc-900/90 text-zinc-300 flex items-center justify-center">
              <VideoOff className="h-3 w-3" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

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
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [audioSinkId, setAudioSinkId] = useState<string>('');
  const [audioOutputLabel, setAudioOutputLabel] = useState<string>('Speaker');
  const [callDuration, setCallDuration] = useState(0);
  const [connectionState, setConnectionState] = useState<string>('new');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [streamVersion, setStreamVersion] = useState(0);

  // Refs to avoid stale closures
  const callModeRef = useRef<CallMode>('none');
  const callStateRef = useRef<CallState>('idle');
  const callIdRef = useRef<string | null>(null);
  const callTypeRef = useRef<'voice' | 'video'>('voice');
  const remoteUserRef = useRef<CallUser | null>(null);
  const callDurationRef = useRef<number>(0);
  const groupRoomRef = useRef<GroupCallRoom | null>(null);

  // 1-to-1 PeerConnection & streams
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const currentVideoDeviceIdRef = useRef<string | null>(null);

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
  const dismissedIncomingIdsRef = useRef<Set<string>>(new Set());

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

  // Ringtone Web Audio & 10-Sound Library refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const incomingRingStopRef = useRef<(() => void) | null>(null);
  const soundPrefsRef = useRef<UserSoundPreferences>(loadCachedSoundPreferences());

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

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setStatusNotice(null);
    }, 4500);
  }, []);

  const stopRingtone = useCallback(() => {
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
      stopRingtone();
      if (typeof window === 'undefined') return;

      // Incoming call: play user's saved ringtone (audio vs video) from the 10-sound library with loop & vibration
      if (mode === 'incoming') {
        const prefs = loadCachedSoundPreferences();
        soundPrefsRef.current = prefs;
        const selectedTone =
          callTypeRef.current === 'video' ? prefs.videoCallRingtone : prefs.audioCallRingtone;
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

      // Outgoing ringback tone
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
        };

        playBurst();
        ringIntervalRef.current = setInterval(playBurst, 3000);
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
    const activeCallOrRoom = callIdRef.current || groupRoomRef.current?.roomId;
    if (activeCallOrRoom) {
      cancelNativeCallNotification(activeCallOrRoom).catch(() => {});
      dismissServiceWorkerCallNotification(activeCallOrRoom).catch(() => {});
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
    incomingOfferRef.current = null;
    iceRestartAttemptedRef.current = false;
    currentVideoDeviceIdRef.current = null;

    callModeRef.current = 'none';
    callStateRef.current = 'idle';
    callIdRef.current = null;
    remoteUserRef.current = null;
    groupRoomRef.current = null;
    callDurationRef.current = 0;

    setCallMode('none');
    setCallState('idle');
    setCallId(null);
    setRemoteUser(null);
    setGroupRoom(null);
    setGroupParticipants([]);
    setIsMuted(false);
    setIsVideoDisabled(false);
    setIsSpeakerOn(true);
    setCallDuration(0);
    setConnectionState('new');
    setCanSwitchCamera(false);
    setStreamVersion((v) => v + 1);
    setGroupStreamTick((t) => t + 1);
  }, [stopRingtone, closeGroupPeer]);

  // Attach MediaStreams to mounted <video> and <audio> elements
  useEffect(() => {
    if (callState === 'idle') return;

    if (localVideoRef.current && localStreamRef.current && callType === 'video') {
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
        remoteVideoRef.current.volume = isSpeakerOn ? 1 : 0.35;
        if (audioSinkId && typeof (remoteVideoRef.current as any).setSinkId === 'function') {
          (remoteVideoRef.current as any).setSinkId(audioSinkId).catch(() => {});
        }
        remoteVideoRef.current.play().catch(() => {});
      }

      if (remoteAudioRef.current) {
        if (callType === 'voice') {
          if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
            remoteAudioRef.current.srcObject = remoteStreamRef.current;
          }
          remoteAudioRef.current.muted = false;
          remoteAudioRef.current.volume = isSpeakerOn ? 1 : 0.35;
          if (audioSinkId && typeof (remoteAudioRef.current as any).setSinkId === 'function') {
            (remoteAudioRef.current as any).setSinkId(audioSinkId).catch(() => {});
          }
          remoteAudioRef.current.play().catch(() => {});
        } else {
          remoteAudioRef.current.srcObject = null;
        }
      }
    }
  }, [callMode, callState, callType, streamVersion, isVideoDisabled, isSpeakerOn, audioSinkId]);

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
    (data: any) => {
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
      startRingtone('incoming');

      scheduleNativeCallNotification({
        callId: data.callId,
        callerName: data.caller?.name || 'GoReflexa User',
        callType: callTypeRef.current,
        callerAvatar: data.caller?.avatar,
      });
    },
    [startRingtone]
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
      startRingtone('incoming');

      scheduleNativeCallNotification({
        callId: room.roomId,
        roomId: room.roomId,
        isGroupCall: true,
        callerName: room.host?.name || room.title,
        callType: callTypeRef.current,
        callerAvatar: room.host?.avatar,
      });
    },
    [startRingtone]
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
    flushIncomingCandidates,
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
          const [directRes, groupRes] = await Promise.all([
            callService.getIncomingCalls().catch(() => null),
            callService.getActiveGroupCalls().catch(() => null),
          ]);
          if (cancelled || callStateRef.current !== 'idle') return;
          if (directRes?.incomingCall) {
            handleIncomingDirectCallPayload(directRes.incomingCall);
            return;
          }
          const incomingGroup = (groupRes?.groupCalls || []).find((g) =>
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

    const handleResume = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        poll();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleResume);
      document.addEventListener('visibilitychange', handleResume);
    }

    const intervalMs = callState === 'idle' ? 1600 : 900;
    const timer = setInterval(poll, intervalMs);
    poll();
    return () => {
      cancelled = true;
      clearInterval(timer);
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

        if (pendingOutgoingCandidatesRef.current.length > 0) {
          const queued = [...pendingOutgoingCandidatesRef.current];
          pendingOutgoingCandidatesRef.current = [];
          for (const cand of queued) {
            callService.sendIceCandidate(res.callId, target._id, cand).catch(() => {});
          }
        }

        startRingtone('outgoing');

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

    stopRingtone();
    cancelNativeCallNotification(activeCallId).catch(() => {});
    dismissServiceWorkerCallNotification(activeCallId).catch(() => {});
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
      if (callState === 'incoming' && callId === paramCallId) {
        window.history.replaceState({}, '', window.location.pathname);
        acceptIncomingCall();
      } else if (callState === 'idle') {
        window.history.replaceState({}, '', window.location.pathname);
        callService
          .getCallState(paramCallId)
          .then((res) => {
            const c = res?.call;
            if (c && c.status === 'ringing' && c.offer) {
              handleIncomingDirectCallPayload({
                callId: c._id,
                callType: c.callType,
                offer: c.offer,
                caller: c.caller,
                remoteCandidates: (c.iceCandidates || [])
                  .filter((ic: any) => ic.senderId !== currentUserId)
                  .map((ic: any) => ic.candidate),
              });
            }
          })
          .catch(() => {});
      }
    }
  }, [
    isAuthenticated,
    callState,
    callId,
    currentUserId,
    acceptIncomingCall,
    joinGroupCall,
    handleIncomingDirectCallPayload,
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

  // Speaker / Bluetooth / Headset audio output routing toggle (uses setSinkId when browser exposes multiple outputs)
  const toggleSpeaker = useCallback(async () => {
    const nextSpeaker = !isSpeakerOn;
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
      // Graceful fallback using volume routing
    }
  }, [isSpeakerOn, audioSinkId]);

  const switchCamera = useCallback(async () => {
    if (callTypeRef.current !== 'video' || !localStreamRef.current) return;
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

      // Replace track on 1-to-1 PeerConnection
      if (pcRef.current) {
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(newVideoTrack);
      }

      // Replace track on ALL active Group Call Mesh PeerConnections
      for (const pc of Array.from(groupPeersRef.current.values())) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(newVideoTrack).catch(() => {});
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

  const otherGroupParticipants = groupParticipants.filter(
    (p) => p.userId !== currentUserId && (p.status === 'joined' || p.status === 'invited')
  );
  const joinedGroupCount = groupParticipants.filter((p) => p.status === 'joined').length;
  const isGroupHost =
    callMode === 'group' &&
    Boolean(
      groupRoom &&
        (groupRoom.host?._id === currentUserId || groupRoom.hostId === currentUserId)
    );

  return (
    <CallContext.Provider
      value={{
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
        isInCall: callState !== 'idle',
        callMode,
        callState,
        callType,
        callDuration,
        isMuted,
        isVideoDisabled,
        isSpeakerOn,
        connectionState,
        groupRoom,
      }}
    >
      {children}

      {/* Hidden dedicated audio playback element for 1-to-1 voice calls */}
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

      {/* WHATSAPP-INSPIRED GOREFLEXA CALL OVERLAY (1-to-1 Direct & Multi-Participant Group Calls) */}
      {callState !== 'idle' && (
        <div
          data-testid="call-overlay"
          data-call-mode={callMode}
          data-call-state={callState}
          data-call-type={callType}
          data-connection-state={connectionState}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0C]/95 backdrop-blur-xl p-0 sm:p-4"
        >
          <div
            className={`relative w-full ${
              callMode === 'group' && callState === 'connected' ? 'max-w-5xl' : 'max-w-md sm:max-w-lg'
            } h-[100dvh] sm:h-[min(88dvh,700px)] overflow-hidden sm:rounded-[32px] bg-[#0F1013] border-0 sm:border sm:border-[#2C2D31] shadow-2xl text-white flex flex-col`}
          >
            {/* INCOMING CALL SCREEN (Direct or Group) */}
            {callState === 'incoming' && (
              <div className="relative flex-1 flex flex-col items-center justify-between px-6 py-10 text-center overflow-hidden">
                <div
                  className="pointer-events-none absolute inset-0 opacity-20 blur-3xl scale-125 bg-cover bg-center"
                  style={{ backgroundImage: `url(${remoteAvatarUrl})` }}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B0B0C]/85 via-[#0F1013]/75 to-[#0B0B0C]/95" />

                {/* Top Call Security & Type Pill */}
                <div className="relative z-10 flex flex-col items-center gap-2 pt-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 px-3 py-1 text-[11px] font-semibold text-[#C9CDD4]">
                    <Shield className="h-3 w-3 text-[#A63D46]" />
                    <span>GoReflexa Private Call</span>
                  </span>
                  <span className="text-xs font-bold uppercase tracking-widest text-emerald-400 animate-pulse">
                    {callMode === 'group'
                      ? `Incoming Group ${callType === 'video' ? 'Video' : 'Audio'} Call`
                      : `Incoming ${callType === 'video' ? 'Video' : 'Audio'} Call`}
                  </span>
                </div>

                {/* Center Caller Avatar & Name */}
                <div className="relative z-10 flex flex-col items-center space-y-5">
                  <div className="relative">
                    <div className="absolute -inset-4 rounded-full bg-emerald-500/15 animate-ping" />
                    <div className="absolute -inset-2 rounded-full border border-emerald-400/35 animate-pulse" />
                    <div className="h-32 w-32 sm:h-36 sm:w-36 rounded-full overflow-hidden border-[3px] border-emerald-500/80 bg-[#2E3036] flex items-center justify-center shadow-2xl relative">
                      <img
                        src={remoteAvatarUrl}
                        alt={remoteUser?.name || 'Caller'}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight" data-testid="call-remote-name">
                      {callMode === 'group' ? groupRoom?.title || 'Group Call' : remoteUser?.name}
                    </h3>
                    <p className="text-sm text-[#A5A8AE]">
                      {callMode === 'group'
                        ? `Invited by ${groupRoom?.host?.name || 'Friend'} • Ringing...`
                        : 'Ringing...'}
                    </p>
                  </div>
                </div>

                {/* Bottom Decline & Accept Buttons */}
                <div className="relative z-10 w-full flex items-center justify-around max-w-xs pb-4">
                  <button
                    onClick={rejectIncomingCall}
                    data-testid="call-reject-btn"
                    className="flex flex-col items-center gap-2.5 group cursor-pointer"
                  >
                    <div className="h-16 w-16 rounded-full bg-[#A63D46] hover:bg-[#B64B54] flex items-center justify-center shadow-xl shadow-[#A63D46]/30 transition-transform active:scale-95">
                      <PhoneOff className="h-7 w-7 text-white" />
                    </div>
                    <span className="text-xs font-semibold text-[#C9CDD4] group-hover:text-white">Decline</span>
                  </button>

                  <button
                    onClick={acceptIncomingCall}
                    data-testid="call-accept-btn"
                    className="flex flex-col items-center gap-2.5 group cursor-pointer"
                  >
                    <div className="h-16 w-16 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center shadow-xl shadow-emerald-600/35 transition-transform active:scale-95 animate-bounce">
                      {callType === 'video' ? (
                        <Video className="h-7 w-7 text-white" />
                      ) : (
                        <Phone className="h-7 w-7 text-white" />
                      )}
                    </div>
                    <span className="text-xs font-semibold text-emerald-300 group-hover:text-emerald-200">
                      {callMode === 'group' ? 'Join Call' : 'Accept'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* OUTGOING / RINGING / CONNECTING SCREEN */}
            {(callState === 'calling' || callState === 'connecting') && (
              <div className="relative flex-1 flex flex-col items-center justify-between px-6 py-10 text-center overflow-hidden">
                <div
                  className="pointer-events-none absolute inset-0 opacity-20 blur-3xl scale-125 bg-cover bg-center"
                  style={{ backgroundImage: `url(${remoteAvatarUrl})` }}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B0B0C]/85 via-[#0F1013]/80 to-[#0B0B0C]/95" />

                <div className="relative z-10 flex flex-col items-center gap-1.5 pt-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 px-3 py-1 text-[11px] font-semibold text-[#C9CDD4]">
                    <Shield className="h-3 w-3 text-[#A63D46]" />
                    <span>GoReflexa {callType === 'video' ? 'Video' : 'Audio'} Call</span>
                  </span>
                </div>

                <div className="relative z-10 flex flex-col items-center space-y-5">
                  <div className="relative">
                    <div className="absolute -inset-4 rounded-full bg-[#A63D46]/20 animate-ping" />
                    <div className="h-32 w-32 sm:h-36 sm:w-36 rounded-full overflow-hidden border-[3px] border-[#A63D46] bg-[#2E3036] flex items-center justify-center shadow-2xl relative">
                      <img
                        src={remoteAvatarUrl}
                        alt={remoteUser?.name || 'User'}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight" data-testid="call-remote-name">
                      {callMode === 'group' ? groupRoom?.title || 'Starting Group Call' : remoteUser?.name}
                    </h3>
                    <p
                      data-testid="call-status-label"
                      className="text-[#E5A3A9] font-semibold text-sm animate-pulse"
                    >
                      {callState === 'connecting'
                        ? 'Connecting...'
                        : callId
                        ? 'Ringing...'
                        : 'Calling...'}
                    </p>
                  </div>
                </div>

                <div className="relative z-10 w-full flex items-center justify-center gap-6 pb-4">
                  <button
                    onClick={toggleSpeaker}
                    data-testid="call-speaker-btn"
                    title={isSpeakerOn ? 'Switch audio output (Speaker On)' : 'Switch audio output (Speaker Off)'}
                    className={`h-13 w-13 rounded-full flex items-center justify-center border transition cursor-pointer ${
                      isSpeakerOn
                        ? 'bg-white text-[#0B0B0C] border-white'
                        : 'bg-[#1E2026] border-[#2C2D31] text-zinc-200'
                    }`}
                  >
                    {isSpeakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
                  </button>

                  <button
                    onClick={endActiveCall}
                    data-testid="call-cancel-btn"
                    className="flex flex-col items-center gap-2 group cursor-pointer"
                  >
                    <div className="h-16 w-16 rounded-full bg-[#A63D46] hover:bg-[#B64B54] flex items-center justify-center shadow-xl shadow-[#A63D46]/35 transition-transform active:scale-95">
                      <PhoneOff className="h-7 w-7 text-white" />
                    </div>
                    <span className="text-xs font-semibold text-[#C9CDD4] group-hover:text-white">End Call</span>
                  </button>

                  <button
                    onClick={toggleMute}
                    data-testid="call-mute-btn"
                    title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                    className={`h-13 w-13 rounded-full flex items-center justify-center border transition cursor-pointer ${
                      isMuted
                        ? 'bg-white text-[#A63D46] border-white'
                        : 'bg-[#1E2026] border-[#2C2D31] text-zinc-200'
                    }`}
                  >
                    {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </button>
                </div>
              </div>
            )}

            {/* CONNECTED / ACTIVE CALL SCREEN */}
            {callState === 'connected' && (
              <div className="relative flex-1 flex flex-col min-h-0">
                {/* GROUP CALL MULTI-PARTICIPANT GRID */}
                {callMode === 'group' ? (
                  <div className="relative flex-1 min-h-0 bg-[#0B0B0C] p-3 sm:p-4 overflow-y-auto flex flex-col gap-3">
                    {/* WhatsApp-style Group Top Header Bar */}
                    <div className="flex items-center justify-between gap-2 flex-wrap px-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141416] border border-[#2C2D31] px-3 py-1.5 text-xs font-bold text-white">
                          <Users className="h-3.5 w-3.5 text-[#A63D46]" />
                          <span className="truncate max-w-[200px]">{groupRoom?.title || 'Group Call'}</span>
                        </span>
                        <span
                          data-testid="group-participant-count"
                          className="rounded-full bg-[#A63D46]/15 border border-[#A63D46]/35 px-2.5 py-1 text-[11px] font-bold text-[#E5A3A9]"
                        >
                          {joinedGroupCount} joined
                        </span>
                      </div>
                      <div className="bg-[#141416] px-3 py-1 rounded-full border border-[#2C2D31] flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-xs font-mono font-semibold" data-testid="call-duration">
                          {formatTimer(callDuration)}
                        </span>
                      </div>
                    </div>

                    {/* Multi-Participant Media Grid (Local + All Remote Peers) */}
                    <div
                      data-testid="group-call-grid"
                      data-stream-tick={groupStreamTick}
                      className={`grid flex-1 gap-3 ${
                        otherGroupParticipants.length <= 1
                          ? 'grid-cols-1 sm:grid-cols-2'
                          : otherGroupParticipants.length === 2
                          ? 'grid-cols-1 sm:grid-cols-3'
                          : 'grid-cols-2 sm:grid-cols-3'
                      }`}
                    >
                      {/* Local Participant Tile */}
                      <div
                        data-testid="group-local-tile"
                        className="relative rounded-2xl overflow-hidden bg-[#141416] border border-[#A63D46]/60 flex items-center justify-center min-h-[160px] sm:min-h-[210px]"
                      >
                        <video
                          ref={localVideoRef}
                          data-testid="local-video"
                          autoPlay
                          playsInline
                          muted
                          className={`w-full h-full object-cover ${
                            callType === 'video' && !isVideoDisabled ? '' : 'hidden'
                          }`}
                        />
                        {(callType !== 'video' || isVideoDisabled) && (
                          <div className="flex flex-col items-center justify-center gap-2 p-4">
                            <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full overflow-hidden border-2 border-[#A63D46] bg-[#2E3036]">
                              <img
                                src={getMediaUrl(user?.avatar) || getDefaultAvatar(user?.name || 'You')}
                                alt={user?.name || 'You'}
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <span className="text-xs font-bold text-white">You</span>
                            {callType === 'video' && isVideoDisabled && (
                              <span className="text-[10px] text-[#8A8D93]">Camera Off</span>
                            )}
                          </div>
                        )}
                        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-xs text-[11px] font-semibold text-white">
                            You {isGroupHost ? '(Host)' : ''}
                          </span>
                          <div className="flex items-center gap-1">
                            {isMuted && (
                              <span className="px-2 py-0.5 rounded-full bg-[#A63D46] text-white text-[10px] font-bold flex items-center gap-1">
                                <MicOff className="h-3 w-3" />
                                Muted
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Remote Peer Tiles */}
                      {otherGroupParticipants.map((p) => (
                        <RemotePeerTile
                          key={p.userId}
                          participant={p}
                          stream={groupRemoteStreamsRef.current.get(p.userId)}
                          streamTick={groupStreamTick}
                          callType={callType}
                          isSpeakerOn={isSpeakerOn}
                          sinkId={audioSinkId}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  /* 1-TO-1 DIRECT AUDIO / VIDEO CALL VIEW (WhatsApp-inspired GoReflexa design) */
                  <div className="relative flex-1 min-h-0 bg-[#0B0B0C] flex flex-col items-center justify-center overflow-hidden">
                    {callType === 'video' ? (
                      <>
                        <video
                          ref={remoteVideoRef}
                          data-testid="remote-video"
                          autoPlay
                          playsInline
                          className="w-full h-full object-cover"
                        />

                        {/* Floating Top Caller & Timer Bar */}
                        <div className="absolute top-4 left-4 right-28 sm:right-40 flex items-center gap-2.5 pointer-events-none">
                          <div className="bg-black/55 backdrop-blur-md px-3.5 py-2 rounded-2xl border border-white/10 flex items-center gap-2.5 min-w-0">
                            <span
                              className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                                connectionState === 'disconnected'
                                  ? 'bg-amber-400 animate-ping'
                                  : 'bg-emerald-500 animate-pulse'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate" data-testid="call-remote-name">
                                {remoteUser?.name}
                              </div>
                              <div className="text-[11px] font-mono text-emerald-300" data-testid="call-duration">
                                {connectionState === 'disconnected' ? 'Reconnecting...' : formatTimer(callDuration)}
                              </div>
                            </div>
                          </div>
                          {isMuted && (
                            <span
                              data-testid="call-muted-badge"
                              className="bg-[#A63D46]/90 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] font-bold text-white flex items-center gap-1"
                            >
                              <MicOff className="h-3 w-3" />
                              Muted
                            </span>
                          )}
                        </div>

                        {/* Floating Rounded Local PiP Camera Preview */}
                        <div className="absolute top-4 right-4 w-24 h-36 sm:w-32 sm:h-44 rounded-2xl overflow-hidden border-2 border-white/25 bg-[#141416] shadow-2xl">
                          <video
                            ref={localVideoRef}
                            data-testid="local-video"
                            autoPlay
                            playsInline
                            muted
                            className={`w-full h-full object-cover ${isVideoDisabled ? 'hidden' : ''}`}
                          />
                          {isVideoDisabled && (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-[#1A1A1D] text-[11px] text-[#8A8D93] gap-1.5">
                              <VideoOff className="h-5 w-5 text-[#A63D46]" />
                              <span>Camera Off</span>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      /* WhatsApp-style 1-to-1 Audio Call Canvas */
                      <div className="relative w-full h-full flex flex-col items-center justify-between px-6 py-8 overflow-hidden">
                        <div
                          className="pointer-events-none absolute inset-0 opacity-15 blur-3xl scale-125 bg-cover bg-center"
                          style={{ backgroundImage: `url(${remoteAvatarUrl})` }}
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B0B0C]/85 via-[#0F1013]/80 to-[#0B0B0C]/95" />

                        {/* Top Security & Timer Header */}
                        <div className="relative z-10 flex flex-col items-center gap-1.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 px-3 py-1 text-[11px] font-semibold text-[#C9CDD4]">
                            <Shield className="h-3 w-3 text-[#A63D46]" />
                            <span>GoReflexa Audio Call</span>
                          </span>
                          <span
                            className="text-sm font-mono font-bold text-emerald-400 tracking-wider"
                            data-testid="call-duration"
                          >
                            {formatTimer(callDuration)}
                          </span>
                        </div>

                        {/* Centered Caller Avatar + Acoustic Pulse + Muted Indicator */}
                        <div className="relative z-10 flex flex-col items-center space-y-4">
                          <div className="relative">
                            <div className="absolute -inset-3 rounded-full border border-[#A63D46]/30 animate-pulse" />
                            <div className="h-32 w-32 sm:h-36 sm:w-36 rounded-full overflow-hidden border-[3px] border-[#A63D46]/80 bg-[#2E3036] flex items-center justify-center shadow-2xl">
                              <img
                                src={remoteAvatarUrl}
                                alt={remoteUser?.name || 'User'}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          </div>

                          <h4 className="text-2xl font-extrabold tracking-tight" data-testid="call-remote-name">
                            {remoteUser?.name}
                          </h4>

                          <div className="flex items-center gap-2 flex-wrap justify-center">
                            <div className="flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-500/10 px-3.5 py-1.5 rounded-full border border-emerald-500/25">
                              {connectionState === 'disconnected' ? (
                                <>
                                  <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                                  <span className="text-amber-300">Reconnecting...</span>
                                </>
                              ) : /bluetooth|headset|headphone/i.test(audioOutputLabel) ? (
                                <>
                                  <Headphones className="h-3.5 w-3.5 text-emerald-300" />
                                  <span>{audioOutputLabel}</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3.5 w-3.5 animate-pulse" />
                                  <span>{isSpeakerOn ? 'Speaker On' : 'Earpiece'} • Connected</span>
                                </>
                              )}
                            </div>

                            {isMuted && (
                              <span
                                data-testid="call-muted-badge"
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#A63D46]/25 border border-[#A63D46]/60 px-3 py-1.5 text-xs font-bold text-[#F0B2B8]"
                              >
                                <MicOff className="h-3.5 w-3.5" />
                                <span>Microphone Muted</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="relative z-10 h-2" />
                      </div>
                    )}
                  </div>
                )}

                {/* WHATSAPP-INSPIRED FLOATING BOTTOM CONTROLS DOCK */}
                <div className="bg-[#14151A]/95 backdrop-blur-lg border-t border-[#2C2D31] px-4 py-4 flex items-center justify-center gap-4 sm:gap-5 flex-wrap shrink-0">
                  {/* Speaker / Bluetooth / Audio Output Routing */}
                  <button
                    onClick={toggleSpeaker}
                    data-testid="call-speaker-btn"
                    title={isSpeakerOn ? `Audio output: ${audioOutputLabel} (Speaker On)` : `Audio output: ${audioOutputLabel} (Speaker Off)`}
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <div
                      className={`h-12 w-12 rounded-full flex items-center justify-center border transition active:scale-95 ${
                        isSpeakerOn
                          ? 'bg-white text-[#0B0B0C] border-white shadow-md'
                          : 'bg-[#23252C] border-[#2C2D31] text-zinc-200 hover:bg-[#2C2F38]'
                      }`}
                    >
                      {/bluetooth|headset|headphone/i.test(audioOutputLabel) ? (
                        <Headphones className="h-5 w-5" />
                      ) : isSpeakerOn ? (
                        <Volume2 className="h-5 w-5" />
                      ) : (
                        <VolumeX className="h-5 w-5" />
                      )}
                    </div>
                    <span className="text-[10px] font-semibold text-[#A5A8AE] max-w-[68px] truncate">
                      {audioOutputLabel}
                    </span>
                  </button>

                  {/* Camera toggle (video call) */}
                  {callType === 'video' && (
                    <button
                      onClick={toggleVideo}
                      data-testid="call-video-btn"
                      title={isVideoDisabled ? 'Turn camera on' : 'Turn camera off'}
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <div
                        className={`h-12 w-12 rounded-full flex items-center justify-center border transition active:scale-95 ${
                          isVideoDisabled
                            ? 'bg-white text-[#A63D46] border-white shadow-md'
                            : 'bg-[#23252C] border-[#2C2D31] text-zinc-200 hover:bg-[#2C2F38]'
                        }`}
                      >
                        {isVideoDisabled ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                      </div>
                      <span className="text-[10px] font-semibold text-[#A5A8AE]">
                        {isVideoDisabled ? 'Cam Off' : 'Camera'}
                      </span>
                    </button>
                  )}

                  {/* Switch Camera (front/back) */}
                  {callType === 'video' && canSwitchCamera && (
                    <button
                      onClick={switchCamera}
                      data-testid="call-switch-camera-btn"
                      title="Switch camera"
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <div className="h-12 w-12 rounded-full flex items-center justify-center border bg-[#23252C] border-[#2C2D31] text-zinc-200 hover:bg-[#2C2F38] transition active:scale-95">
                        <SwitchCamera className="h-5 w-5" />
                      </div>
                      <span className="text-[10px] font-semibold text-[#A5A8AE]">Flip</span>
                    </button>
                  )}

                  {/* Mic mute/unmute */}
                  <button
                    onClick={toggleMute}
                    data-testid="call-mute-btn"
                    title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <div
                      className={`h-12 w-12 rounded-full flex items-center justify-center border transition active:scale-95 ${
                        isMuted
                          ? 'bg-white text-[#A63D46] border-white shadow-md'
                          : 'bg-[#23252C] border-[#2C2D31] text-zinc-200 hover:bg-[#2C2F38]'
                      }`}
                    >
                      {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                    </div>
                    <span className={`text-[10px] font-semibold ${isMuted ? 'text-[#E5A3A9]' : 'text-[#A5A8AE]'}`}>
                      {isMuted ? 'Muted' : 'Mute'}
                    </span>
                  </button>

                  {/* Leave / End Call */}
                  <button
                    onClick={endActiveCall}
                    data-testid="call-end-btn"
                    title={callMode === 'group' ? 'Leave group call' : 'End call'}
                    className="flex flex-col items-center gap-1 cursor-pointer group"
                  >
                    <div className="h-13 w-16 rounded-full bg-[#A63D46] hover:bg-[#B64B54] text-white flex items-center justify-center shadow-lg shadow-[#A63D46]/35 transition-transform active:scale-95">
                      <PhoneOff className="h-6 w-6" />
                    </div>
                    <span className="text-[10px] font-semibold text-[#E5A3A9]">
                      {callMode === 'group' ? 'Leave' : 'End'}
                    </span>
                  </button>

                  {/* End Call for All (Group Call Host Only) */}
                  {callMode === 'group' && isGroupHost && (
                    <button
                      onClick={() => leaveGroupCall(true)}
                      data-testid="group-end-all-btn"
                      title="End group call for everyone"
                      className="px-3.5 py-2.5 rounded-xl bg-[#A63D46]/20 border border-[#A63D46]/50 hover:bg-[#A63D46] text-xs font-bold text-[#E5A3A9] hover:text-white transition cursor-pointer self-center"
                    >
                      End All
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </CallContext.Provider>
  );
};
