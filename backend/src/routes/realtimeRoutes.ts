import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { authenticate, AuthenticatedRequest } from '../middleware/authMiddleware';
import { realtimeEngine, getPusherInstance } from '../utils/realtimeEngine';
import { Community } from '../models/Community';
import { CommunityMember } from '../models/CommunityMember';
import { areAcceptedFriends } from '../controllers/communityController';
import { sendSuccess, sendError } from '../utils/responseHandler';

const router = Router();

// Connect authenticated SSE stream
router.get('/events', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    res.status(401).end();
    return;
  }

  const userId = req.user._id.toString();

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('\n');

  realtimeEngine.registerClient(userId, res);

  req.on('close', () => {
    realtimeEngine.removeClient(userId, res);
  });
});

// Authenticated Pusher private channel authorization endpoint
// Strictly prevents unauthorized users from subscribing to another user's private channel or calls
router.post('/pusher/auth', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const pusher = getPusherInstance();
    if (!pusher) {
      sendError(res, 'Pusher realtime transport is not configured on this server', 503);
      return;
    }

    const socketId = req.body?.socket_id;
    const channelName = req.body?.channel_name;
    const currentUserId = req.user!._id.toString();

    if (!socketId || !channelName || typeof socketId !== 'string' || typeof channelName !== 'string') {
      sendError(res, 'socket_id and channel_name are required', 400);
      return;
    }

    // 1. Private user channel: ONLY the authenticated user themselves may subscribe
    if (channelName.startsWith('private-user-')) {
      const targetUserId = channelName.replace('private-user-', '');
      if (targetUserId !== currentUserId) {
        res.status(403).json({ success: false, message: 'Forbidden: cannot subscribe to another user channel' });
        return;
      }
      const authResponse = pusher.authorizeChannel(socketId, channelName);
      res.status(200).send(authResponse);
      return;
    }

    // 2. Private community/huddle channel: ONLY active members or creator/admin may subscribe
    if (channelName.startsWith('private-community-')) {
      const commId = channelName.replace('private-community-', '');
      if (!mongoose.Types.ObjectId.isValid(commId)) {
        res.status(403).json({ success: false, message: 'Invalid community channel' });
        return;
      }
      const [comm, membership] = await Promise.all([
        Community.findById(commId).select('creator').lean(),
        CommunityMember.findOne({ community: commId, user: req.user!._id, status: 'active' }).lean(),
      ]);
      const isCreator = comm && comm.creator.toString() === currentUserId;
      const isPlatformAdmin = ['admin', 'super_admin', 'developer'].includes(req.user!.role);
      const isAuthorizedMember =
        comm && (isCreator || isPlatformAdmin || (Boolean(membership) && (await areAcceptedFriends(comm.creator, req.user!._id))));

      if (!isAuthorizedMember) {
        res.status(403).json({ success: false, message: 'Forbidden: accepted friendship and active membership required' });
        return;
      }
      const authResponse = pusher.authorizeChannel(socketId, channelName);
      res.status(200).send(authResponse);
      return;
    }

    res.status(403).json({ success: false, message: 'Unauthorized channel requested' });
  } catch (err: any) {
    sendError(res, err.message || 'Pusher channel authorization failed', 500);
  }
});

// Check single user online status
router.get('/status/:userId', authenticate, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.params.userId as string;
  const isOnline = realtimeEngine.isUserOnline(userId);
  sendSuccess(res, 'Online status fetched', { online: isOnline });
});

// Batch check online statuses
router.post('/batch-status', authenticate, (req: AuthenticatedRequest, res: Response) => {
  const { userIds } = req.body;
  const statuses: Record<string, boolean> = {};

  if (Array.isArray(userIds)) {
    userIds.forEach((id: string) => {
      statuses[id] = realtimeEngine.isUserOnline(id);
    });
  }

  sendSuccess(res, 'Online statuses fetched', { statuses });
});

export default router;
