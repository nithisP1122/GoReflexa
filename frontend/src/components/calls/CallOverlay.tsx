'use client';

import React, { useEffect, useRef } from 'react';
import { GroupCallParticipant, GroupCallRoom } from '../../services/callService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';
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
  Users,
  UserPlus,
  MoreHorizontal,
  Search,
  Check,
  X,
  Headphones,
  WifiOff,
  Shield,
} from 'lucide-react';

export interface CallOverlayUser {
  _id: string;
  name: string;
  username?: string;
  avatar?: string;
}

const AUDIO_CALL_PATTERN_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96' viewBox='0 0 96 96'%3E%3Cg fill='none' stroke='%23ffffff' stroke-opacity='0.045' stroke-width='1.15'%3E%3Ccircle cx='18' cy='18' r='8'/%3E%3Cpath d='M52 12l8 12H44z'/%3E%3Crect x='74' y='12' width='12' height='12' rx='3'/%3E%3Cpath d='M12 56c4-6 12-6 16 0s12 6 16 0'/%3E%3Ccircle cx='66' cy='54' r='5'/%3E%3Cpath d='M82 48v12M76 54h12'/%3E%3Cpath d='M20 82l6-8 6 8'/%3E%3Crect x='46' y='74' width='14' height='10' rx='5'/%3E%3Ccircle cx='80' cy='80' r='7'/%3E%3C/g%3E%3C/svg%3E")`;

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
    const hasNativeAudioRouter =
      typeof window !== 'undefined' &&
      typeof (window as any).GoReflexaNative?.setSpeakerphone === 'function';
    const targetVolume = hasNativeAudioRouter ? 1 : isSpeakerOn ? 1 : 0.35;
    if (callType === 'video' && videoRef.current && stream && hasVideo) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
      videoRef.current.volume = targetVolume;
      if (sinkId && typeof (videoRef.current as any).setSinkId === 'function') {
        (videoRef.current as any).setSinkId(sinkId).catch(() => {});
      }
      videoRef.current.play().catch(() => {});
    }
    if (audioRef.current && stream) {
      if (audioRef.current.srcObject !== stream) {
        audioRef.current.srcObject = stream;
      }
      audioRef.current.volume = targetVolume;
      if (sinkId && typeof (audioRef.current as any).setSinkId === 'function') {
        (audioRef.current as any).setSinkId(sinkId).catch(() => {});
      }
      audioRef.current.play().catch(() => {});
    }
  }, [stream, streamTick, callType, isSpeakerOn, sinkId]);

  const showVideo =
    callType === 'video' &&
    !participant.isVideoOff &&
    Boolean(stream && stream.getVideoTracks().length > 0);
  const avatarSrc = getMediaUrl(participant.avatar) || getDefaultAvatar(participant.name);

  return (
    <div
      data-testid={`group-peer-tile-${participant.userId}`}
      className="relative rounded-2xl overflow-hidden bg-[#14171C] border border-white/10 flex items-center justify-center min-h-[160px] sm:min-h-[210px]"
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
          <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full overflow-hidden border-2 border-[#174F4B]/60 bg-[#2E3036]">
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

      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-lg bg-black/65 text-[11px] font-semibold text-white truncate">
          {participant.name}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {participant.isMuted && (
            <span className="h-6 w-6 rounded-full bg-[#174F4B]/90 text-white flex items-center justify-center">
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

export interface CallOverlayProps {
  callMode: 'none' | 'direct' | 'group';
  callState: 'idle' | 'calling' | 'incoming' | 'connecting' | 'connected';
  callType: 'voice' | 'video';
  callId: string | null;
  connectionState: string;
  remoteUser: CallOverlayUser | null;
  remoteAvatarUrl: string;
  groupRoom: GroupCallRoom | null;
  otherGroupParticipants: GroupCallParticipant[];
  joinedGroupCount: number;
  isGroupHost: boolean;
  groupStreamTick: number;
  groupRemoteStreams: Map<string, MediaStream>;
  audioSinkId: string;
  user: any;
  localVideoRef: React.MutableRefObject<HTMLVideoElement | null>;
  remoteVideoRef: React.MutableRefObject<HTMLVideoElement | null>;
  shouldMirrorLocalPreview: boolean;
  facingMode: 'user' | 'environment';
  localCameraStatus: 'idle' | 'initializing' | 'ready' | 'error';
  localCameraError: string | null;
  setLocalCameraStatus: (s: 'idle' | 'initializing' | 'ready' | 'error') => void;
  hasRemoteVideo: boolean;
  evaluateRemoteVideoAvailability: () => void;
  isVideoDisabled: boolean;
  isSwitchingCamera: boolean;
  isSpeakerOn: boolean;
  audioOutputLabel: string;
  isMuted: boolean;
  callDuration: number;
  videoUpgradeState: 'idle' | 'requesting' | 'incoming';
  showMoreMenu: boolean;
  setShowMoreMenu: React.Dispatch<React.SetStateAction<boolean>>;
  showAddParticipant: boolean;
  setShowAddParticipant: React.Dispatch<React.SetStateAction<boolean>>;
  friendSearchQuery: string;
  setFriendSearchQuery: (q: string) => void;
  loadingFriendsForCall: boolean;
  filteredInvitableFriends: Array<{ _id: string; name: string; username: string; avatar?: string }>;
  invitingFriendId: string | null;
  handleInviteFriendToCall: (friend: { _id: string; name: string; username: string; avatar?: string }) => void;
  openAddParticipantDrawer: () => void;
  rejectIncomingCall: () => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  endActiveCall: () => Promise<void>;
  leaveGroupCall: (endForAll?: boolean) => Promise<void>;
  switchCamera: () => Promise<void>;
  toggleSpeaker: () => Promise<void>;
  toggleMute: () => void;
  toggleVideo: () => void;
  requestVideoUpgrade: () => Promise<void>;
  acceptVideoUpgrade: () => Promise<void>;
  declineVideoUpgrade: () => Promise<void>;
  cancelVideoUpgrade: () => Promise<void>;
}

const formatTimer = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

export const CallOverlay: React.FC<CallOverlayProps> = ({
  callMode,
  callState,
  callType,
  callId,
  connectionState,
  remoteUser,
  remoteAvatarUrl,
  groupRoom,
  otherGroupParticipants,
  joinedGroupCount,
  isGroupHost,
  groupStreamTick,
  groupRemoteStreams,
  audioSinkId,
  user,
  localVideoRef,
  remoteVideoRef,
  shouldMirrorLocalPreview,
  facingMode,
  localCameraStatus,
  localCameraError,
  setLocalCameraStatus,
  hasRemoteVideo,
  evaluateRemoteVideoAvailability,
  isVideoDisabled,
  isSwitchingCamera,
  isSpeakerOn,
  audioOutputLabel,
  isMuted,
  callDuration,
  videoUpgradeState,
  showMoreMenu,
  setShowMoreMenu,
  showAddParticipant,
  setShowAddParticipant,
  friendSearchQuery,
  setFriendSearchQuery,
  loadingFriendsForCall,
  filteredInvitableFriends,
  invitingFriendId,
  handleInviteFriendToCall,
  openAddParticipantDrawer,
  rejectIncomingCall,
  acceptIncomingCall,
  endActiveCall,
  leaveGroupCall,
  switchCamera,
  toggleSpeaker,
  toggleMute,
  toggleVideo,
  requestVideoUpgrade,
  acceptVideoUpgrade,
  declineVideoUpgrade,
  cancelVideoUpgrade,
}) => {
  return (
    <div
      data-testid="call-overlay"
      data-call-mode={callMode}
      data-call-state={callState}
      data-call-type={callType}
      data-connection-state={connectionState}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0B1014] sm:bg-black/90 p-0 sm:p-4"
    >
      <div
        className={`relative w-full h-full ${
          callMode === 'group' && callState === 'connected' ? 'sm:max-w-5xl' : 'sm:max-w-[430px]'
        } sm:h-[88vh] sm:max-h-[780px] overflow-hidden sm:rounded-[32px] bg-[#0B1014] border-0 sm:border sm:border-white/15 shadow-2xl text-white flex flex-col`}
      >
        {callState === 'incoming' && (
          <div
            data-testid="audio-call-pattern-bg"
            className="relative flex-1 flex flex-col items-center justify-between px-6 pt-12 pb-12 text-center overflow-hidden bg-[#0B1014]"
            style={{ backgroundImage: AUDIO_CALL_PATTERN_SVG }}
          >
            <div className="relative z-10 flex flex-col items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#9BA3AE] mb-1">
                <Shield className="h-3 w-3 text-[#174F4B]" />
                <span>GoReflexa Private Call</span>
              </span>
              <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-white" data-testid="call-remote-name">
                {callMode === 'group' ? groupRoom?.title || 'Group Call' : remoteUser?.name}
              </h3>
              <p className="text-sm font-medium text-emerald-400 animate-pulse">
                {callMode === 'group'
                  ? `Incoming Group ${callType === 'video' ? 'Video' : 'Audio'} Call • ${groupRoom?.host?.name || 'Friend'}`
                  : `Incoming ${callType === 'video' ? 'Video' : 'Audio'} Call...`}
              </p>
            </div>

            <div className="relative z-10 flex flex-col items-center">
              <div className="relative">
                <div className="absolute -inset-5 rounded-full bg-emerald-500/15 animate-ping" />
                <div className="absolute -inset-2.5 rounded-full border border-emerald-400/30 animate-pulse" />
                <div className="h-40 w-40 sm:h-44 sm:w-44 rounded-full overflow-hidden border-[3px] border-emerald-500/75 bg-[#1C2229] flex items-center justify-center shadow-2xl relative">
                  <img
                    src={remoteAvatarUrl}
                    alt={remoteUser?.name || 'Caller'}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>

            <div className="relative z-10 w-full flex items-center justify-around max-w-xs">
              <button
                onClick={rejectIncomingCall}
                data-testid="call-reject-btn"
                aria-label="Decline call"
                className="flex flex-col items-center gap-2.5 group cursor-pointer"
              >
                <div className="h-16 w-16 rounded-full bg-[#E53935] hover:bg-[#F44336] flex items-center justify-center shadow-xl shadow-red-600/35 transition-transform active:scale-95">
                  <PhoneOff className="h-7 w-7 text-white" />
                </div>
                <span className="text-xs font-semibold text-[#C9CDD4] group-hover:text-white">Decline</span>
              </button>

              <button
                onClick={acceptIncomingCall}
                data-testid="call-accept-btn"
                aria-label="Accept call"
                className="flex flex-col items-center gap-2.5 group cursor-pointer"
              >
                <div className="h-16 w-16 rounded-full bg-[#25D366] hover:bg-[#2EE373] flex items-center justify-center shadow-xl shadow-emerald-600/35 transition-transform active:scale-95 animate-bounce">
                  {callType === 'video' ? (
                    <Video className="h-7 w-7 text-white" />
                  ) : (
                    <Phone className="h-7 w-7 text-white" />
                  )}
                </div>
                <span className="text-xs font-semibold text-emerald-300 group-hover:text-emerald-200">
                  {callMode === 'group' ? 'Join' : 'Accept'}
                </span>
              </button>
            </div>
          </div>
        )}

        {(callState === 'calling' || callState === 'connecting') && (
          <div
            data-testid="audio-call-pattern-bg"
            className="relative flex-1 flex flex-col items-center justify-between px-5 pt-6 pb-8 text-center overflow-hidden bg-[#0B1014]"
            style={callType === 'voice' ? { backgroundImage: AUDIO_CALL_PATTERN_SVG } : undefined}
          >
            {callType === 'video' && (
              <video
                ref={localVideoRef}
                data-testid="local-video"
                data-facing-mode={facingMode}
                autoPlay
                playsInline
                muted
                onLoadedData={() => setLocalCameraStatus('ready')}
                className={`pointer-events-none absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
                  shouldMirrorLocalPreview ? '-scale-x-100' : ''
                } ${localCameraStatus === 'ready' && !isVideoDisabled ? 'opacity-100' : 'opacity-0'}`}
              />
            )}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#0B1014]/85 via-[#0B1014]/35 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#0B1014]/90 via-[#0B1014]/35 to-transparent" />

            <div className="relative z-10 w-full flex items-start justify-between gap-2 pt-2">
              <div className="h-11 w-11 shrink-0" />
              <div className="flex-1 min-w-0 flex flex-col items-center">
                <h3 className="text-2xl font-bold tracking-tight text-white drop-shadow truncate max-w-full" data-testid="call-remote-name">
                  {callMode === 'group' ? groupRoom?.title || 'Starting Group Call' : remoteUser?.name}
                </h3>
                <p
                  data-testid="call-status-label"
                  className="text-sm font-medium text-[#D1D5DB] drop-shadow mt-0.5 animate-pulse"
                >
                  {callState === 'connecting'
                    ? 'Connecting...'
                    : callId
                    ? 'Ringing...'
                    : 'Calling...'}
                </p>
              </div>
              <button
                type="button"
                onClick={openAddParticipantDrawer}
                data-testid="call-add-participant-btn"
                title="Add participant"
                aria-label="Add participant"
                className="h-11 w-11 rounded-full bg-[#1C2229]/85 hover:bg-[#272F38] border border-white/15 flex items-center justify-center text-white transition active:scale-95 cursor-pointer shrink-0"
              >
                <UserPlus className="h-5 w-5" />
              </button>
            </div>

            <div className="relative z-10 flex flex-col items-center space-y-4">
              {callType === 'voice' ? (
                <div className="relative">
                  <div className="absolute -inset-4 rounded-full bg-white/10 animate-ping" />
                  <div className="h-40 w-40 sm:h-44 sm:w-44 rounded-full overflow-hidden border-[3px] border-white/20 bg-[#1C2229] flex items-center justify-center shadow-2xl relative">
                    <img
                      src={remoteAvatarUrl}
                      alt={remoteUser?.name || 'User'}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
              ) : localCameraStatus === 'error' ? (
                <div
                  data-testid="camera-error-banner"
                  className="max-w-xs rounded-2xl bg-[#181C22]/90 border border-[#174F4B]/60 px-4 py-3 text-center space-y-1.5 shadow-xl"
                >
                  <VideoOff className="h-6 w-6 text-[#174F4B] mx-auto" />
                  <p className="text-xs font-semibold text-white">Camera Unavailable</p>
                  <p className="text-[11px] text-[#B0B7C0]">
                    {localCameraError || 'Please allow camera permission to share video.'}
                  </p>
                </div>
              ) : localCameraStatus !== 'ready' ? (
                <div
                  data-testid="camera-initializing-indicator"
                  className="flex flex-col items-center gap-2.5 rounded-2xl bg-[#14181E]/90 border border-white/10 px-5 py-4 shadow-xl"
                >
                  <div className="h-7 w-7 rounded-full border-2 border-white/25 border-t-white animate-spin" />
                  <span className="text-xs font-medium text-[#D1D5DB]">Starting camera...</span>
                </div>
              ) : (
                <div className="h-4" />
              )}
            </div>

            <div className="relative z-10 w-full flex justify-center">
              <div className="inline-flex items-center justify-center gap-3.5 rounded-full bg-[#1C2229]/95 border border-white/15 px-5 py-3 shadow-2xl">
                <button
                  type="button"
                  onClick={() => setShowMoreMenu((prev) => !prev)}
                  data-testid="call-more-btn"
                  title="More call options"
                  aria-label="More call options"
                  className="h-12 w-12 rounded-full bg-[#2A3038] hover:bg-[#343B45] text-white flex items-center justify-center transition active:scale-95 cursor-pointer"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>

                {callType === 'video' && (
                  <button
                    type="button"
                    onClick={switchCamera}
                    disabled={isSwitchingCamera}
                    data-testid="call-switch-camera-btn"
                    title="Switch camera"
                    aria-label="Switch camera"
                    className="h-12 w-12 rounded-full bg-[#2A3038] hover:bg-[#343B45] text-white flex items-center justify-center transition active:scale-95 disabled:opacity-60 cursor-pointer"
                  >
                    <SwitchCamera className={`h-5 w-5 ${isSwitchingCamera ? 'animate-spin' : ''}`} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleSpeaker}
                  data-testid="call-speaker-btn"
                  title={isSpeakerOn ? `Audio output: ${audioOutputLabel} (Speaker On)` : `Audio output: ${audioOutputLabel} (Speaker Off)`}
                  aria-label="Toggle speaker"
                  className={`h-12 w-12 rounded-full flex items-center justify-center transition active:scale-95 cursor-pointer ${
                    isSpeakerOn
                      ? 'bg-white text-[#0B1014] shadow-md'
                      : 'bg-[#2A3038] hover:bg-[#343B45] text-white'
                  }`}
                >
                  {/bluetooth|headset|headphone/i.test(audioOutputLabel) ? (
                    <Headphones className="h-5 w-5" />
                  ) : isSpeakerOn ? (
                    <Volume2 className="h-5 w-5" />
                  ) : (
                    <VolumeX className="h-5 w-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleMute}
                  data-testid="call-mute-btn"
                  title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                  aria-label="Toggle microphone mute"
                  className={`h-12 w-12 rounded-full flex items-center justify-center transition active:scale-95 cursor-pointer ${
                    isMuted
                      ? 'bg-white text-[#174F4B] shadow-md'
                      : 'bg-[#2A3038] hover:bg-[#343B45] text-white'
                  }`}
                >
                  {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>

                <button
                  type="button"
                  onClick={endActiveCall}
                  data-testid="call-cancel-btn"
                  title="End call"
                  aria-label="End call"
                  className="h-12 w-12 rounded-full bg-[#E53935] hover:bg-[#F44336] text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
                >
                  <PhoneOff className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {callState === 'connected' && (
          <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden bg-[#0B1014]">
            {callMode === 'group' ? (
              <div
                className="relative flex-1 min-h-0 bg-[#0B1014] p-3 sm:p-4 pb-28 overflow-y-auto flex flex-col gap-3"
                style={callType === 'voice' ? { backgroundImage: AUDIO_CALL_PATTERN_SVG } : undefined}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap px-1 pt-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#181C22]/90 border border-white/10 px-3 py-1.5 text-xs font-bold text-white">
                      <Users className="h-3.5 w-3.5 text-[#174F4B]" />
                      <span className="truncate max-w-[180px] sm:max-w-[240px]">
                        {groupRoom?.title || 'Group Call'}
                      </span>
                    </span>
                    <span
                      data-testid="group-participant-count"
                      className="rounded-full bg-[#174F4B]/20 border border-[#174F4B]/40 px-2.5 py-1 text-[11px] font-bold text-[#F0B2B8]"
                    >
                      {joinedGroupCount} joined
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="bg-[#181C22]/90 px-3 py-1.5 rounded-full border border-white/10 flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-xs font-mono font-semibold" data-testid="call-duration">
                        {formatTimer(callDuration)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={openAddParticipantDrawer}
                      data-testid="call-add-participant-btn"
                      title="Add participant"
                      aria-label="Add participant"
                      className="h-9 w-9 rounded-full bg-[#1C2229] hover:bg-[#272F38] border border-white/10 flex items-center justify-center text-white transition cursor-pointer"
                    >
                      <UserPlus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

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
                  <div
                    data-testid="group-local-tile"
                    className="relative rounded-2xl overflow-hidden bg-[#14171C] border border-[#174F4B]/60 flex items-center justify-center min-h-[160px] sm:min-h-[210px]"
                  >
                    <video
                      ref={localVideoRef}
                      data-testid="local-video"
                      data-facing-mode={facingMode}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${
                        shouldMirrorLocalPreview ? '-scale-x-100' : ''
                      } ${callType === 'video' && !isVideoDisabled ? '' : 'hidden'}`}
                    />
                    {(callType !== 'video' || isVideoDisabled) && (
                      <div className="flex flex-col items-center justify-center gap-2 p-4">
                        <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full overflow-hidden border-2 border-[#174F4B] bg-[#2E3036]">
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
                      <span className="px-2.5 py-1 rounded-lg bg-black/70 text-[11px] font-semibold text-white">
                        You {isGroupHost ? '(Host)' : ''}
                      </span>
                      <div className="flex items-center gap-1">
                        {isMuted && (
                          <span
                            data-testid="call-muted-badge"
                            className="px-2 py-0.5 rounded-full bg-[#174F4B] text-white text-[10px] font-bold flex items-center gap-1"
                          >
                            <MicOff className="h-3 w-3" />
                            Muted
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {otherGroupParticipants.map((p) => (
                    <RemotePeerTile
                      key={p.userId}
                      participant={p}
                      stream={groupRemoteStreams.get(p.userId)}
                      streamTick={groupStreamTick}
                      callType={callType}
                      isSpeakerOn={isSpeakerOn}
                      sinkId={audioSinkId}
                    />
                  ))}
                </div>
              </div>
            ) : callType === 'video' ? (
              <div className="relative flex-1 min-h-0 bg-black overflow-hidden">
                <video
                  ref={remoteVideoRef}
                  data-testid="remote-video"
                  autoPlay
                  playsInline
                  onLoadedData={evaluateRemoteVideoAvailability}
                  onPlaying={evaluateRemoteVideoAvailability}
                  className={`w-full h-full object-cover transition-opacity duration-200 ${
                    hasRemoteVideo ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                {!hasRemoteVideo && (
                  <div
                    data-testid="remote-video-placeholder"
                    className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#0B1014]"
                    style={{ backgroundImage: AUDIO_CALL_PATTERN_SVG }}
                  >
                    <div className="h-32 w-32 sm:h-36 sm:w-36 rounded-full overflow-hidden border-[3px] border-white/20 bg-[#1C2229] shadow-2xl">
                      <img
                        src={remoteAvatarUrl}
                        alt={remoteUser?.name || 'Participant'}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="text-xs font-medium text-[#B0B7C0]">
                      {connectionState === 'connected' || connectionState === 'completed'
                        ? 'Waiting for remote camera...'
                        : 'Connecting video...'}
                    </span>
                  </div>
                )}

                <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/30 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

                <div className="absolute top-4 inset-x-4 z-10 flex items-start justify-between gap-3">
                  <div className="h-11 w-11 shrink-0" />
                  <div className="flex-1 min-w-0 flex flex-col items-center text-center">
                    <h3
                      className="text-lg sm:text-xl font-bold text-white drop-shadow truncate max-w-full"
                      data-testid="call-remote-name"
                    >
                      {remoteUser?.name}
                    </h3>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span
                        className="text-xs font-mono font-semibold text-white/90 drop-shadow"
                        data-testid="call-duration"
                      >
                        {connectionState === 'disconnected' ? 'Reconnecting...' : formatTimer(callDuration)}
                      </span>
                      <span className="text-[10px] font-semibold text-white/80 bg-black/45 px-2 py-0.5 rounded-full border border-white/10">
                        {audioOutputLabel}
                      </span>
                      {isMuted && (
                        <span
                          data-testid="call-muted-badge"
                          className="bg-[#174F4B]/95 px-2 py-0.5 rounded-full text-[10px] font-bold text-white inline-flex items-center gap-1"
                        >
                          <MicOff className="h-3 w-3" />
                          Muted
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={openAddParticipantDrawer}
                    data-testid="call-add-participant-btn"
                    title="Add participant"
                    aria-label="Add participant"
                    className="h-11 w-11 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 flex items-center justify-center text-white transition active:scale-95 cursor-pointer shrink-0"
                  >
                    <UserPlus className="h-5 w-5" />
                  </button>
                </div>

                <div className="absolute bottom-28 right-3.5 sm:right-4 z-10 w-24 h-36 sm:w-28 sm:h-40 rounded-2xl overflow-hidden border border-white/25 bg-[#16191F] shadow-2xl">
                  <video
                    ref={localVideoRef}
                    data-testid="local-video"
                    data-facing-mode={facingMode}
                    autoPlay
                    playsInline
                    muted
                    onLoadedData={() => setLocalCameraStatus('ready')}
                    className={`w-full h-full object-cover ${
                      shouldMirrorLocalPreview ? '-scale-x-100' : ''
                    } ${localCameraStatus === 'ready' && !isVideoDisabled ? '' : 'hidden'}`}
                  />
                  {isVideoDisabled ? (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-[#181B21] text-[10px] text-[#A5A8AE] gap-1.5">
                      <VideoOff className="h-5 w-5 text-[#174F4B]" />
                      <span>Camera Off</span>
                    </div>
                  ) : localCameraStatus === 'error' ? (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-[#181B21] text-[10px] text-amber-300 gap-1.5 px-2 text-center">
                      <AlertCircle className="h-5 w-5 text-[#174F4B]" />
                      <span>Camera Error</span>
                    </div>
                  ) : localCameraStatus !== 'ready' ? (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-[#181B21] text-[10px] text-[#C9CDD4] gap-2">
                      <div className="h-5 w-5 rounded-full border-2 border-white/25 border-t-white animate-spin" />
                      <span>Starting...</span>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div
                data-testid="audio-call-pattern-bg"
                className="relative flex-1 min-h-0 flex flex-col items-center justify-between px-5 pt-6 pb-32 overflow-hidden bg-[#0B1014]"
                style={{ backgroundImage: AUDIO_CALL_PATTERN_SVG }}
              >
                <div className="relative z-10 w-full flex items-start justify-between gap-2 pt-2">
                  <div className="h-11 w-11 shrink-0" />
                  <div className="flex-1 min-w-0 flex flex-col items-center text-center">
                    <h3
                      className="text-2xl font-bold tracking-tight text-white truncate max-w-full"
                      data-testid="call-remote-name"
                    >
                      {remoteUser?.name}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className="text-sm font-mono font-medium text-[#B0B7C0]"
                        data-testid="call-duration"
                      >
                        {connectionState === 'disconnected' ? 'Reconnecting...' : formatTimer(callDuration)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={openAddParticipantDrawer}
                    data-testid="call-add-participant-btn"
                    title="Add participant"
                    aria-label="Add participant"
                    className="h-11 w-11 rounded-full bg-[#1C2229]/90 hover:bg-[#272F38] border border-white/10 flex items-center justify-center text-white transition active:scale-95 cursor-pointer shrink-0"
                  >
                    <UserPlus className="h-5 w-5" />
                  </button>
                </div>

                <div className="relative z-10 flex flex-col items-center space-y-5">
                  <div className="relative">
                    <div className="absolute -inset-3 rounded-full border border-white/10 animate-pulse" />
                    <div className="h-44 w-44 sm:h-48 sm:w-48 rounded-full overflow-hidden border-[3px] border-white/15 bg-[#1C2229] flex items-center justify-center shadow-2xl">
                      <img
                        src={remoteAvatarUrl}
                        alt={remoteUser?.name || 'User'}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap justify-center">
                    {connectionState === 'disconnected' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-amber-300 bg-amber-500/15 px-3 py-1 rounded-full border border-amber-500/30">
                        <WifiOff className="h-3.5 w-3.5" />
                        <span>Reconnecting...</span>
                      </span>
                    ) : (
                      <span
                        data-testid="call-audio-route-badge"
                        className="inline-flex items-center gap-1.5 text-xs text-[#C9CDD4] bg-[#181E24]/85 px-3 py-1 rounded-full border border-white/10"
                      >
                        {/bluetooth|headset|headphone/i.test(audioOutputLabel) ? (
                          <Headphones className="h-3.5 w-3.5 text-emerald-400" />
                        ) : isSpeakerOn ? (
                          <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <VolumeX className="h-3.5 w-3.5 text-[#9BA3AE]" />
                        )}
                        <span>{audioOutputLabel}</span>
                      </span>
                    )}

                    {isMuted && (
                      <span
                        data-testid="call-muted-badge"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#174F4B]/30 border border-[#174F4B]/65 px-3 py-1 text-xs font-bold text-[#F0B2B8]"
                      >
                        <MicOff className="h-3.5 w-3.5" />
                        <span>Microphone Muted</span>
                      </span>
                    )}
                  </div>
                </div>

                {videoUpgradeState === 'requesting' && (
                  <div
                    data-testid="video-upgrade-requesting-banner"
                    className="relative z-20 w-full max-w-sm rounded-2xl bg-[#181C22]/95 border border-white/15 px-4 py-3 flex items-center justify-between gap-3 shadow-2xl"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-16 rounded-xl overflow-hidden bg-black border border-white/20 shrink-0">
                        <video
                          ref={localVideoRef}
                          data-testid="local-video"
                          data-facing-mode={facingMode}
                          autoPlay
                          playsInline
                          muted
                          className={`w-full h-full object-cover ${
                            shouldMirrorLocalPreview ? '-scale-x-100' : ''
                          }`}
                        />
                      </div>
                      <div className="text-left min-w-0">
                        <p className="text-xs font-bold text-white">Requesting video call...</p>
                        <p className="text-[11px] text-[#9BA3AE] truncate">
                          Waiting for {remoteUser?.name || 'participant'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={cancelVideoUpgrade}
                      data-testid="call-upgrade-cancel-btn"
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {videoUpgradeState === 'incoming' && (
                  <div
                    data-testid="video-upgrade-incoming-banner"
                    className="relative z-20 w-full max-w-sm rounded-2xl bg-[#181C22]/95 border border-emerald-500/40 px-4 py-3.5 shadow-2xl space-y-3"
                  >
                    <div className="flex items-center gap-2.5 text-left">
                      <div className="h-9 w-9 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                        <Video className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white">
                          {remoteUser?.name || 'Participant'} wants to switch to video
                        </p>
                        <p className="text-[11px] text-[#9BA3AE]">
                          Your audio call will stay connected.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={declineVideoUpgrade}
                        data-testid="call-upgrade-decline-btn"
                        className="flex-1 py-2 rounded-xl bg-[#2A3038] hover:bg-[#353C46] text-xs font-bold text-white transition cursor-pointer"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        onClick={acceptVideoUpgrade}
                        data-testid="call-upgrade-accept-btn"
                        className="flex-1 py-2 rounded-xl bg-[#25D366] hover:bg-[#2EE373] text-xs font-bold text-[#0B1014] transition cursor-pointer"
                      >
                        Switch to Video
                      </button>
                    </div>
                  </div>
                )}

                {videoUpgradeState === 'idle' && <div className="h-2" />}
              </div>
            )}

            <div className="absolute bottom-4 inset-x-0 z-20 px-3 flex flex-col items-center gap-2 pointer-events-none">
              {callMode === 'group' && isGroupHost && (
                <button
                  type="button"
                  onClick={() => leaveGroupCall(true)}
                  data-testid="group-end-all-btn"
                  title="End group call for everyone"
                  className="pointer-events-auto px-4 py-1.5 rounded-full bg-[#174F4B]/90 hover:bg-[#1F635D] border border-white/15 text-xs font-bold text-white shadow-lg transition cursor-pointer"
                >
                  End Call for Everyone
                </button>
              )}

              <div
                data-testid="call-controls-dock"
                className="pointer-events-auto inline-flex items-center justify-center gap-3 sm:gap-3.5 rounded-full bg-[#1B2026]/95 border border-white/15 px-4 py-3 shadow-2xl max-w-full"
              >
                <button
                  type="button"
                  onClick={() => setShowMoreMenu((prev) => !prev)}
                  data-testid="call-more-btn"
                  title="More options"
                  aria-label="More options"
                  className={`h-12 w-12 rounded-full flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0 ${
                    showMoreMenu
                      ? 'bg-white text-[#0B1014]'
                      : 'bg-[#2A3038] hover:bg-[#353C46] text-white'
                  }`}
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>

                {callType === 'video' ? (
                  <button
                    type="button"
                    onClick={toggleVideo}
                    data-testid="call-video-btn"
                    title={isVideoDisabled ? 'Turn camera on' : 'Turn camera off'}
                    aria-label={isVideoDisabled ? 'Turn camera on' : 'Turn camera off'}
                    className={`h-12 w-12 rounded-full flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0 ${
                      isVideoDisabled
                        ? 'bg-white text-[#174F4B] shadow-md'
                        : 'bg-[#2A3038] hover:bg-[#353C46] text-white'
                    }`}
                  >
                    {isVideoDisabled ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                  </button>
                ) : callMode === 'direct' ? (
                  <button
                    type="button"
                    onClick={requestVideoUpgrade}
                    disabled={videoUpgradeState !== 'idle'}
                    data-testid="call-upgrade-video-btn"
                    title="Switch to video call"
                    aria-label="Switch to video call"
                    className={`h-12 w-12 rounded-full flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0 disabled:opacity-60 ${
                      videoUpgradeState === 'requesting'
                        ? 'bg-white text-[#0B1014] shadow-md animate-pulse'
                        : 'bg-[#2A3038] hover:bg-[#353C46] text-white'
                    }`}
                  >
                    <Video className="h-5 w-5" />
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={toggleSpeaker}
                  data-testid="call-speaker-btn"
                  title={
                    isSpeakerOn
                      ? `Audio output: ${audioOutputLabel} (Speaker On)`
                      : `Audio output: ${audioOutputLabel} (Speaker Off)`
                  }
                  aria-label="Toggle speaker"
                  className={`h-12 w-12 rounded-full flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0 ${
                    isSpeakerOn
                      ? 'bg-white text-[#0B1014] shadow-md'
                      : 'bg-[#2A3038] hover:bg-[#353C46] text-white'
                  }`}
                >
                  {/bluetooth|headset|headphone/i.test(audioOutputLabel) ? (
                    <Headphones className="h-5 w-5" />
                  ) : isSpeakerOn ? (
                    <Volume2 className="h-5 w-5" />
                  ) : (
                    <VolumeX className="h-5 w-5" />
                  )}
                </button>

                {callType === 'video' && (
                  <button
                    type="button"
                    onClick={switchCamera}
                    disabled={isSwitchingCamera}
                    data-testid="call-switch-camera-btn"
                    title="Switch camera"
                    aria-label="Switch camera"
                    className="h-12 w-12 rounded-full bg-[#2A3038] hover:bg-[#353C46] text-white flex items-center justify-center transition active:scale-95 disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    <SwitchCamera className={`h-5 w-5 ${isSwitchingCamera ? 'animate-spin' : ''}`} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleMute}
                  data-testid="call-mute-btn"
                  title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                  aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                  className={`h-12 w-12 rounded-full flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0 ${
                    isMuted
                      ? 'bg-white text-[#174F4B] shadow-md'
                      : 'bg-[#2A3038] hover:bg-[#353C46] text-white'
                  }`}
                >
                  {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>

                <button
                  type="button"
                  onClick={endActiveCall}
                  data-testid="call-end-btn"
                  title={callMode === 'group' ? 'Leave group call' : 'End call'}
                  aria-label={callMode === 'group' ? 'Leave group call' : 'End call'}
                  className="h-12 w-12 rounded-full bg-[#E53935] hover:bg-[#F44336] text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer shrink-0"
                >
                  <PhoneOff className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {showMoreMenu && callState !== 'incoming' && (
          <div
            data-testid="call-more-popover"
            className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 w-64 rounded-2xl bg-[#181C22] border border-white/15 shadow-2xl p-2 space-y-1 text-left"
          >
            <button
              type="button"
              onClick={openAddParticipantDrawer}
              className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition cursor-pointer"
            >
              <UserPlus className="h-4 w-4 text-[#174F4B]" />
              <span>Add Accepted Friend</span>
            </button>
            {callMode === 'direct' && callState === 'connected' && callType === 'voice' && (
              <button
                type="button"
                disabled={videoUpgradeState !== 'idle'}
                onClick={() => {
                  setShowMoreMenu(false);
                  requestVideoUpgrade();
                }}
                className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition disabled:opacity-50 cursor-pointer"
              >
                <Video className="h-4 w-4 text-emerald-400" />
                <span>Switch to Video Call</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                toggleSpeaker();
                setShowMoreMenu(false);
              }}
              className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Headphones className="h-4 w-4 text-emerald-400" />
                <span>Audio Output</span>
              </span>
              <span className="text-[11px] text-[#9BA3AE] truncate max-w-[90px]">{audioOutputLabel}</span>
            </button>
            {callType === 'video' && (
              <button
                type="button"
                onClick={() => {
                  switchCamera();
                  setShowMoreMenu(false);
                }}
                className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition cursor-pointer"
              >
                <SwitchCamera className="h-4 w-4 text-[#C9CDD4]" />
                <span>Flip Front / Back Camera</span>
              </button>
            )}
            <div className="px-3 py-1.5 text-[10px] text-[#8A8D93] border-t border-white/10 flex items-center justify-between">
              <span>Connection</span>
              <span className="capitalize text-emerald-400 font-semibold">{connectionState}</span>
            </div>
          </div>
        )}

        {showAddParticipant && (
          <div
            data-testid="call-add-participant-drawer"
            className="absolute inset-0 z-40 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#14171C] border border-white/15 p-5 space-y-4 max-h-[78vh] flex flex-col shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-base font-bold text-white flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-[#174F4B]" />
                    <span>Add Participant</span>
                  </h4>
                  <p className="text-[11px] text-[#8A8D93]">
                    Invite accepted friends into this {callType === 'video' ? 'video' : 'audio'} call.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddParticipant(false)}
                  aria-label="Close add participant"
                  className="h-8 w-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#9BA3AE] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="relative">
                <Search className="h-4 w-4 text-[#8A8D93] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={friendSearchQuery}
                  onChange={(e) => setFriendSearchQuery(e.target.value)}
                  placeholder="Search accepted friends by name, username, or ID..."
                  data-testid="call-add-friend-search"
                  className="w-full rounded-xl border border-white/10 bg-[#0B1014] pl-9 pr-3 py-2 text-xs text-white placeholder-[#8A8D93] focus:border-[#174F4B] focus:outline-none"
                />
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {loadingFriendsForCall ? (
                  <div className="py-8 text-center text-xs text-[#8A8D93]">Loading accepted friends...</div>
                ) : filteredInvitableFriends.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#8A8D93]">
                    No other accepted friends available to add.
                  </div>
                ) : (
                  filteredInvitableFriends.map((friend) => (
                    <div
                      key={friend._id}
                      data-testid={`call-invite-friend-${friend._id}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0B1014] px-3 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-full overflow-hidden border border-white/10 bg-[#2E3036] shrink-0">
                          <img
                            src={getMediaUrl(friend.avatar) || getDefaultAvatar(friend.name)}
                            alt={friend.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{friend.name}</div>
                          <div className="text-[11px] text-[#8A8D93] truncate">
                            @{friend.username}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={invitingFriendId === friend._id}
                        onClick={() => handleInviteFriendToCall(friend)}
                        data-testid={`call-invite-btn-${friend._id}`}
                        className="px-3.5 py-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-bold text-white transition disabled:opacity-50 cursor-pointer shrink-0 flex items-center gap-1"
                      >
                        {invitingFriendId === friend._id ? (
                          <span>Adding...</span>
                        ) : (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Add</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
