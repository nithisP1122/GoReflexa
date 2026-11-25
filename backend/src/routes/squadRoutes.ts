import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import {
  getMySquad,
  createSquad,
  joinSquad,
  leaveSquad,
  inviteSquadmate,
  getSquadmates,
  getSquadByCode,
  followUser,
  unfollowUser,
  removeFollower,
  getFollowers,
  getFollowing,
} from '../controllers/squadController';

const router = Router();

router.use(authenticate);

// Squad Core Team Experience
router.get('/my', getMySquad);
router.post('/', createSquad);
router.post('/join', joinSquad);
router.post('/leave', leaveSquad);
router.post('/invite', inviteSquadmate);
router.get('/squadmates', getSquadmates);
router.get('/code/:code', getSquadByCode);

// Existing Follow / Friendship Compatibility
router.post('/follow/:id', followUser);
router.delete('/unfollow/:id', unfollowUser);
router.delete('/remove-follower/:id', removeFollower);
router.get('/:userId/followers', getFollowers);
router.get('/:userId/following', getFollowing);

export default router;
