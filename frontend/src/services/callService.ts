import api from './api';
import { CallLogItem } from '../types';

export interface IceConfigResponse {
  iceServers: RTCIceServer[];
  iceCandidatePoolSize?: number;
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
    payload: { offer?: RTCSessionDescriptionInit; answer?: RTCSessionDescriptionInit }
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
    limit = 20
  ): Promise<{
    calls: CallLogItem[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const res = await api.get('/calls/history', {
      params: { page, limit },
    });
    return res.data.data;
  },
};
