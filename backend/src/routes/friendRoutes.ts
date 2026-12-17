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

router.use(authenticate);

// Friend search, discovery, and sending new friend requests require an Activated account (active subscription or configured developer bypass)
router.get('/search', requireSubscription, searchUsers);
router.get('/suggestions', requireSubscription, getFriendSuggestions);
router.post('/requests', requireSubscription, sendFriendRequest);

// Existing friendships and pending request views remain accessible so relationships are preserved across status changes
router.get('/requests/received', getReceivedRequests);
router.get('/requests/sent', getSentRequests);
router.patch('/requests/:id/accept', acceptFriendRequest);
router.patch('/requests/:id/reject', rejectFriendRequest);
router.delete('/requests/:id', deleteFriendRequest);
router.get('/', getFriends);

export default router;
