import api from './api';
import { ConversationItem, MessageItem, MessageReaction } from '../types';

export const messageService = {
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
    replyToId?: string
  ): Promise<MessageItem> {
    const res = await api.post(`/messages/${conversationId}/send`, {
      text,
      mediaUrl,
      mediaType,
      replyToId,
    });
    return res.data.data.message;
  },

  async deleteForMe(messageId: string): Promise<void> {
    await api.delete(`/messages/${messageId}/me`);
  },

  async deleteForEveryone(messageId: string): Promise<{ messageId: string; isDeletedForEveryone: boolean }> {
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
    query: string
  ): Promise<{ results: Array<{ _id: string; text: string; createdAt: string; sender: any }>; totalMatches: number }> {
    const res = await api.get(`/messages/${conversationId}/search`, {
      params: { q: query },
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

  async uploadAttachment(file: File): Promise<{ mediaUrl: string; mediaType: string }> {
    const formData = new FormData();
    formData.append('attachment', file);
    const res = await api.post('/messages/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },
};
