import { Router } from 'express';
import {
  submitProofAndComplete,
  getMyProofs,
  getHabitProofs,
} from '../controllers/proofController';
import { authenticate } from '../middleware/authMiddleware';
import { requireSubscription } from '../middleware/subscriptionMiddleware';
import { upload } from '../config/multer';

const router = Router();

router.use(authenticate, requireSubscription);

router.post('/', upload.single('file'), submitProofAndComplete);
router.get('/my-proofs', getMyProofs);
router.get('/habit/:habitId', getHabitProofs);

export default router;
