import api from './api';

export const adminService = {
  login: async (credentials: { emailOrUsername?: string; email?: string; username?: string; password: string }) => {
    const res = await api.post('/auth/login', credentials);
    return res.data;
  },

  adminRegister: async (data: {
    email: string;
    password: string;
    confirmPassword: string;
    invitationCode: string;
  }) => {
    const res = await api.post('/auth/admin-register', data);
    return res.data;
  },

  // Secure Admin Invitation System
  verifyInvitation: async (code: string, email: string) => {
    const res = await api.post('/admin/invitations/verify', { code, email });
    return res.data;
  },

  activateAdminAccount: async (data: {
    code: string;
    email: string;
    name?: string;
    username?: string;
    password: string;
  }) => {
    const res = await api.post('/admin/invitations/activate', data);
    return res.data;
  },

  getInvitations: async () => {
    const res = await api.get('/admin/invitations');
    return res.data;
  },

  generateInvitation: async (data: { invitedEmail: string; expiryHours?: number }) => {
    const res = await api.post('/admin/invitations', data);
    return res.data;
  },

  revokeInvitation: async (id: string) => {
    const res = await api.patch(`/admin/invitations/${id}/revoke`);
    return res.data;
  },

  getInvitationAudit: async () => {
    const res = await api.get('/admin/invitations/audit');
    return res.data;
  },

  getDashboardMetrics: async () => {
    const res = await api.get('/admin/dashboard');
    return res.data;
  },

  getSubmissions: async (params?: { status?: string; search?: string; page?: number; limit?: number }) => {
    const res = await api.get('/admin/submissions', { params });
    return res.data;
  },

  reviewSubmission: async (id: string, data: { status: 'approved' | 'rejected'; rejectionReason?: string }) => {
    const res = await api.patch(`/admin/submissions/${id}/review`, data);
    return res.data;
  },

  getAdminMembersAndActions: async (params?: { status?: string; search?: string; page?: number; limit?: number }) => {
    const res = await api.get('/admin/members', { params });
    return res.data;
  },

  getAdminProfile: async (params?: { search?: string; page?: number; limit?: number }) => {
    const res = await api.get('/admin/profile', { params });
    return res.data;
  },

  updateAdminProfile: async (formData: FormData) => {
    const res = await api.put('/admin/profile', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  // Preserved user moderation & report endpoints
  getUsers: async (params?: { page?: number; limit?: number; search?: string; status?: string; role?: string }) => {
    const res = await api.get('/admin/users', { params });
    return res.data;
  },

  getUserDetails: async (id: string) => {
    const res = await api.get(`/admin/users/${id}`);
    return res.data;
  },

  toggleUserStatus: async (id: string) => {
    const res = await api.patch(`/admin/users/${id}/status`);
    return res.data;
  },

  getHabits: async (params?: { page?: number; limit?: number; search?: string; category?: string; frequency?: string }) => {
    const res = await api.get('/admin/habits', { params });
    return res.data;
  },

  getReports: async () => {
    const res = await api.get('/admin/reports');
    return res.data;
  },

  // Achievements management
  createAchievement: async (data: any) => {
    const res = await api.post('/admin/achievements', data);
    return res.data;
  },

  updateAchievement: async (id: string, data: any) => {
    const res = await api.put(`/admin/achievements/${id}`, data);
    return res.data;
  },

  deleteAchievement: async (id: string) => {
    const res = await api.delete(`/admin/achievements/${id}`);
    return res.data;
  },

  // Rewards management
  getRewards: async () => {
    const res = await api.get('/gamification/rewards');
    return res.data;
  },

  createReward: async (data: any) => {
    const res = await api.post('/admin/rewards', data);
    return res.data;
  },

  updateReward: async (id: string, data: any) => {
    const res = await api.put(`/admin/rewards/${id}`, data);
    return res.data;
  },

  deleteReward: async (id: string) => {
    const res = await api.delete(`/admin/rewards/${id}`);
    return res.data;
  },

  // Notifications broadcast
  broadcastNotification: async (data: { title: string; message: string; type?: string; targetUser?: string; targetUserId?: string }) => {
    const res = await api.post('/admin/notifications', data);
    return res.data;
  },

  // Legacy proof alias support
  getProofs: async (params?: any) => {
    const res = await api.get('/admin/submissions', { params });
    return res.data;
  },

  deleteProof: async (id: string) => {
    const res = await api.delete(`/admin/submissions/${id}`);
    return res.data;
  },

  // Social & Community Moderation
  getModerationReports: async (params?: { status?: string; targetType?: string; page?: number; limit?: number }) => {
    const res = await api.get('/admin/moderation/reports', { params });
    return res.data;
  },

  resolveContentReport: async (id: string, data: { action: 'dismiss' | 'delete_content' | 'suspend_user'; resolutionNotes?: string }) => {
    const res = await api.patch(`/admin/moderation/reports/${id}/resolve`, data);
    return res.data;
  },

  getModerationPosts: async (params?: { page?: number; limit?: number; reportedOnly?: boolean }) => {
    const res = await api.get('/admin/moderation/posts', { params });
    return res.data;
  },

  deleteModeratedPost: async (id: string) => {
    const res = await api.delete(`/admin/moderation/posts/${id}`);
    return res.data;
  },

  getModerationCommunities: async (params?: { search?: string; page?: number; limit?: number }) => {
    const res = await api.get('/admin/moderation/communities', { params });
    return res.data;
  },

  // Payments & Subscriptions Management
  getPayments: async (params?: {
    status?: string;
    refundStatus?: string;
    platform?: string;
    environment?: string;
    plan?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const res = await api.get('/admin/payments', { params });
    return res.data;
  },

  // Website Contact Queries Management
  getContactQueries: async (params?: {
    status?: string;
    search?: string;
    sort?: 'newest' | 'oldest';
    page?: number;
    limit?: number;
  }) => {
    const res = await api.get('/admin/contact-queries', { params });
    return res.data;
  },

  getContactQueryById: async (id: string) => {
    const res = await api.get(`/admin/contact-queries/${id}`);
    return res.data;
  },

  updateContactQuery: async (
    id: string,
    data: { status?: 'new' | 'in_progress' | 'resolved'; adminNotes?: string }
  ) => {
    const res = await api.patch(`/admin/contact-queries/${id}`, data);
    return res.data;
  },

  replyToContactQuery: async (
    id: string,
    data: { subject: string; message: string; markResolved?: boolean }
  ) => {
    const res = await api.post(`/admin/contact-queries/${id}/reply`, data);
    return res.data;
  },

  deleteContactQuery: async (id: string) => {
    const res = await api.delete(`/admin/contact-queries/${id}`);
    return res.data;
  },
};
