import { Router } from 'express';
import {
  getSubscriptionStatus,
  getPaymentHistory,
  createPaymentOrder,
  verifyPayment,
  updateRenewalConsent,
  recordPaymentFailure,
} from '../controllers/paymentController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

// Payment routes require user authentication (but not active subscription)
router.use(authenticate);

router.get('/status', getSubscriptionStatus);
router.get('/history', getPaymentHistory);
router.post('/create-order', createPaymentOrder);
router.post('/verify', verifyPayment);
router.post('/renewal-consent', updateRenewalConsent);
router.put('/renewal-consent', updateRenewalConsent);
router.post('/fail', recordPaymentFailure);

export default router;
