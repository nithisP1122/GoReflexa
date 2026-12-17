import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import { upload } from '../config/multer';
import {
  createCommunity,
  updateCommunity,
  getCommunities,
  searchCommunityByCode,
  getCommunityBySlug,
  getCommunityByInviteCode,
  joinCommunityViaInvite,
  joinCommunityByCode,
  revokeInviteLink,
  joinCommunity,
  leaveCommunity,
  getCommunityPosts,
  createCommunityPost,
  editCommunityPost,
  deleteCommunityPost,
  toggleReactCommunityPost,
  togglePinCommunityPost,
  toggleLikeCommunityPost,
  broadcastTyping,
  markMessagesRead,
  getCommunityMembers,
  updateMemberRole,
  updateMemberPermissions,
  removeMember,
  approveJoinRequest,
  rejectJoinRequest,
  inviteFriends,
  toggleCommunityNotifications,
  getCommunityEvents,
  createCommunityEvent,
  joinCommunityEvent,
} from '../controllers/communityController';

const router = Router();

// Existing huddle participation and invitations from existing accepted connections remain available to authenticated users.
// Every huddle handler enforces strict membership and accepted-friendship authorization.
router.use(authenticate);

// Exact 8-digit Huddle code search (requires accepted friendship with creator)
router.get('/search-by-code', searchCommunityByCode);

// Invite code preview requires authentication & accepted friendship with creator
router.get('/invite/:inviteCode', getCommunityByInviteCode);

// ==========================================
// 1. DISCOVERY, CREATION & INVITATIONS
// ==========================================
router.get('/', getCommunities);
router.post(
  '/',
  upload.fields([
    { name: 'avatar', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  createCommunity
);

// Join via invitation code (URL param or request body)
router.post('/join-by-code', joinCommunityByCode);
router.post('/invite/:inviteCode/join', joinCommunityViaInvite);

// ==========================================
// 2. COMMUNITY DETAILS & ACTIONS
// ==========================================
router.get('/:slug', getCommunityBySlug);
router.put(
  '/:id',
  upload.fields([
    { name: 'avatar', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  updateCommunity
);
router.patch(
  '/:id',
  upload.fields([
    { name: 'avatar', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  updateCommunity
);
router.post('/:id/join', joinCommunity);
router.post('/:id/leave', leaveCommunity);
router.post('/:id/invite-link/revoke', revokeInviteLink);
router.post('/:id/invite-link/regenerate', revokeInviteLink);
router.post('/:id/invite-friends', inviteFriends);
router.patch('/:id/notifications', authenticate, toggleCommunityNotifications);

// ==========================================
// 3. GROUP MESSAGING (ANNOUNCEMENTS & DISCUSSION)
// ==========================================
router.get('/:id/posts', authenticate, getCommunityPosts);
router.post('/:id/posts', authenticate, upload.single('media'), createCommunityPost);
router.put('/:id/posts/:postId', authenticate, editCommunityPost);
router.delete('/:id/posts/:postId', authenticate, deleteCommunityPost);
router.post('/:id/posts/:postId/react', authenticate, toggleReactCommunityPost);
router.post('/:id/posts/:postId/pin', authenticate, togglePinCommunityPost);
router.post('/:id/posts/:postId/like', authenticate, toggleLikeCommunityPost);
router.post('/:id/typing', authenticate, broadcastTyping);
router.post('/:id/read', authenticate, markMessagesRead);

// ==========================================
// 4. MEMBERS & ADMINISTRATION
// ==========================================
router.get('/:id/members', authenticate, getCommunityMembers);
router.patch('/:id/members/:memberUserId/role', authenticate, updateMemberRole);
router.patch('/:id/members/:memberUserId/permissions', authenticate, updateMemberPermissions);
router.delete('/:id/members/:memberUserId', authenticate, removeMember);
router.post('/:id/join-requests/:requestId/approve', authenticate, approveJoinRequest);
router.post('/:id/join-requests/:requestId/reject', authenticate, rejectJoinRequest);

// ==========================================
// 5. LEGACY EVENT STUBS (Preserving Compatibility)
// ==========================================
router.get('/:id/events', authenticate, getCommunityEvents);
router.post('/:id/events', authenticate, createCommunityEvent);
router.post('/events/:eventId/join', authenticate, joinCommunityEvent);

export default router;
