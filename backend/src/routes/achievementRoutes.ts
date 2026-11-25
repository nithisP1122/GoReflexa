import { Router } from 'express';
import {
  getGamificationStats,
  getAchievements,
  getRewards,
  claimReward,
} from '../controllers/achievementController';
import { authenticate } from '../middleware/authMiddleware';
import { requireSubscription } from '../middleware/subscriptionMiddleware';

const router = Router();

router.use(authenticate, requireSubscription);

router.get('/stats', getGamificationStats);
router.get('/', getAchievements);
router.get('/rewards', getRewards);
router.post('/claim', claimReward);

export default router;
