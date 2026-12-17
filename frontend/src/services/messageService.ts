import api from './api';
import { ConversationItem, MessageItem, MessageReaction } from '../types';

export const messageService = {
  async getUnreadCount(): Promise<number> {
    try {
      const res = await api.get('/messages/unread-count');
      return Number(res.data?.data?.unreadCount || 0);
    } catch (err: any) {
      // Backward-compatible fallback if talking to an older backend without /unread-count
      if (err?.response?.status === 404) {
        const convs = await this.getConversations();
        return (convs || []).reduce((acc, c) => acc + (c.unreadCount || 0), 0);
      }
      throw err;
    }
  },

  async getConversations(): Promise<ConversationItem[]> {
    const res = await api.get('/messages/conversations');
    return res.data.data.conversations;
  },

  async getConversationById(conversationId: string): Promise<ConversationItem> {
    const res = await api.get(`/messages/conversations/${conversationId}`);
    return res.data.data.conversation;
  },

  async getOrCreateConversation(targetUserId: string): Promise<ConversationItem> {
    const res = await api.get(`/messages/user/${targetUserId}`);
    return res.data.data.conversation;
  },

  async getMessages(
    conversationId: string,
    page = 1,
    limit = 50,
    search?: string
  ): Promise<{
    messages: MessageItem[];
    total: number;
    page: number;
    limit: number;
    hasMore?: boolean;
  }> {
    const res = await api.get(`/messages/${conversationId}`, {
      params: { page, limit, search: search || undefined },
    });
    return res.data.data;
  },

  async sendMessage(
    conversationId: string,
    text: string,
    mediaUrl?: string,
    mediaType?: string,
    replyToId?: string,
    clientMessageId?: string
  ): Promise<MessageItem> {
    const res = await api.post(`/messages/${conversationId}/send`, {
      text,
      mediaUrl,
      mediaType,
      replyToId,
      clientMessageId,
    });
    return res.data.data.message;
  },

  async deleteForMe(messageId: string): Promise<{
    messageId: string;
    conversationId?: string;
    lastMessage?: ConversationItem['lastMessage'] | null;
  }> {
    const res = await api.delete(`/messages/${messageId}/me`);
    return res.data?.data || { messageId };
  },

  async deleteForEveryone(messageId: string): Promise<{
    messageId: string;
    conversationId?: string;
    isDeletedForEveryone: boolean;
    lastMessage?: ConversationItem['lastMessage'] | null;
  }> {
    const res = await api.delete(`/messages/${messageId}/everyone`);
    return res.data.data;
  },

  async toggleReaction(messageId: string, emoji: string): Promise<{ messageId: string; reactions: MessageReaction[] }> {
    const res = await api.post(`/messages/${messageId}/reaction`, { emoji });
    return res.data.data;
  },

  async clearChatHistory(conversationId: string): Promise<void> {
    await api.post(`/messages/conversations/${conversationId}/clear`);
  },

  async deleteConversation(conversationId: string): Promise<void> {
    await api.delete(`/messages/conversations/${conversationId}`);
  },

  async searchConversation(
    conversationId: string,
    query: string,
    includeDeleted = false
  ): Promise<{
    results: Array<{
      _id: string;
      text: string;
      createdAt: string;
      deletedAt?: string | null;
      isDeletedForEveryone?: boolean;
      sender: any;
    }>;
    totalMatches: number;
  }> {
    const res = await api.get(`/messages/${conversationId}/search`, {
      params: { q: query, ...(includeDeleted ? { includeDeleted: 'true' } : {}) },
    });
    return res.data.data;
  },

  async markMessagesRead(conversationId: string): Promise<void> {
    await api.post(`/messages/${conversationId}/read`);
  },

  async toggleMuteConversation(conversationId: string): Promise<{ isMuted: boolean }> {
    const res = await api.post(`/messages/conversations/${conversationId}/mute`);
    return res.data.data;
  },

  async sendTypingStatus(conversationId: string, isTyping: boolean): Promise<void> {
    await api.post(`/messages/${conversationId}/typing`, { isTyping });
  },

  async uploadAttachment(
    file: File,
    onUploadProgress?: (percent: number) => void
  ): Promise<{ mediaUrl: string; mediaType: string; bytes?: number; provider?: string }> {
    const formData = new FormData();
    formData.append('attachment', file);
    const res = await api.post('/messages/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
      onUploadProgress: onUploadProgress
        ? (evt) => {
            if (evt.total && evt.total > 0) {
              onUploadProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
            }
          }
        : undefined,
    });
    return res.data.data;
  },

  /**
   * Single-round-trip media upload + message persistence + realtime dispatch.
   * Automatically falls back to /upload -> /send if connected to an older backend without /send-media.
   */
  async sendMediaMessage(
    conversationId: string,
    file: File,
    text = '',
    replyToId?: string,
    clientMessageId?: string,
    onUploadProgress?: (percent: number) => void,
    onFallbackUploaded?: (mediaUrl: string, mediaType: 'image' | 'video' | 'file' | 'none') => void
  ): Promise<MessageItem> {
    const formData = new FormData();
    formData.append('attachment', file);
    if (text) formData.append('text', text);
    if (replyToId) formData.append('replyToId', replyToId);
    if (clientMessageId) formData.append('clientMessageId', clientMessageId);

    try {
      const res = await api.post(`/messages/${conversationId}/send-media`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
        onUploadProgress: onUploadProgress
          ? (evt) => {
              if (evt.total && evt.total > 0) {
                onUploadProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
              }
            }
          : undefined,
      });
      return res.data.data.message;
    } catch (err: any) {
      // Backward-compatible fallback if backend doesn't yet expose /:conversationId/send-media
      if (err?.response?.status === 404) {
        const uploaded = await this.uploadAttachment(file, onUploadProgress);
        const normalizedType: 'image' | 'video' | 'file' | 'none' =
          uploaded.mediaType === 'video' ||
          uploaded.mediaType === 'file' ||
          uploaded.mediaType === 'image'
            ? uploaded.mediaType
            : 'image';
        onFallbackUploaded?.(uploaded.mediaUrl, normalizedType);
        return this.sendMessage(
          conversationId,
          text,
          uploaded.mediaUrl,
          normalizedType,
          replyToId,
          clientMessageId
        );
      }
      throw err;
    }
  },
};
