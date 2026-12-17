import { Router } from 'express';
import {
  getSubscriptionStatus,
  getPaymentHistory,
  createPaymentOrder,
  verifyPayment,
  handleRazorpayWebhook,
  updateRenewalConsent,
  cancelSubscriptionAutoRenewal,
  recordPaymentFailure,
  verifyGooglePlayPurchase,
  handleGooglePlayRtdn,
} from '../controllers/paymentController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

// Public Razorpay webhook verified strictly via HMAC-SHA256 x-razorpay-signature
router.post('/webhook', handleRazorpayWebhook);

// Public Google Play Real-Time Developer Notifications (Pub/Sub) verified via shared RTDN token
router.post('/google-play/rtdn', handleGooglePlayRtdn);

// User payment routes require authentication (but not active subscription)
router.use(authenticate);

router.get('/status', getSubscriptionStatus);
router.get('/history', getPaymentHistory);
router.post('/create-order', createPaymentOrder);
router.post('/verify', verifyPayment);
router.post('/google-play/verify', verifyGooglePlayPurchase);
router.post('/renewal-consent', updateRenewalConsent);
router.put('/renewal-consent', updateRenewalConsent);
router.post('/cancel-subscription', cancelSubscriptionAutoRenewal);
router.post('/fail', recordPaymentFailure);

export default router;
