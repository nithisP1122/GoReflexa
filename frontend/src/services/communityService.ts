import api from './api';

export interface CommunityMemberItem {
  _id: string;
  user: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  role: 'creator' | 'admin' | 'moderator' | 'member';
  canPostAnnouncements: boolean;
  isMuted: boolean;
  joinedAt: string;
}

export interface CommunityJoinRequest {
  _id: string;
  user: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
}

export interface Community {
  _id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  avatar?: string;
  coverImage?: string;
  creator: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  isPublic?: boolean;
  isPrivate: boolean;
  allowMemberDiscussions?: boolean;
  moderatorCanAnnounce?: boolean;
  requireApproval?: boolean;
  huddleCode?: string;
  inviteCode?: string;
  inviteExpiresAt?: string;
  membersCount: number;
  postsCount: number;
  rules?: string[];
  tags?: string[];
  isMember?: boolean;
  membershipStatus?: 'active' | 'pending' | 'none';
  myRole?: 'creator' | 'admin' | 'moderator' | 'member';
  canPostAnnouncements?: boolean;
  isMuted?: boolean;
  unreadDiscussionsCount?: number;
  unreadAnnouncementsCount?: number;
  createdAt: string;
}

export interface CommunityPostReaction {
  _id?: string;
  emoji: string;
  user: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
}

export interface CommunityPost {
  _id: string;
  community: string;
  author: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  title?: string;
  content: string;
  groupType: 'announcement' | 'discussion';
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'document' | 'none';
  fileName?: string;
  fileSize?: number;
  replyTo?: {
    _id: string;
    content: string;
    author: {
      _id: string;
      name: string;
      username: string;
      avatar?: string;
    };
  } | null;
  reactions: CommunityPostReaction[];
  likesCount?: number;
  commentsCount?: number;
  isPinned: boolean;
  pinnedAt?: string;
  pinnedBy?: {
    _id: string;
    name: string;
    username: string;
  };
  isEdited?: boolean;
  isDeleted?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CommunityEvent {
  _id: string;
  community: string;
  title: string;
  description: string;
  type: 'challenge' | 'meetup' | 'habit_sprint';
  startDate: string;
  endDate: string;
  participants: Array<{
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  }>;
  targetHabit?: string;
}

export const communityService = {
  getCommunities: async (
    category?: string,
    search?: string,
    page = 1,
    limit = 12,
    tab?: 'my' | 'other' | 'all'
  ) => {
    let url = `/communities?page=${page}&limit=${limit}`;
    if (category) url += `&category=${encodeURIComponent(category)}`;
    if (search) url += `&search=${encodeURIComponent(search)}`;
    if (tab) url += `&tab=${encodeURIComponent(tab)}`;
    const res = await api.get(url);
    return res.data;
  },

  getCommunityBySlug: async (slug: string) => {
    const res = await api.get(`/communities/${slug}`);
    return res.data;
  },

  searchByCode: async (code: string) => {
    const res = await api.get(`/communities/search-by-code?code=${encodeURIComponent(code)}`);
    return res.data;
  },

  getCommunityByInviteCode: async (inviteCode: string) => {
    const res = await api.get(`/communities/invite/${inviteCode}`);
    return res.data;
  },

  joinCommunityViaInvite: async (inviteCode: string) => {
    const res = await api.post(`/communities/invite/${encodeURIComponent(inviteCode.trim())}/join`);
    return res.data;
  },

  joinByCode: async (inviteCode: string) => {
    const res = await api.post('/communities/join-by-code', { inviteCode: inviteCode.trim() });
    return res.data;
  },

  createCommunity: async (formData: FormData) => {
    const res = await api.post('/communities', formData);
    return res.data;
  },

  updateCommunity: async (id: string, formData: FormData) => {
    const res = await api.put(`/communities/${id}`, formData);
    return res.data;
  },

  joinCommunity: async (id: string, inviteCode?: string) => {
    const res = await api.post(`/communities/${id}/join`, inviteCode ? { inviteCode } : {});
    return res.data;
  },

  leaveCommunity: async (id: string) => {
    const res = await api.post(`/communities/${id}/leave`);
    return res.data;
  },

  revokeInviteLink: async (id: string, options?: { expiresInHours?: number; maxUses?: number | null }) => {
    const res = await api.post(`/communities/${id}/invite-link/regenerate`, options || {});
    return res.data;
  },

  inviteFriends: async (id: string, friendUserIds: string[]) => {
    const res = await api.post(`/communities/${id}/invite-friends`, { friendUserIds });
    return res.data;
  },

  toggleCommunityNotifications: async (id: string, isMuted?: boolean) => {
    const res = await api.patch(`/communities/${id}/notifications`, { isMuted });
    return res.data;
  },

  getCommunityPosts: async (
    id: string,
    params?: {
      groupType?: 'announcement' | 'discussion';
      page?: number;
      limit?: number;
      search?: string;
    }
  ) => {
    const query = new URLSearchParams();
    if (params?.groupType) query.append('groupType', params.groupType);
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.search) query.append('search', params.search);
    const res = await api.get(`/communities/${id}/posts?${query.toString()}`);
    return res.data;
  },

  createCommunityPost: async (id: string, formData: FormData) => {
    const res = await api.post(`/communities/${id}/posts`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  editCommunityPost: async (id: string, postId: string, content: string) => {
    const res = await api.put(`/communities/${id}/posts/${postId}`, { content });
    return res.data;
  },

  deleteCommunityPost: async (id: string, postId: string) => {
    const res = await api.delete(`/communities/${id}/posts/${postId}`);
    return res.data;
  },

  toggleReactCommunityPost: async (id: string, postId: string, emoji: string) => {
    const res = await api.post(`/communities/${id}/posts/${postId}/react`, { emoji });
    return res.data;
  },

  togglePinCommunityPost: async (id: string, postId: string) => {
    const res = await api.post(`/communities/${id}/posts/${postId}/pin`);
    return res.data;
  },

  toggleLikeCommunityPost: async (communityId: string, postId: string) => {
    const res = await api.post(`/communities/${communityId}/posts/${postId}/like`);
    return res.data;
  },

  broadcastTyping: async (id: string, isTyping: boolean, groupType: string = 'discussion') => {
    const res = await api.post(`/communities/${id}/typing`, { isTyping, groupType });
    return res.data;
  },

  markMessagesRead: async (id: string, groupType: string = 'discussion') => {
    const res = await api.post(`/communities/${id}/read`, { groupType });
    return res.data;
  },

  getCommunityMembers: async (id: string) => {
    const res = await api.get(`/communities/${id}/members`);
    return res.data;
  },

  updateMemberRole: async (id: string, memberUserId: string, role: 'moderator' | 'member') => {
    const res = await api.patch(`/communities/${id}/members/${memberUserId}/role`, { role });
    return res.data;
  },

  updateMemberPermissions: async (
    id: string,
    memberUserId: string,
    permissions: { canPostAnnouncements: boolean }
  ) => {
    const res = await api.patch(`/communities/${id}/members/${memberUserId}/permissions`, permissions);
    return res.data;
  },

  removeMember: async (id: string, memberUserId: string) => {
    const res = await api.delete(`/communities/${id}/members/${memberUserId}`);
    return res.data;
  },

  approveJoinRequest: async (id: string, requestId: string) => {
    const res = await api.post(`/communities/${id}/join-requests/${requestId}/approve`);
    return res.data;
  },

  rejectJoinRequest: async (id: string, requestId: string) => {
    const res = await api.post(`/communities/${id}/join-requests/${requestId}/reject`);
    return res.data;
  },

  // Legacy compatibility
  getCommunityEvents: async (id: string) => {
    const res = await api.get(`/communities/${id}/events`);
    return res.data;
  },

  createCommunityEvent: async (id: string, data: Partial<CommunityEvent>) => {
    const res = await api.post(`/communities/${id}/events`, data);
    return res.data;
  },

  joinCommunityEvent: async (eventId: string) => {
    const res = await api.post(`/communities/events/${eventId}/join`);
    return res.data;
  },
};
