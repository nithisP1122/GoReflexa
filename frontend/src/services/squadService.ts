import api from './api';
import { SquadMember } from '../types';

export type SquadEmblem =
  | 'shield-fire'
  | 'falcon'
  | 'phoenix'
  | 'wolf'
  | 'crown'
  | 'star'
  | 'sword'
  | 'dragon';

export interface SquadMemberUser {
  _id: string;
  name: string;
  username: string;
  avatar?: string;
  headline?: string;
  honorPoints?: number;
  xp?: number;
}

export interface SquadMemberItem {
  user: SquadMemberUser;
  role: 'leader' | 'co-leader' | 'member';
  joinedAt: string;
}

export interface SquadActivityItem {
  user: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  action: string;
  timestamp: string;
}

export interface SquadData {
  _id: string;
  name: string;
  tag: string;
  emblem: SquadEmblem;
  banner: string;
  description: string;
  motto: string;
  leader: SquadMemberUser;
  members: SquadMemberItem[];
  joinCode: string;
  isPrivate: boolean;
  stats: {
    level: number;
    xp: number;
    totalHabitsCompleted: number;
    activeStreak: number;
    honorPoints: number;
  };
  activity: SquadActivityItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SquadmateDetail {
  _id: string;
  name: string;
  username: string;
  avatar?: string;
  headline?: string;
  honorPoints: number;
  xp: number;
  role: 'leader' | 'co-leader' | 'member';
  joinedAt: string;
  isSelf: boolean;
  isFriend: boolean;
  currentStreak: number;
}

export interface SquadListResponse {
  followers?: SquadMember[];
  following?: SquadMember[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const squadService = {
  // --- Game-Inspired Squad Team Hub ---

  async getMySquad(): Promise<{ isMember: boolean; squad: SquadData | null }> {
    const res = await api.get('/squad/my');
    return res.data.data;
  },

  async createSquad(data: {
    name: string;
    tag: string;
    description?: string;
    emblem?: SquadEmblem;
    banner?: string;
    motto?: string;
  }): Promise<{ isMember: boolean; squad: SquadData }> {
    const res = await api.post('/squad', data);
    return res.data.data;
  },

  async joinSquad(joinCode: string): Promise<{ isMember: boolean; squad: SquadData }> {
    const res = await api.post('/squad/join', { joinCode });
    return res.data.data;
  },

  async leaveSquad(): Promise<{ isMember: boolean; squad: null }> {
    const res = await api.post('/squad/leave');
    return res.data.data;
  },

  async inviteSquadmate(friendId: string): Promise<{ joinCode: string }> {
    const res = await api.post('/squad/invite', { friendId });
    return res.data.data;
  },

  async getSquadmates(): Promise<{
    isMember: boolean;
    squadName?: string;
    squadTag?: string;
    squadmates: SquadmateDetail[];
  }> {
    const res = await api.get('/squad/squadmates');
    return res.data.data;
  },

  async getSquadByCode(code: string): Promise<{ squad: Partial<SquadData> }> {
    const res = await api.get(`/squad/code/${code}`);
    return res.data.data;
  },

  // --- Follow / Legacy Compatibility ---

  async followUser(userId: string): Promise<any> {
    const res = await api.post(`/squad/follow/${userId}`);
    return res.data.data;
  },

  async unfollowUser(userId: string): Promise<any> {
    const res = await api.delete(`/squad/unfollow/${userId}`);
    return res.data.data;
  },

  async removeFollower(userId: string): Promise<any> {
    const res = await api.delete(`/squad/remove-follower/${userId}`);
    return res.data.data;
  },

  async getFollowers(userId: string, page = 1, search = ''): Promise<SquadListResponse> {
    const res = await api.get(`/squad/${userId}/followers`, {
      params: { page, search },
    });
    return res.data.data;
  },

  async getFollowing(userId: string, page = 1, search = ''): Promise<SquadListResponse> {
    const res = await api.get(`/squad/${userId}/following`, {
      params: { page, search },
    });
    return res.data.data;
  },
};
