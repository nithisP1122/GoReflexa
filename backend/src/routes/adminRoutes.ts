import { Router } from 'express';
import {
  getAdminDashboardStats,
  getSubmissions,
  reviewSubmission,
  deleteSubmission,
  getAdminMembersAndActions,
  getAdminProfileData,
  updateAdminProfile,
  getUsers,
  getUserDetails,
  toggleUserStatus,
  assignUserRole,
  assignUserRoleByEmailOrId,
  getAllHabits,
  createAchievement,
  updateAchievement,
  deleteAchievement,
  createReward,
  updateReward,
  deleteReward,
  broadcastNotification,
  getAnalyticsReports,
  getPaymentHistory,
  getModerationReports,
  resolveContentReport,
  getModerationPosts,
  deleteModeratedPost,
  getModerationCommunities,
} from '../controllers/adminController';
import { authenticate } from '../middleware/authMiddleware';
import { requireAdmin } from '../middleware/adminMiddleware';
import { upload } from '../config/multer';

const router = Router();

router.use(authenticate, requireAdmin);

// Dashboard overview (Progress & statistics only)
router.get('/dashboard', getAdminDashboardStats);

// Submissions (Review habit proofs: Pending, Approved, Rejected)
router.get('/submissions', getSubmissions);
router.patch('/submissions/:id/review', reviewSubmission);
router.delete('/submissions/:id', deleteSubmission);

// Admin Members (Audit action history)
router.get('/members', getAdminMembersAndActions);

// Admin Profile & Registered Users
router.get('/profile', getAdminProfileData);
router.put('/profile', upload.single('avatar'), updateAdminProfile);
router.get('/registered-users', getUsers);

// Subscriptions & Payment Transactions
router.get('/payments', getPaymentHistory);

// Preserved user moderation & management
router.get('/users', getUsers);
router.get('/users/:id', getUserDetails);
router.patch('/users/:id/status', toggleUserStatus);
router.patch('/users/:id/role', assignUserRole);
router.post('/assign-role', assignUserRoleByEmailOrId);

// Preserved habits oversight
router.get('/habits', getAllHabits);

// Preserved achievements & rewards
router.post('/achievements', createAchievement);
router.put('/achievements/:id', updateAchievement);
router.delete('/achievements/:id', deleteAchievement);

router.post('/rewards', createReward);
router.put('/rewards/:id', updateReward);
router.delete('/rewards/:id', deleteReward);

// Preserved notification broadcast & analytics
router.post('/notifications', broadcastNotification);
router.get('/reports', getAnalyticsReports);

// Social & Content Moderation
router.get('/moderation/reports', getModerationReports);
router.patch('/moderation/reports/:id/resolve', resolveContentReport);
router.get('/moderation/posts', getModerationPosts);
router.delete('/moderation/posts/:id', deleteModeratedPost);
router.get('/moderation/communities', getModerationCommunities);

export default router;
