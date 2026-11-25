import { Router } from 'express';
import { getUserDashboardStats } from '../controllers/userController';
import { authenticate } from '../middleware/authMiddleware';
import { requireSubscription } from '../middleware/subscriptionMiddleware';

const router = Router();

router.use(authenticate, requireSubscription);

router.get('/dashboard-stats', getUserDashboardStats);

export default router;
