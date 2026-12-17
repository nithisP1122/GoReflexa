import { Router } from 'express';
import {
  createHabit,
  getMyHabits,
  getHabitById,
  updateHabit,
  deleteHabit,
  getCalendarData,
} from '../controllers/habitController';
import { authenticate } from '../middleware/authMiddleware';
import { requireSubscription } from '../middleware/subscriptionMiddleware';

const router = Router();

// Signed-in users can view their basic dashboard/habits list; creating or mutating habits requires active subscription or developer bypass.
router.use(authenticate);

router.get('/', getMyHabits);
router.get('/calendar', getCalendarData);
router.get('/:id', getHabitById);

router.post('/', requireSubscription, createHabit);
router.put('/:id', requireSubscription, updateHabit);
router.delete('/:id', requireSubscription, deleteHabit);

export default router;
