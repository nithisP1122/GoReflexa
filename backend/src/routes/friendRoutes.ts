import { Router } from 'express';
import {
  searchUsers,
  sendFriendRequest,
  getReceivedRequests,
  getSentRequests,
  acceptFriendRequest,
  rejectFriendRequest,
  deleteFriendRequest,
  getFriends,
  getFriendSuggestions,
} from '../controllers/friendController';
import { authenticate } from '../middleware/authMiddleware';
import { requireSubscription } from '../middleware/subscriptionMiddleware';

const router = Router();

// All friends endpoints require authentication & active subscription
router.use(authenticate, requireSubscription);

// Search users for adding friends (exact 8-digit User ID lookup)
router.get('/search', searchUsers);

// Friend suggestions (active non-friends)
router.get('/suggestions', getFriendSuggestions);

// Friend requests CRUD & actions
router.post('/requests', sendFriendRequest);
router.get('/requests/received', getReceivedRequests);
router.get('/requests/sent', getSentRequests);
router.patch('/requests/:id/accept', acceptFriendRequest);
router.patch('/requests/:id/reject', rejectFriendRequest);
router.delete('/requests/:id', deleteFriendRequest);

// Accepted friends list
router.get('/', getFriends);

export default router;
