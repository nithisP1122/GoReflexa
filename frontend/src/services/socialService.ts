import api from './api';

export interface PostMedia {
  url: string;
  type: 'image' | 'video' | 'audio';
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  trimStartSec?: number;
  trimEndSec?: number;
}

export interface TaggedPostUser {
  _id: string;
  name: string;
  username: string;
  avatar?: string;
}

export interface Post {
  _id: string;
  postType?: 'photo' | 'video' | 'note' | 'voice' | 'live';
  user: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
    headline?: string;
  };
  caption: string;
  media: PostMedia[];
  hashtags: string[];
  taggedUsers?: TaggedPostUser[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  habitRef?: {
    _id: string;
    name: string;
    category: string;
    currentStreak: number;
  } | null;
  location?: string;
  visibility?: 'friends' | 'private' | 'custom';
  customAudience?: string[];
  scheduledAt?: string | null;
  status?: 'published' | 'scheduled';
  isPublic: boolean;
  isLiked?: boolean;
  isSaved?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FeedNoteItem {
  _id: string;
  user: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  text: string;
  mood?: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PostComment {
  _id: string;
  post: string;
  user: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  text: string;
  replyTo?: any;
  likesCount: number;
  createdAt: string;
}

export interface FeedQueryOptions {
  page?: number;
  limit?: number;
  tab?: 'foryou' | 'friends' | 'public' | 'myposts' | string;
  tag?: string;
  cursor?: string | null;
  signal?: AbortSignal;
}

export const socialService = {
  getFeed: async (
    pageOrOpts: number | FeedQueryOptions = 1,
    limitArg = 10,
    tabArg: 'foryou' | 'friends' | 'public' | 'myposts' | string = 'friends',
    tagArg?: string
  ) => {
    const opts: FeedQueryOptions =
      typeof pageOrOpts === 'object' && pageOrOpts !== null
        ? pageOrOpts
        : { page: pageOrOpts, limit: limitArg, tab: tabArg, tag: tagArg };

    const limit = opts.limit ?? 10;
    const tab = opts.tab ?? 'friends';
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    params.set('tab', String(tab));
    if (opts.cursor) {
      params.set('cursor', opts.cursor);
    } else if (opts.page) {
      params.set('page', String(opts.page));
    }
    if (opts.tag) {
      params.set('tag', opts.tag);
    }

    const res = await api.get(`/social/feed?${params.toString()}`, {
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    return res.data;
  },

  getPostById: async (id: string) => {
    const res = await api.get(`/social/posts/${id}`);
    return res.data;
  },

  createPost: async (formData: FormData) => {
    const res = await api.post('/social/posts', formData);
    return res.data;
  },

  updatePost: async (
    id: string,
    data: { caption?: string; location?: string; visibility?: 'friends' | 'private'; isPublic?: boolean }
  ) => {
    const res = await api.put(`/social/posts/${id}`, data);
    return res.data;
  },

  deletePost: async (id: string) => {
    const res = await api.delete(`/social/posts/${id}`);
    return res.data;
  },

  toggleLikePost: async (id: string) => {
    const res = await api.post(`/social/posts/${id}/like`);
    return res.data;
  },

  addComment: async (postId: string, text: string, replyTo?: string) => {
    const res = await api.post(`/social/posts/${postId}/comments`, { text, replyTo });
    return res.data;
  },

  updateComment: async (postId: string, commentId: string, text: string) => {
    const res = await api.put(`/social/posts/${postId}/comments/${commentId}`, { text });
    return res.data;
  },

  deleteComment: async (postId: string, commentId: string) => {
    const res = await api.delete(`/social/posts/${postId}/comments/${commentId}`);
    return res.data;
  },

  getComments: async (postId: string, page = 1, limit = 20) => {
    const res = await api.get(`/social/posts/${postId}/comments?page=${page}&limit=${limit}`);
    return res.data;
  },

  toggleSavePost: async (id: string) => {
    const res = await api.post(`/social/posts/${id}/save`);
    return res.data;
  },

  getSavedPosts: async (page = 1, limit = 15) => {
    const res = await api.get(`/social/saved?page=${page}&limit=${limit}`);
    return res.data;
  },

  getUserPosts: async (userId: string) => {
    const res = await api.get(`/social/user/${userId}/posts`);
    return res.data;
  },

  reportContent: async (data: { targetType: string; targetId: string; reason: string; description?: string }) => {
    const res = await api.post('/social/report', data);
    return res.data;
  },

  // Social Feed Notes (24h friends-only short notes)
  getNotes: async (): Promise<{ success: boolean; data: { notes: FeedNoteItem[] } }> => {
    const res = await api.get('/social/notes');
    return res.data;
  },

  createNote: async (text: string, mood = ''): Promise<{ success: boolean; data: { note: FeedNoteItem } }> => {
    const res = await api.post('/social/notes', { text, mood });
    return res.data;
  },

  deleteNote: async (id: string) => {
    const res = await api.delete(`/social/notes/${id}`);
    return res.data;
  },
};
