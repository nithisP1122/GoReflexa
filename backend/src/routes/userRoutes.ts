import { Router } from 'express';
import { getUserDashboardStats, getShellBootstrap } from '../controllers/userController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

// Basic Dashboard stats are available to every authenticated user (including unpaid/deactivated accounts).
// Premium mutations (creating habits, friend discovery, etc.) are enforced on their dedicated routes.
router.use(authenticate);

router.get('/dashboard-stats', getUserDashboardStats);
router.get('/shell-bootstrap', getShellBootstrap);

export default router;
