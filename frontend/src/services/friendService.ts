import api from './api';

export interface UserSearchResult {
  _id: string;
  name?: string;
  username: string;
  displayId?: string;
  avatar?: string;
  isSelf?: boolean;
  squadmatesCount: number;
  relationship: 'self' | 'none' | 'pending_sent' | 'pending_received' | 'friends';
  requestId?: string | null;
}

export interface ReceivedFriendRequest {
  _id: string;
  sender: {
    _id: string;
    name?: string;
    username: string;
    displayId?: string;
    avatar?: string;
    squadmatesCount: number;
  };
  createdAt: string;
}

export interface SentFriendRequest {
  _id: string;
  receiver: {
    _id: string;
    name?: string;
    username: string;
    displayId?: string;
    avatar?: string;
  };
  status: string;
  createdAt: string;
}

export interface FriendItem {
  _id: string;
  name?: string;
  username: string;
  displayId?: string;
  avatar?: string;
  squadmatesCount: number;
  friendshipId: string;
  friendsSince: string;
}

export interface SuggestedUser {
  _id: string;
  name?: string;
  username: string;
  displayId?: string;
  avatar?: string;
  headline?: string;
  honorPoints?: number;
}

export const friendService = {
  // Search users by name, username, or unique User ID
  searchUsers: async (query?: string): Promise<{ success: boolean; data: UserSearchResult[] }> => {
    const res = await api.get('/friends/search', {
      params: query ? { q: query } : undefined,
    });
    return res.data;
  },

  // Send a friend request
  sendFriendRequest: async (receiverId: string): Promise<{ success: boolean; message: string; data?: any }> => {
    const res = await api.post('/friends/requests', { receiverId });
    return res.data;
  },

  // Get received pending requests
  getReceivedRequests: async (): Promise<{ success: boolean; data: ReceivedFriendRequest[] }> => {
    const res = await api.get('/friends/requests/received');
    return res.data;
  },

  // Get sent pending requests
  getSentRequests: async (): Promise<{ success: boolean; data: SentFriendRequest[] }> => {
    const res = await api.get('/friends/requests/sent');
    return res.data;
  },

  // Accept a received friend request
  acceptFriendRequest: async (requestId: string): Promise<{ success: boolean; message: string; data?: any }> => {
    const res = await api.patch(`/friends/requests/${requestId}/accept`);
    return res.data;
  },

  // Reject a received friend request
  rejectFriendRequest: async (requestId: string): Promise<{ success: boolean; message: string }> => {
    const res = await api.patch(`/friends/requests/${requestId}/reject`);
    return res.data;
  },

  // Cancel a sent friend request or remove friend
  deleteFriendRequest: async (requestId: string): Promise<{ success: boolean; message: string }> => {
    const res = await api.delete(`/friends/requests/${requestId}`);
    return res.data;
  },

  // Get all accepted friends
  getFriends: async (): Promise<{ success: boolean; data: FriendItem[] }> => {
    const res = await api.get('/friends');
    return res.data;
  },

  // Get suggested users (non-friends)
  getSuggestions: async (limit = 12): Promise<{ success: boolean; data: SuggestedUser[] }> => {
    const res = await api.get('/friends/suggestions', { params: { limit } });
    return res.data;
  },
};
