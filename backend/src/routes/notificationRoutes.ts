import { Router } from 'express';
import {
  getNotifications,
  getUnreadNotificationCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
  getNotificationSettings,
  updateNotificationSettings,
  registerDeviceToken,
  unregisterDeviceToken,
  getVapidPublicKeyHandler,
  subscribePush,
  unsubscribePush,
  testPushNotification,
  triggerTestReminder,
  getNotificationDiagnosticStatus,
} from '../controllers/notificationController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

// Public route to get VAPID public key
router.get('/vapid-public-key', getVapidPublicKeyHandler);

// Authenticated routes
router.use(authenticate);

// Settings routes
router.get('/settings', getNotificationSettings);
router.put('/settings', updateNotificationSettings);

// Diagnostic inspection
router.get('/diagnostic-status', getNotificationDiagnosticStatus);

// Device token registration
router.post('/register-token', registerDeviceToken);
router.post('/unregister-token', unregisterDeviceToken);

// Notifications list and bulk operations
router.get('/', getNotifications);
router.get('/unread-count', getUnreadNotificationCount);
router.patch('/mark-all-read', markAllAsRead);
router.delete('/clear-all', clearAllNotifications);
router.patch('/:id/read', markAsRead);
router.delete('/:id', deleteNotification);

// Web Push registration routes
router.post('/push-subscribe', subscribePush);
router.post('/push-unsubscribe', unsubscribePush);
router.post('/test-push', testPushNotification);
router.post('/test-reminder', triggerTestReminder);

export default router;
