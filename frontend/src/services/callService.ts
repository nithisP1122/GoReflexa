import api from './api';
import { CallLogItem } from '../types';

export interface IceConfigResponse {
  iceServers: RTCIceServer[];
  iceCandidatePoolSize?: number;
}

export interface GroupCallParticipant {
  userId: string;
  name: string;
  username: string;
  avatar?: string;
  status: 'invited' | 'joined' | 'left' | 'declined';
  isMuted: boolean;
  isVideoOff: boolean;
  joinedAt?: string | null;
  leftAt?: string | null;
}

export interface GroupCallRoom {
  roomId: string;
  title: string;
  callType: 'voice' | 'video';
  status?: 'active' | 'ended';
  communityId?: string | null;
  host?: { _id: string; name: string; username?: string; avatar?: string } | null;
  hostId?: string;
  participants: GroupCallParticipant[];
  startedAt?: string;
}

export const callService = {
  async getIceConfig(): Promise<IceConfigResponse> {
    try {
      const res = await api.get('/calls/ice-config', {
        headers: { 'x-skip-cache': 'true' },
      });
      return res.data.data;
    } catch {
      return {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
        ],
        iceCandidatePoolSize: 4,
      };
    }
  },

  async getIncomingCalls(): Promise<{ incomingCall: any | null }> {
    const res = await api.get('/calls/incoming', {
      headers: { 'x-skip-cache': 'true' },
    });
    return res.data.data;
  },

  async getIncomingSync(): Promise<{ incomingCall: any | null; groupCalls: GroupCallRoom[] }> {
    try {
      const res = await api.get('/calls/incoming-sync', {
        headers: { 'x-skip-cache': 'true' },
      });
      return {
        incomingCall: res.data?.data?.incomingCall || null,
        groupCalls: Array.isArray(res.data?.data?.groupCalls) ? res.data.data.groupCalls : [],
      };
    } catch (err: any) {
      // Backward-compatible fallback if talking to an older backend without /incoming-sync
      if (err?.response?.status === 404) {
        const [directRes, groupRes] = await Promise.all([
          this.getIncomingCalls().catch(() => ({ incomingCall: null })),
          this.getActiveGroupCalls().catch(() => ({ groupCalls: [] })),
        ]);
        return {
          incomingCall: directRes?.incomingCall || null,
          groupCalls: groupRes?.groupCalls || [],
        };
      }
      throw err;
    }
  },

  async initiateCall(
    receiverId: string,
    callType: 'voice' | 'video',
    offer: RTCSessionDescriptionInit
  ): Promise<{ callId: string; isReceiverOnline: boolean; isBusy?: boolean; status?: string }> {
    const res = await api.post('/calls/initiate', {
      receiverId,
      callType,
      offer,
    });
    return res.data.data;
  },

  async acceptCall(
    callId: string,
    answer: RTCSessionDescriptionInit
  ): Promise<{ callId: string; status: string; remoteCandidates?: RTCIceCandidateInit[] }> {
    const res = await api.post('/calls/accept', {
      callId,
      answer,
    });
    return res.data.data;
  },

  async rejectCall(
    callId: string,
    reason: 'declined' | 'busy' | 'failed' = 'declined'
  ): Promise<any> {
    const res = await api.post('/calls/reject', {
      callId,
      reason,
    });
    return res.data;
  },

  async endCall(callId: string, duration?: number, reason?: string): Promise<any> {
    const res = await api.post('/calls/end', {
      callId,
      duration,
      reason,
    });
    return res.data;
  },

  async sendIceCandidate(
    callId: string,
    targetUserId: string,
    candidate: RTCIceCandidate | RTCIceCandidateInit
  ): Promise<any> {
    const payload =
      typeof (candidate as RTCIceCandidate).toJSON === 'function'
        ? (candidate as RTCIceCandidate).toJSON()
        : candidate;
    const res = await api.post('/calls/ice-candidate', {
      callId,
      targetUserId,
      candidate: payload,
    });
    return res.data;
  },

  async renegotiateCall(
    callId: string,
    payload: {
      offer?: RTCSessionDescriptionInit;
      answer?: RTCSessionDescriptionInit;
      kind?:
        | 'renegotiate'
        | 'video_upgrade_request'
        | 'video_upgrade_accept'
        | 'video_upgrade_decline'
        | 'video_upgrade_cancel';
    }
  ): Promise<any> {
    const res = await api.post('/calls/renegotiate', {
      callId,
      ...payload,
    });
    return res.data;
  },

  async getCallState(callId: string): Promise<any> {
    const res = await api.get(`/calls/${callId}`, {
      headers: { 'x-skip-cache': 'true' },
    });
    return res.data.data;
  },

  async getCallHistory(
    page = 1,
    limit = 20,
    options?: {
      peerId?: string;
      callType?: 'voice' | 'video';
      status?: string;
      direction?: 'incoming' | 'outgoing';
    }
  ): Promise<{
    calls: CallLogItem[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const params: Record<string, any> = { page, limit };
    if (options?.peerId) params.peerId = options.peerId;
    if (options?.callType) params.callType = options.callType;
    if (options?.status) params.status = options.status;
    if (options?.direction) params.direction = options.direction;

    const res = await api.get('/calls/history', {
      params,
      headers: { 'x-skip-cache': 'true' },
    });
    return res.data.data;
  },

  // --- Multi-Participant Group Audio/Video Calls ---

  async startGroupCall(params: {
    participantIds?: string[];
    communityId?: string;
    callType: 'voice' | 'video';
    title?: string;
  }): Promise<GroupCallRoom> {
    const res = await api.post('/calls/group/start', params);
    return res.data.data;
  },

  async getActiveGroupCalls(): Promise<{ groupCalls: GroupCallRoom[] }> {
    const res = await api.get('/calls/group/active', {
      headers: { 'x-skip-cache': 'true' },
    });
    return res.data.data;
  },

  async joinGroupCall(roomId: string): Promise<GroupCallRoom & { serverTime?: string }> {
    const res = await api.post(`/calls/group/${roomId}/join`);
    return res.data.data;
  },

  async declineGroupCall(roomId: string): Promise<any> {
    const res = await api.post(`/calls/group/${roomId}/decline`);
    return res.data;
  },

  async sendGroupCallSignal(
    roomId: string,
    targetUserId: string,
    type: 'offer' | 'answer' | 'ice',
    payload: any
  ): Promise<any> {
    const cleanPayload =
      type === 'ice' && payload && typeof payload.toJSON === 'function' ? payload.toJSON() : payload;
    const res = await api.post(`/calls/group/${roomId}/signal`, {
      targetUserId,
      type,
      payload: cleanPayload,
    });
    return res.data;
  },

  async getGroupCallState(
    roomId: string,
    since?: string
  ): Promise<GroupCallRoom & { signals: any[]; serverTime: string }> {
    const res = await api.get(`/calls/group/${roomId}/state`, {
      params: since ? { since } : undefined,
      headers: { 'x-skip-cache': 'true' },
    });
    return res.data.data;
  },

  async updateGroupCallMediaState(
    roomId: string,
    state: { isMuted?: boolean; isVideoOff?: boolean }
  ): Promise<any> {
    const res = await api.patch(`/calls/group/${roomId}/media-state`, state);
    return res.data.data;
  },

  async leaveGroupCall(roomId: string, endForAll = false): Promise<any> {
    const res = await api.post(`/calls/group/${roomId}/leave`, { endForAll });
    return res.data.data;
  },

  async inviteToGroupCall(roomId: string, targetUserId: string): Promise<{ roomId: string; participants: GroupCallParticipant[] }> {
    const res = await api.post(`/calls/group/${roomId}/invite`, { targetUserId });
    return res.data.data;
  },
};
