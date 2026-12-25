import { Router } from 'express';
import {
  getUserDashboardStats,
  getShellBootstrap,
  getSettingsBundle,
  updateUserPreferences,
  exportMyData,
  deleteMyAccount,
} from '../controllers/userController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

// Basic Dashboard stats are available to every authenticated user (including unpaid/deactivated accounts).
// Premium mutations (creating habits, friend discovery, etc.) are enforced on their dedicated routes.
router.use(authenticate);

router.get('/dashboard-stats', getUserDashboardStats);
router.get('/shell-bootstrap', getShellBootstrap);
router.get('/settings-bundle', getSettingsBundle);
router.put('/preferences', updateUserPreferences);
router.get('/export-data', exportMyData);
router.delete('/account', deleteMyAccount);

export default router;
