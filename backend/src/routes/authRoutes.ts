import { Router } from 'express';
import {
  register,
  verifyEmailOtp,
  resendVerificationOtp,
  login,
  forgotPassword,
  verifyOtp,
  resetPassword,
  getMe,
  updateProfile,
  changePassword,
  logoutAllSessions,
  adminRegister,
} from '../controllers/authController';
import { authenticate } from '../middleware/authMiddleware';
import { invitationRateLimiter } from '../middleware/invitationRateLimiter';
import { upload } from '../config/multer';

const router = Router();

router.post('/register', register);
router.post('/verify-email', verifyEmailOtp);
router.post('/resend-verification-otp', resendVerificationOtp);
router.post('/login', login);
router.post('/admin-register', invitationRateLimiter, adminRegister);
router.post('/forgot-password', forgotPassword);
router.post('/verify-otp', verifyOtp);
router.post('/reset-password', resetPassword);

router.get('/me', authenticate, getMe);
router.put('/profile', authenticate, upload.single('avatar'), updateProfile);
router.put('/change-password', authenticate, changePassword);
router.post('/logout-all', authenticate, logoutAllSessions);

export default router;
