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

router.use(authenticate, requireSubscription);

router.post('/', createHabit);
router.get('/', getMyHabits);
router.get('/calendar', getCalendarData);
router.get('/:id', getHabitById);
router.put('/:id', updateHabit);
router.delete('/:id', deleteHabit);

export default router;
