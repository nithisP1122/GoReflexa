import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import { getMyActivityTimeline } from '../controllers/activityController';

const router = Router();

router.use(authenticate);

// Authenticated user's private chronological Activity Timeline (All, Habits, Streaks, Honor Score, Social)
router.get('/', getMyActivityTimeline);

export default router;
