import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { User } from '../models/User';
import { FriendRequest } from '../models/FriendRequest';
import { Notification } from '../models/Notification';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { dispatchNotification } from '../utils/notificationDispatcher';
import { evaluateAccountActivation } from '../config/developerBypass';
import { invalidateUserGraphCache } from '../utils/userGraphCache';
import { logUserActivity } from '../services/activityService';

/**
 * Helper to compute squadmates count for any user
 */
const getSquadmatesCount = async (userId: string | mongoose.Types.ObjectId): Promise<number> => {
  return await FriendRequest.countDocuments({
    status: 'accepted',
    $or: [{ sender: userId }, { receiver: userId }],
  });
};

const escapeRegex = (input: string): string => input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * GET /api/friends/search?q=
 * Supports:
 * 1. Exact 8-digit numeric User ID (displayId)
 * 2. Display name (case-insensitive substring match, >= 2 chars)
 * 3. Username (with or without leading @, case-insensitive substring match, >= 2 chars)
 * Partial numeric-only IDs are rejected to prevent User ID enumeration.
 * Strictly enforces owner-only displayId privacy (never exposes another user's displayId).
 */
export const searchUsers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const rawQ = req.query.q ? req.query.q.toString().trim() : '';

    if (!rawQ) {
      sendSuccess(res, 'Enter a name, username, or exact 8-digit User ID', []);
      return;
    }

    const isExactDisplayId = /^\d{8}$/.test(rawQ);
    const isPartialNumeric = /^\d+$/.test(rawQ) && !isExactDisplayId;
    if (isPartialNumeric) {
      sendSuccess(res, 'Enter an exact 8-digit User ID, name, or username', []);
      return;
    }

    const cleanTextQuery = rawQ.replace(/^@+/, '').trim();
    if (!isExactDisplayId && cleanTextQuery.length < 2) {
      sendSuccess(res, 'Enter at least 2 characters to search by name or username', []);
      return;
    }

    let userQuery: any;
    let queryLimit = 20;
    if (isExactDisplayId) {
      userQuery = {
        displayId: rawQ,
        isActive: true,
        role: { $in: ['user', 'developer'] },
      };
      queryLimit = 1;
    } else {
      const safePattern = escapeRegex(cleanTextQuery);
      userQuery = {
        isActive: true,
        role: { $in: ['user', 'developer'] },
        $or: [
          { username: { $regex: safePattern, $options: 'i' } },
          { name: { $regex: safePattern, $options: 'i' } },
        ],
      };
    }

    const candidates = await User.find(userQuery)
      .select(
        '_id name username displayId avatar isActive role subscriptionStatus subscriptionEndDate privacySettings.blockedUsers'
      )
      .limit(queryLimit * 3)
      .lean();

    const myBlockedSet = new Set(
      (req.user?.privacySettings?.blockedUsers || []).map((id: any) => id.toString())
    );

    const visibleCandidates = candidates
      .filter((u: any) => {
        // Strictly hide deactivated accounts (unsubscribed / expired non-developer users) from friend search
        if (!evaluateAccountActivation(u).isActivated) return false;
        if (myBlockedSet.has(u._id.toString())) return false;
        const blockedMe = (u.privacySettings?.blockedUsers || []).some(
          (id: any) => id.toString() === currentUserId.toString()
        );
        return !blockedMe;
      })
      .slice(0, queryLimit);

    if (visibleCandidates.length === 0) {
      sendSuccess(res, 'No matching users found', []);
      return;
    }

    const candidateIds = visibleCandidates.map((u: any) => u._id);
    const relDocs = await FriendRequest.find({
      $or: [
        { sender: currentUserId, receiver: { $in: candidateIds } },
        { sender: { $in: candidateIds }, receiver: currentUserId },
      ],
    })
      .select('_id sender receiver status')
      .lean();

    const relMap = new Map<string, any>();
    for (const r of relDocs) {
      const otherId =
        r.sender.toString() === currentUserId.toString()
          ? r.receiver.toString()
          : r.sender.toString();
      // Prioritize accepted > pending over rejected
      const prev = relMap.get(otherId);
      if (!prev || r.status === 'accepted' || (r.status === 'pending' && prev.status === 'rejected')) {
        relMap.set(otherId, r);
      }
    }

    const results = visibleCandidates.map((u: any) => {
      const isSelf = u._id.toString() === currentUserId.toString();
      let relationship: 'self' | 'none' | 'pending_sent' | 'pending_received' | 'friends' = isSelf
        ? 'self'
        : 'none';
      let requestId: string | null = null;

      if (!isSelf) {
        const match = relMap.get(u._id.toString());
        if (match) {
          requestId = match._id.toString();
          if (match.status === 'accepted') {
            relationship = 'friends';
          } else if (match.status === 'pending') {
            relationship =
              match.sender.toString() === currentUserId.toString()
                ? 'pending_sent'
                : 'pending_received';
          }
        }
      }

      // Minimal identifying information ONLY (never expose other users' displayId or private details)
      return {
        _id: u._id,
        name: u.name,
        username: u.username,
        ...(isSelf ? { displayId: u.displayId } : {}),
        avatar: u.avatar || '',
        isSelf,
        relationship,
        requestId,
      };
    });

    sendSuccess(res, 'Users retrieved successfully', results);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to search users', 500);
  }
};

/**
 * POST /api/friends/requests
 * Sends a friend request to another user.
 * Prevents sending to oneself and duplicate pending/accepted requests.
 */
export const sendFriendRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const { receiverId } = req.body;

    if (!receiverId) {
      sendError(res, 'Receiver ID is required', 400);
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(receiverId)) {
      sendError(res, 'Invalid user ID format', 400);
      return;
    }

    if (currentUserId.toString() === receiverId.toString()) {
      sendError(res, 'You cannot send a friend request to yourself', 400);
      return;
    }

    const receiver = await User.findById(receiverId);
    if (!receiver || !receiver.isActive || !evaluateAccountActivation(receiver).isActivated) {
      sendError(res, 'Recipient user not found or account is not currently activated', 404);
      return;
    }

    const isBlockedByReceiver = (receiver.privacySettings?.blockedUsers || []).some(
      (id: any) => id.toString() === currentUserId.toString()
    );
    const hasBlockedReceiver = (req.user?.privacySettings?.blockedUsers || []).some(
      (id: any) => id.toString() === receiverId.toString()
    );
    if (isBlockedByReceiver || hasBlockedReceiver) {
      sendError(res, 'Unable to send friend request to this user', 403);
      return;
    }

    // Check if an existing request already exists between the two users
    const existing = await FriendRequest.findOne({
      $or: [
        { sender: currentUserId, receiver: receiverId },
        { sender: receiverId, receiver: currentUserId },
      ],
    });

    if (existing) {
      if (existing.status === 'accepted') {
        sendError(res, 'You are already friends with this user', 400);
        return;
      }
      if (existing.status === 'pending') {
        if (existing.sender.toString() === currentUserId.toString()) {
          sendError(res, 'Friend request already sent and pending', 400);
          return;
        } else {
          sendError(
            res,
            'This user has already sent you a friend request. Please check Received Requests to accept.',
            400
          );
          return;
        }
      }
      // If previous request was rejected, update it to pending
      existing.sender = currentUserId;
      existing.receiver = receiverId;
      existing.status = 'pending';
      await existing.save();

      const senderLabel = req.user!.name || `@${req.user!.username}`;
      await dispatchNotification({
        userId: receiverId,
        senderId: currentUserId,
        title: 'Friend Request',
        message: `${senderLabel} sent you a friend request.`,
        type: 'friend_request',
        url: '/friends?tab=received',
        metadata: { requestId: existing._id, senderId: currentUserId },
        dedupeKey: `friend-req-${existing._id}-${Date.now()}`,
      });

      sendSuccess(res, 'Friend request sent successfully', existing);
      return;
    }

    const newRequest = await FriendRequest.create({
      sender: currentUserId,
      receiver: receiverId,
      status: 'pending',
    });

    const senderLabel = req.user!.name || `@${req.user!.username}`;
    await dispatchNotification({
      userId: receiverId,
      senderId: currentUserId,
      title: 'Friend Request',
      message: `${senderLabel} sent you a friend request.`,
      type: 'friend_request',
      url: '/friends?tab=received',
      metadata: { requestId: newRequest._id, senderId: currentUserId },
      dedupeKey: `friend-req-${newRequest._id}`,
    });

    logUserActivity({
      userId: receiverId,
      category: 'platform',
      actionType: 'friend_request',
      title: 'Friend request received',
      description: `${senderLabel} sent you a friend request.`,
      url: '/friends?tab=received',
      dedupeKey: `act-freq-${newRequest._id}`,
      metadata: { requestId: newRequest._id, senderId: currentUserId },
    }).catch(() => {});

    sendSuccess(res, 'Friend request sent successfully', newRequest, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to send friend request', 500);
  }
};

/**
 * GET /api/friends/requests/received
 * Retrieves all pending friend requests sent to the current user.
 */
export const getReceivedRequests = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;

    const requests = await FriendRequest.find({
      receiver: currentUserId,
      status: 'pending',
    })
      .populate('sender', '_id name username avatar')
      .sort({ createdAt: -1 });

    const formatted = await Promise.all(
      requests.map(async (r: any) => {
        const sender = r.sender;
        const squadmatesCount = sender ? await getSquadmatesCount(sender._id) : 0;
        return {
          _id: r._id,
          sender: {
            _id: sender?._id,
            name: sender?.name || sender?.username || 'User',
            username: sender?.username || 'Unknown',
            avatar: sender?.avatar || '',
            squadmatesCount,
          },
          createdAt: r.createdAt,
        };
      })
    );

    sendSuccess(res, 'Received friend requests retrieved', formatted);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch received requests', 500);
  }
};

/**
 * GET /api/friends/requests/sent
 * Retrieves all outgoing pending requests sent by current user.
 */
export const getSentRequests = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;

    const requests = await FriendRequest.find({
      sender: currentUserId,
      status: 'pending',
    })
      .populate('receiver', '_id name username avatar')
      .sort({ createdAt: -1 });

    const formatted = requests.map((r: any) => ({
      _id: r._id,
      receiver: {
        _id: r.receiver?._id,
        name: r.receiver?.name || r.receiver?.username || 'User',
        username: r.receiver?.username || 'Unknown',
        avatar: r.receiver?.avatar || '',
      },
      status: r.status,
      createdAt: r.createdAt,
    }));

    sendSuccess(res, 'Sent friend requests retrieved', formatted);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch sent requests', 500);
  }
};

/**
 * PATCH /api/friends/requests/:id/accept
 * Accepts a received friend request.
 */
export const acceptFriendRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const { id } = req.params;

    const request = await FriendRequest.findOne({
      _id: id,
      receiver: currentUserId,
      status: 'pending',
    }).populate('sender', 'username');

    if (!request) {
      sendError(res, 'Friend request not found, already processed, or unauthorized', 404);
      return;
    }

    request.status = 'accepted';
    await request.save();
    invalidateUserGraphCache([currentUserId, request.sender?._id]);

    // Notify sender that their request was accepted
    await dispatchNotification({
      userId: request.sender._id,
      senderId: currentUserId,
      title: 'Friend Request Accepted',
      message: `@${req.user!.username} accepted your friend request. You can now message and call each other.`,
      type: 'friend_accepted',
      url: `/profile/${req.user!.username}`,
      metadata: { requestId: request._id, friendId: currentUserId, friendUsername: req.user!.username },
      dedupeKey: `friend-acc-${request._id}`,
    });

    await Promise.all([
      logUserActivity({
        userId: currentUserId,
        category: 'social',
        actionType: 'new_follower',
        title: 'New connection',
        description: `${(request.sender as any)?.name || 'A friend'} is now connected with you.`,
        url: '/friends',
        dedupeKey: `act-friend-${request._id}-recv`,
        timezone: req.user?.timezone || 'Asia/Kolkata',
      }),
      logUserActivity({
        userId: request.sender._id,
        category: 'social',
        actionType: 'new_follower',
        title: 'Friend request accepted',
        description: `${req.user!.name} accepted your friend request.`,
        url: `/profile/${req.user!.username}`,
        dedupeKey: `act-friend-${request._id}-send`,
      }),
    ]);

    sendSuccess(res, 'Friend request accepted successfully!', request);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to accept friend request', 500);
  }
};

/**
 * PATCH /api/friends/requests/:id/reject
 * Rejects a received friend request.
 */
export const rejectFriendRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const { id } = req.params;

    const request = await FriendRequest.findOne({
      _id: id,
      receiver: currentUserId,
      status: 'pending',
    });

    if (!request) {
      sendError(res, 'Friend request not found, already processed, or unauthorized', 404);
      return;
    }

    request.status = 'rejected';
    await request.save();

    sendSuccess(res, 'Friend request rejected', request);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to reject friend request', 500);
  }
};

/**
 * DELETE /api/friends/requests/:id
 * Cancels a pending sent request, or unfriends an accepted friend.
 */
export const deleteFriendRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const { id } = req.params;

    const request = await FriendRequest.findOne({
      _id: id,
      $or: [{ sender: currentUserId }, { receiver: currentUserId }],
    });

    if (!request) {
      sendError(res, 'Friend request or friendship not found', 404);
      return;
    }

    await FriendRequest.findByIdAndDelete(id);
    invalidateUserGraphCache([request.sender, request.receiver]);

    sendSuccess(res, 'Request cancelled / removed successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete friend request', 500);
  }
};

/**
 * GET /api/friends
 * Returns all accepted friends of the current user.
 */
export const getFriends = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;

    const friendships = await FriendRequest.find({
      status: 'accepted',
      $or: [{ sender: currentUserId }, { receiver: currentUserId }],
    })
      .populate('sender', '_id name username avatar')
      .populate('receiver', '_id name username avatar')
      .sort({ updatedAt: -1 })
      .lean();

    const friendEntries = friendships
      .map((f: any) => {
        const isCurrentSender = f.sender?._id?.toString() === currentUserId.toString();
        const friend = isCurrentSender ? f.receiver : f.sender;
        return friend?._id ? { friendship: f, friend } : null;
      })
      .filter(Boolean) as Array<{ friendship: any; friend: any }>;

    // Single batched aggregation eliminates N+1 squadmates count queries
    const friendObjectIds = friendEntries.map((e) => e.friend._id);
    const squadCountMap = new Map<string, number>();

    if (friendObjectIds.length > 0) {
      const friendIdStrSet = new Set(friendObjectIds.map((id) => id.toString()));
      const aggCounts = await FriendRequest.aggregate([
        {
          $match: {
            status: 'accepted',
            $or: [{ sender: { $in: friendObjectIds } }, { receiver: { $in: friendObjectIds } }],
          },
        },
        { $project: { participants: ['$sender', '$receiver'] } },
        { $unwind: '$participants' },
        { $group: { _id: '$participants', count: { $sum: 1 } } },
      ]);
      for (const row of aggCounts) {
        const key = row._id?.toString();
        if (key && friendIdStrSet.has(key)) {
          squadCountMap.set(key, row.count);
        }
      }
    }

    const friendsList = friendEntries.map(({ friendship: f, friend }) => ({
      _id: friend._id,
      name: friend.name || friend.username || 'User',
      username: friend.username || 'Unknown',
      avatar: friend.avatar || '',
      squadmatesCount: squadCountMap.get(friend._id.toString()) || 0,
      friendshipId: f._id,
      friendsSince: f.updatedAt || f.createdAt,
    }));

    sendSuccess(res, 'Friends list retrieved successfully', friendsList);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch friends', 500);
  }
};

/**
 * GET /api/friends/suggestions
 * Disabled: automatic friend suggestions are removed in favor of exact 8-digit User ID search only.
 */
export const getFriendSuggestions = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  sendSuccess(res, 'Friend suggestions are disabled', []);
};
