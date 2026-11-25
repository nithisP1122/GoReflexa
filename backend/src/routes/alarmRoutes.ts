import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import {
  getAlarms,
  createAlarm,
  updateAlarm,
  toggleAlarm,
  acknowledgeAlarm,
  deleteAlarm,
} from '../controllers/alarmController';

const router = Router();

router.use(authenticate);

router.get('/', getAlarms);
router.post('/', createAlarm);
router.put('/:id', updateAlarm);
router.patch('/:id', updateAlarm);
router.patch('/:id/toggle', toggleAlarm);
router.post('/:id/acknowledge', acknowledgeAlarm);
router.delete('/:id', deleteAlarm);

export default router;
