import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import { requireSubscription } from '../middleware/subscriptionMiddleware';
import { upload } from '../config/multer';
import {
  createStory,
  getActiveStories,
  getMyStories,
  viewStory,
  getStoryViewers,
  reactToStory,
  deleteStory,
  getUserStreaks,
} from '../controllers/storyController';

const router = Router();

router.use(authenticate, requireSubscription);

router.get('/active', getActiveStories);
router.get('/mine', getMyStories);
router.post('/', upload.single('media'), createStory);
router.post('/:id/view', viewStory);
router.get('/:id/viewers', getStoryViewers);
router.post('/:id/react', reactToStory);
router.delete('/:id', deleteStory);
router.get('/streaks', getUserStreaks);

export default router;
