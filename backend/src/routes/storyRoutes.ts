import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import { requireSubscription } from '../middleware/subscriptionMiddleware';
import { upload } from '../config/multer';
import {
  createStory,
  getActiveStories,
  viewStory,
  getStoryViewers,
  reactToStory,
  deleteStory,
  getUserStreaks,
} from '../controllers/storyController';

const router = Router();

router.use(authenticate, requireSubscription);

router.get('/active', getActiveStories);
router.post('/', upload.single('media'), createStory);
router.post('/:id/view', viewStory);
router.get('/:id/viewers', getStoryViewers);
router.post('/:id/react', reactToStory);
router.delete('/:id', deleteStory);
router.get('/streaks', getUserStreaks);

export default router;
