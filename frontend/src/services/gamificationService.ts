import api from './api';

export const gamificationService = {
  getStats: async () => {
    const res = await api.get('/gamification/stats');
    return res.data;
  },

  getAchievements: async () => {
    const res = await api.get('/gamification');
    return res.data;
  },

  getRewards: async () => {
    const res = await api.get('/gamification/rewards');
    return res.data;
  },

  claimReward: async (rewardId: string) => {
    const res = await api.post('/gamification/claim', { rewardId });
    return res.data;
  },

  getNotifications: async () => {
    const res = await api.get('/notifications');
    return res.data;
  },

  markAsRead: async (id: string) => {
    const res = await api.patch(`/notifications/${id}/read`);
    return res.data;
  },

  markAllAsRead: async () => {
    const res = await api.patch('/notifications/mark-all-read');
    return res.data;
  },

  deleteNotification: async (id: string) => {
    const res = await api.delete(`/notifications/${id}`);
    return res.data;
  },

  getDashboardStats: async () => {
    const res = await api.get('/users/dashboard-stats');
    return res.data;
  },
};
