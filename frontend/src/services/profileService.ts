import api from './api';
import { ProfileUser, SocialStats, PrivacySettings, StreakSummary } from '../types';

export interface MyProfileResponse {
  user: ProfileUser;
  stats: SocialStats;
  streakSummary?: StreakSummary;
  isOnline: boolean;
}

export interface UserProfileResponse {
  profile: ProfileUser & {
    relationship: {
      isSelf: boolean;
      isFollowing: boolean;
      isFollower: boolean;
      friendshipStatus: 'none' | 'pending_sent' | 'pending_received' | 'friends';
      canMessage: boolean;
      canSendFriendRequest: boolean;
      isBlocked: boolean;
    };
    stats: SocialStats;
    isOnline: boolean;
  };
}

export const profileService = {
  async getMyProfile(): Promise<MyProfileResponse> {
    const res = await api.get('/profile/me');
    return res.data?.data || res.data;
  },

  async getUserProfile(username: string): Promise<UserProfileResponse> {
    const res = await api.get(`/profile/${username}`);
    return res.data.data;
  },

  async checkUsername(username: string): Promise<{
    available: boolean;
    normalized: string;
    isCurrent?: boolean;
    reason?: string;
  }> {
    const res = await api.get('/profile/check-username', {
      params: { username },
      headers: { 'x-skip-cache': 'true' },
    });
    return res.data.data;
  },

  async updateProfile(data: any): Promise<any> {
    const res = await api.put('/profile', data);
    return res.data.data;
  },

  async updateAbout(data: any): Promise<any> {
    const res = await api.put('/profile/about', data);
    return res.data.data;
  },

  async addEducation(data: any): Promise<any> {
    const res = await api.post('/profile/education', data);
    return res.data.data;
  },

  async updateEducation(eduId: string, data: any): Promise<any> {
    const res = await api.put(`/profile/education/${eduId}`, data);
    return res.data.data;
  },

  async deleteEducation(eduId: string): Promise<any> {
    const res = await api.delete(`/profile/education/${eduId}`);
    return res.data.data;
  },

  async updateInterests(data: any): Promise<any> {
    const res = await api.put('/profile/interests', data);
    return res.data.data;
  },

  async updatePrivacySettings(settings: Partial<PrivacySettings>): Promise<any> {
    const res = await api.put('/profile/privacy', settings);
    return res.data.data;
  },

  async uploadAvatar(file: File): Promise<string> {
    const formData = new FormData();
    formData.append('avatar', file);
    const res = await api.post('/profile/upload-avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data.avatar;
  },

  async uploadCover(file: File): Promise<string> {
    const formData = new FormData();
    formData.append('cover', file);
    const res = await api.post('/profile/upload-cover', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data.coverImage;
  },

  async blockUser(userId: string): Promise<any> {
    const res = await api.post(`/profile/block/${userId}`);
    return res.data;
  },

  async unblockUser(userId: string): Promise<any> {
    const res = await api.delete(`/profile/block/${userId}`);
    return res.data;
  },

  async getBlockedUsers(): Promise<Array<{ _id: string; name: string; username: string; avatar?: string }>> {
    const res = await api.get('/profile/blocked-users');
    return res.data?.data?.blockedUsers || [];
  },

  async getSettingsBundle(): Promise<any> {
    const res = await api.get('/users/settings-bundle');
    return res.data?.data;
  },

  async updatePreferences(payload: Record<string, any>): Promise<any> {
    const res = await api.put('/users/preferences', payload);
    return res.data?.data;
  },

  async exportMyData(): Promise<Blob> {
    const res = await api.get('/users/export-data', { responseType: 'blob' });
    return res.data;
  },

  async deleteAccount(password: string, confirmationText: string): Promise<any> {
    const res = await api.delete('/users/account', {
      data: { password, confirmationText },
    });
    return res.data;
  },
};
