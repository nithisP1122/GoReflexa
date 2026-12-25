import api from './api';

export interface StoryViewer {
  user: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  viewedAt: string;
}

export interface StoryReaction {
  user: {
    _id: string;
    name: string;
    username: string;
  };
  emoji: string;
  createdAt: string;
}

export interface StoryItem {
  _id: string;
  user: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
  privacy: 'public' | 'friends';
  hasViewed?: boolean;
  isExpired?: boolean;
  viewersCount?: number;
  reactionsCount?: number;
  expiresAt: string;
  createdAt: string;
}

export interface StoryGroup {
  user: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  stories: StoryItem[];
  hasUnviewed: boolean;
}

export interface UserStreak {
  _id: string;
  partner: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  streakCount: number;
  hoursRemaining: number;
  isExpiringSoon: boolean;
  status: 'active' | 'warning' | 'broken';
}

export const storyService = {
  getActiveStories: async () => {
    const res = await api.get('/stories/active');
    return res.data;
  },

  getMyStories: async () => {
    const res = await api.get('/stories/mine');
    return res.data;
  },

  createStory: async (formData: FormData) => {
    const res = await api.post('/stories', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  viewStory: async (id: string) => {
    const res = await api.post(`/stories/${id}/view`);
    return res.data;
  },

  getStoryViewers: async (id: string) => {
    const res = await api.get(`/stories/${id}/viewers`);
    return res.data;
  },

  reactToStory: async (id: string, emoji: string) => {
    const res = await api.post(`/stories/${id}/react`, { emoji });
    return res.data;
  },

  deleteStory: async (id: string) => {
    const res = await api.delete(`/stories/${id}`);
    return res.data;
  },

  getUserStreaks: async () => {
    const res = await api.get('/stories/streaks');
    return res.data;
  },
};
