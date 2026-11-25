import api from './api';
import { NotificationItem, NotificationSettings } from '../types';

export const notificationService = {
  /**
   * Get notifications for the current user
   * @param type Optional filter ('all' | 'messages' | 'calls')
   * @param page Page number
   * @param limit Limit per page
   */
  async getNotifications(
    type?: string,
    page = 1,
    limit = 50
  ): Promise<{ notifications: NotificationItem[]; unreadCount: number }> {
    const res = await api.get('/notifications', {
      params: { type: type || undefined, page, limit },
    });
    return res.data.data;
  },

  /**
   * Mark a single notification as read
   */
  async markAsRead(id: string): Promise<NotificationItem> {
    const res = await api.patch(`/notifications/${id}/read`);
    return res.data.data;
  },

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(): Promise<void> {
    await api.patch('/notifications/mark-all-read');
  },

  /**
   * Delete a single notification
   */
  async deleteNotification(id: string): Promise<void> {
    await api.delete(`/notifications/${id}`);
  },

  /**
   * Clear all notification history
   */
  async clearAll(): Promise<void> {
    await api.delete('/notifications/clear-all');
  },

  /**
   * Get user's notification preferences
   */
  async getSettings(): Promise<NotificationSettings> {
    const res = await api.get('/notifications/settings');
    return res.data.data.settings;
  },

  /**
   * Update notification preferences
   */
  async updateSettings(settings: Partial<NotificationSettings>): Promise<NotificationSettings> {
    const res = await api.put('/notifications/settings', settings);
    return res.data.data.settings;
  },

  /**
   * Register a native device token (FCM / APNS)
   */
  async registerDeviceToken(token: string, platform: 'android' | 'ios' | 'web' = 'android'): Promise<void> {
    await api.post('/notifications/register-token', { token, platform });
  },

  /**
   * Register Web Push subscription via Service Worker
   */
  async subscribeWebPush(): Promise<boolean> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      return false;
    }

    try {
      const reg = await navigator.serviceWorker.ready;
      let subscription = await reg.pushManager.getSubscription();

      if (!subscription) {
        // Fetch VAPID public key from backend
        const keyRes = await api.get('/notifications/vapid-public-key');
        const vapidPublicKey = keyRes.data.data?.publicKey;
        if (!vapidPublicKey) return false;

        // Convert base64 VAPID public key to Uint8Array
        const convertedVapidKey = urlBase64ToUint8Array(vapidPublicKey);

        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: convertedVapidKey,
        });
      }

      if (subscription) {
        const rawKey = subscription.getKey ? subscription.getKey('p256dh') : null;
        const key = rawKey ? btoa(String.fromCharCode.apply(null, Array.from(new Uint8Array(rawKey)))) : '';
        const rawAuthSecret = subscription.getKey ? subscription.getKey('auth') : null;
        const authSecret = rawAuthSecret
          ? btoa(String.fromCharCode.apply(null, Array.from(new Uint8Array(rawAuthSecret))))
          : '';

        await api.post('/notifications/push-subscribe', {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: key,
            auth: authSecret,
          },
          userAgent: navigator.userAgent,
        });
        return true;
      }
      return false;
    } catch (err: any) {
      console.warn('[NotificationService] Web Push subscription error:', err.message);
      return false;
    }
  },
};

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
