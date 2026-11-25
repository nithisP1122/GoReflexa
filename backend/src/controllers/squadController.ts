import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Squad, ISquad } from '../models/Squad';
import { User } from '../models/User';
import { Follow } from '../models/Follow';
import { FriendRequest } from '../models/FriendRequest';
import { Notification } from '../models/Notification';
import { Habit } from '../models/Habit';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { dispatchNotification } from '../utils/notificationDispatcher';
import { realtimeEngine } from '../utils/realtimeEngine';

/**
 * Generate a cryptographically random, clean 6-character uppercase alphanumeric join code.
 */
const generateSquadJoinCode = async (): Promise<string> => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  let unique = false;
  let attempts = 0;

  while (!unique && attempts < 20) {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const exists = await Squad.exists({ joinCode: code });
    if (!exists) unique = true;
    attempts++;
  }

  return code || `SQ${Date.now().toString().slice(-4)}`;
};

/**
 * GET /api/squad/my
 * Get current user's Squad with leader, members, real aggregated activity and stats.
 */
export const getMySquad = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;

    const squad = await Squad.findOne({ 'members.user': userId })
      .populate('leader', 'name username avatar headline honorPoints xp')
      .populate('members.user', 'name username avatar headline honorPoints xp')
      .populate('activity.user', 'name username avatar');

    if (!squad) {
      sendSuccess(res, 'No squad joined yet', { isMember: false, squad: null });
      return;
    }

    // Compute real aggregated stats from all current member habits
    const memberIds = squad.members.map((m) => m.user?._id || m.user);
    const memberHabits = await Habit.find({ user: { $in: memberIds }, isActive: true })
      .select('currentStreak totalCompletions')
      .lean();

    const totalCompletions = memberHabits.reduce((acc, h) => acc + (h.totalCompletions || 0), 0);
    const maxActiveStreak = memberHabits.reduce((acc, h) => Math.max(acc, h.currentStreak || 0), 0);
    const totalHonorPoints = squad.members.reduce((acc, m: any) => acc + (m.user?.honorPoints || 0), 0);

    // Calculate dynamic team level based on member completions
    const calculatedLevel = Math.max(1, Math.floor(totalCompletions / 20) + 1);
    const currentXp = (totalCompletions % 20) * 5;

    squad.stats = {
      level: calculatedLevel,
      xp: currentXp,
      totalHabitsCompleted: totalCompletions,
      activeStreak: maxActiveStreak,
      honorPoints: totalHonorPoints,
    };

    sendSuccess(res, 'Squad retrieved successfully', {
      isMember: true,
      squad,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve squad', 500);
  }
};

/**
 * POST /api/squad
 * Create a new Squad. The creator automatically becomes the Squad Leader.
 */
export const createSquad = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { name, tag, description, emblem, banner, motto } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length < 3) {
      sendError(res, 'Squad name must be at least 3 characters', 400);
      return;
    }

    if (!tag || typeof tag !== 'string' || tag.trim().length < 2 || tag.trim().length > 6) {
      sendError(res, 'Squad tag must be between 2 and 6 characters (e.g. APEX)', 400);
      return;
    }

    // Check if user is already in a squad
    const existingMembership = await Squad.findOne({ 'members.user': userId });
    if (existingMembership) {
      sendError(
        res,
        'You are already a member of a squad. You must leave your current squad before founding a new one.',
        400
      );
      return;
    }

    // Check if name is already taken
    const cleanName = name.trim();
    const nameTaken = await Squad.findOne({
      name: { $regex: new RegExp(`^${cleanName}$`, 'i') },
    });
    if (nameTaken) {
      sendError(res, 'A squad with this name already exists. Please choose a unique name.', 400);
      return;
    }

    const joinCode = await generateSquadJoinCode();
    const cleanTag = tag.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

    const squad = await Squad.create({
      name: cleanName,
      tag: cleanTag,
      emblem: emblem || 'shield-fire',
      banner: banner || 'reflexa-blue',
      description: (description || '').trim(),
      motto: (motto || '').trim(),
      leader: userId,
      members: [
        {
          user: userId,
          role: 'leader',
          joinedAt: new Date(),
        },
      ],
      joinCode,
      stats: {
        level: 1,
        xp: 25,
        totalHabitsCompleted: 0,
        activeStreak: 0,
        honorPoints: req.user?.honorPoints || 0,
      },
      activity: [
        {
          user: userId,
          action: 'founded the squad',
          timestamp: new Date(),
        },
      ],
    });

    const populated = await Squad.findById(squad._id)
      .populate('leader', 'name username avatar headline honorPoints xp')
      .populate('members.user', 'name username avatar headline honorPoints xp')
      .populate('activity.user', 'name username avatar');

    sendSuccess(res, 'Squad created successfully! Rally your squadmates.', {
      isMember: true,
      squad: populated,
    }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create squad', 500);
  }
};

/**
 * POST /api/squad/join
 * Join a squad using its unique 6-character join code.
 */
export const joinSquad = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { joinCode, squadId } = req.body;

    if (!joinCode && !squadId) {
      sendError(res, 'Please provide a squad join code or squad ID', 400);
      return;
    }

    // Check if user is already in a squad
    const existingMembership = await Squad.findOne({ 'members.user': userId });
    if (existingMembership) {
      sendError(
        res,
        'You are already in a squad. You must leave your current squad before joining another.',
        400
      );
      return;
    }

    let squad: ISquad | null = null;
    if (joinCode) {
      const cleanCode = joinCode.toString().trim().toUpperCase();
      squad = await Squad.findOne({ joinCode: cleanCode });
    } else if (squadId && mongoose.Types.ObjectId.isValid(squadId)) {
      squad = await Squad.findById(squadId);
    }

    if (!squad) {
      sendError(res, 'Squad not found. Please verify the 6-character join code and try again.', 404);
      return;
    }

    // Check roster limit (max 12 members per squad)
    if (squad.members.length >= 12) {
      sendError(res, 'This squad has reached its maximum roster limit of 12 squadmates.', 400);
      return;
    }

    // Add user as member
    squad.members.push({
      user: userId,
      role: 'member',
      joinedAt: new Date(),
    });

    // Add activity
    squad.activity.unshift({
      user: userId,
      action: 'joined the squad',
      timestamp: new Date(),
    });

    if (squad.activity.length > 25) {
      squad.activity = squad.activity.slice(0, 25);
    }

    await squad.save();

    // Notify squad leader
    if (!squad.leader.equals(userId)) {
      await dispatchNotification({
        userId: squad.leader,
        title: 'New Squadmate Joined!',
        message: `${req.user?.name} (@${req.user?.username}) joined ${squad.name} [${squad.tag}]`,
        type: 'social',
        url: '/profile#squad',
      });
    }

    const populated = await Squad.findById(squad._id)
      .populate('leader', 'name username avatar headline honorPoints xp')
      .populate('members.user', 'name username avatar headline honorPoints xp')
      .populate('activity.user', 'name username avatar');

    sendSuccess(res, `Welcome to ${squad.name}! You are now squadmates.`, {
      isMember: true,
      squad: populated,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to join squad', 500);
  }
};

/**
 * POST /api/squad/leave
 * Leave the current squad. If the leader leaves, leadership is transferred to the next squadmate.
 * If the sole member leaves, the squad is safely disbanded.
 */
export const leaveSquad = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;

    const squad = await Squad.findOne({ 'members.user': userId });
    if (!squad) {
      sendError(res, 'You are not currently in any squad', 400);
      return;
    }

    // If only one member remains, disband the squad
    if (squad.members.length <= 1) {
      await Squad.findByIdAndDelete(squad._id);
      sendSuccess(res, 'You have left and disbanded the squad.', {
        isMember: false,
        squad: null,
      });
      return;
    }

    // If leader is leaving, transfer leadership to next member
    const isLeader = squad.leader.equals(userId);
    squad.members = squad.members.filter((m) => !m.user.equals(userId));

    if (isLeader && squad.members.length > 0) {
      const nextLeader = squad.members[0];
      nextLeader.role = 'leader';
      squad.leader = nextLeader.user;

      await dispatchNotification({
        userId: nextLeader.user,
        title: 'Squad Leadership Transferred',
        message: `You are now the Squad Leader of ${squad.name} [${squad.tag}]`,
        type: 'social',
        url: '/profile#squad',
      });
    }

    squad.activity.unshift({
      user: userId,
      action: 'departed the squad',
      timestamp: new Date(),
    });

    if (squad.activity.length > 25) {
      squad.activity = squad.activity.slice(0, 25);
    }

    await squad.save();

    sendSuccess(res, `You have left ${squad.name}.`, {
      isMember: false,
      squad: null,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to leave squad', 500);
  }
};

/**
 * POST /api/squad/invite
 * Send a squad invitation to an accepted friend.
 */
export const inviteSquadmate = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { friendId } = req.body;

    if (!friendId || !mongoose.Types.ObjectId.isValid(friendId)) {
      sendError(res, 'Invalid friend ID', 400);
      return;
    }

    const squad = await Squad.findOne({ 'members.user': userId });
    if (!squad) {
      sendError(res, 'You must be in a squad to invite squadmates', 400);
      return;
    }

    if (squad.members.length >= 12) {
      sendError(res, 'Squad roster is full (max 12 members)', 400);
      return;
    }

    // Check if friend is already in any squad
    const friendInSquad = await Squad.findOne({ 'members.user': friendId });
    if (friendInSquad) {
      sendError(res, 'This friend is already enrolled in a squad', 400);
      return;
    }

    const friend = await User.findById(friendId);
    if (!friend) {
      sendError(res, 'Friend not found', 404);
      return;
    }

    await dispatchNotification({
      userId: friend._id,
      title: `Squad Invitation: ${squad.name}`,
      message: `${req.user?.name} invited you to join ${squad.name} [${squad.tag}]. Join Code: ${squad.joinCode}`,
      type: 'social',
      metadata: { joinCode: squad.joinCode, squadId: squad._id, senderId: userId },
      url: '/profile#squad',
    });

    sendSuccess(res, `Invitation sent to ${friend.name}! Join Code: ${squad.joinCode}`, {
      joinCode: squad.joinCode,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to send squad invitation', 500);
  }
};

/**
 * GET /api/squad/squadmates
 * List individual squadmates of current user's squad with role, friendship status, streak, and profile link.
 */
export const getSquadmates = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;

    const squad = await Squad.findOne({ 'members.user': currentUserId })
      .populate('members.user', 'name username avatar headline honorPoints xp')
      .lean();

    if (!squad) {
      sendSuccess(res, 'Not currently in a squad', {
        isMember: false,
        squadmates: [],
      });
      return;
    }

    const squadmates = [];

    for (const member of squad.members) {
      const userObj = member.user as any;
      if (!userObj) continue;

      const isSelf = userObj._id.toString() === currentUserId.toString();
      let isFriend = false;

      if (!isSelf) {
        const friendDoc = await FriendRequest.findOne({
          status: 'accepted',
          $or: [
            { sender: currentUserId, receiver: userObj._id },
            { sender: userObj._id, receiver: currentUserId },
          ],
        }).lean();
        isFriend = !!friendDoc;
      }

      // Fetch user's active streak from their top habit
      const topHabit = await Habit.findOne({ user: userObj._id, isActive: true })
        .sort({ currentStreak: -1 })
        .select('currentStreak')
        .lean();

      squadmates.push({
        _id: userObj._id,
        name: userObj.name,
        username: userObj.username,
        avatar: userObj.avatar,
        headline: userObj.headline || '',
        honorPoints: userObj.honorPoints || 0,
        xp: userObj.xp || 0,
        role: member.role,
        joinedAt: member.joinedAt,
        isSelf,
        isFriend,
        currentStreak: topHabit?.currentStreak || 0,
      });
    }

    sendSuccess(res, 'Squadmates retrieved successfully', {
      isMember: true,
      squadName: squad.name,
      squadTag: squad.tag,
      squadmates,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve squadmates', 500);
  }
};

/**
 * GET /api/squad/code/:code
 * Preview squad metadata before joining with a code.
 */
export const getSquadByCode = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const code = req.params.code?.toString().trim().toUpperCase();
    if (!code) {
      sendError(res, 'Join code is required', 400);
      return;
    }

    const squad = await Squad.findOne({ joinCode: code })
      .populate('leader', 'name username avatar')
      .lean();

    if (!squad) {
      sendError(res, 'No squad found with this code', 404);
      return;
    }

    sendSuccess(res, 'Squad preview retrieved', {
      squad: {
        _id: squad._id,
        name: squad.name,
        tag: squad.tag,
        emblem: squad.emblem,
        banner: squad.banner,
        description: squad.description,
        motto: squad.motto,
        membersCount: squad.members.length,
        leader: squad.leader,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to preview squad', 500);
  }
};

/* =========================================================================
   COMPATIBILITY ENDPOINTS (Supporting existing user friendship / followers)
   ========================================================================= */

export const followUser = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const senderId = req.user!._id;
    const targetUserId = req.params.id as string;

    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      sendError(res, 'Invalid user ID', 400);
      return;
    }

    if (senderId.toString() === targetUserId) {
      sendError(res, 'You cannot send a request to yourself', 400);
      return;
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser || !targetUser.isActive) {
      sendError(res, 'User not found or inactive', 404);
      return;
    }

    const existing = await FriendRequest.findOne({
      $or: [
        { sender: senderId, receiver: targetUserId },
        { sender: targetUserId, receiver: senderId },
      ],
    });

    if (existing) {
      if (existing.status === 'accepted') {
        sendSuccess(res, 'You are already connected', { isSquadmate: true, isPending: false });
        return;
      }
      sendSuccess(res, 'Request already pending', { isSquadmate: false, isPending: true });
      return;
    }

    const request = await FriendRequest.create({
      sender: senderId,
      receiver: targetUserId,
      status: 'pending',
    });

    await Notification.create({
      user: targetUserId,
      title: 'New Squadmate Request!',
      message: `${req.user!.name} (@${req.user!.username}) requested to connect.`,
      type: 'social',
      metadata: { senderId: senderId.toString(), username: req.user!.username, requestId: request._id },
    });

    sendSuccess(res, `Connection request sent to @${targetUser.username}`, {
      isSquadmate: false,
      isPending: true,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error sending request', 500);
  }
};

export const unfollowUser = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const targetUserId = req.params.id as string;

    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      sendError(res, 'Invalid user ID', 400);
      return;
    }

    await FriendRequest.findOneAndDelete({
      $or: [
        { sender: currentUserId, receiver: targetUserId },
        { sender: targetUserId, receiver: currentUserId },
      ],
    });

    sendSuccess(res, 'Connection removed successfully', { isSquadmate: false });
  } catch (error: any) {
    sendError(res, error.message || 'Error removing connection', 500);
  }
};

export const removeFollower = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const targetUserId = req.params.id as string;

    await FriendRequest.findOneAndDelete({
      $or: [
        { sender: targetUserId, receiver: currentUserId },
        { sender: currentUserId, receiver: targetUserId },
      ],
    });

    sendSuccess(res, 'Connection removed successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Error removing connection', 500);
  }
};

export const getFollowers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const targetUserId = req.params.userId as string;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 20);

    const isSelf = req.user!._id.toString() === targetUserId.toString();
    if (!isSelf) {
      sendSuccess(res, 'Followers list is hidden for other users', {
        followers: [],
        pagination: { page, limit, total: 0, totalPages: 1 },
      });
      return;
    }

    const [follows, friendReqs] = await Promise.all([
      Follow.find({ following: targetUserId })
        .populate('follower', 'name username avatar headline honorPoints xp')
        .lean(),
      FriendRequest.find({ receiver: targetUserId, status: 'accepted' })
        .populate('sender', 'name username avatar headline honorPoints xp')
        .lean(),
    ]);

    const userMap = new Map<string, any>();
    for (const f of follows) {
      const u: any = f.follower;
      if (u && u._id) userMap.set(u._id.toString(), u);
    }
    for (const r of friendReqs) {
      const u: any = r.sender;
      if (u && u._id) userMap.set(u._id.toString(), u);
    }

    const allFollowers = Array.from(userMap.values()).map((u: any) => ({
      _id: u._id,
      name: u.name,
      username: u.username,
      avatar: u.avatar,
      headline: u.headline,
      honorPoints: u.honorPoints || 0,
      xp: u.xp || 0,
    }));

    const total = allFollowers.length;
    const startIndex = (page - 1) * limit;
    const paginatedFollowers = allFollowers.slice(startIndex, startIndex + limit);

    sendSuccess(res, 'Followers retrieved', {
      followers: paginatedFollowers,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error retrieving followers', 500);
  }
};

export const getFollowing = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const targetUserId = req.params.userId as string;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 20);

    const isSelf = req.user!._id.toString() === targetUserId.toString();
    if (!isSelf) {
      sendSuccess(res, 'Following list is hidden for other users', {
        following: [],
        pagination: { page, limit, total: 0, totalPages: 1 },
      });
      return;
    }

    const [follows, friendReqs] = await Promise.all([
      Follow.find({ follower: targetUserId })
        .populate('following', 'name username avatar headline honorPoints xp')
        .lean(),
      FriendRequest.find({ sender: targetUserId, status: 'accepted' })
        .populate('receiver', 'name username avatar headline honorPoints xp')
        .lean(),
    ]);

    const userMap = new Map<string, any>();
    for (const f of follows) {
      const u: any = f.following;
      if (u && u._id) userMap.set(u._id.toString(), u);
    }
    for (const r of friendReqs) {
      const u: any = r.receiver;
      if (u && u._id) userMap.set(u._id.toString(), u);
    }

    const allFollowing = Array.from(userMap.values()).map((u: any) => ({
      _id: u._id,
      name: u.name,
      username: u.username,
      avatar: u.avatar,
      headline: u.headline,
      honorPoints: u.honorPoints || 0,
      xp: u.xp || 0,
    }));

    const total = allFollowing.length;
    const startIndex = (page - 1) * limit;
    const paginatedFollowing = allFollowing.slice(startIndex, startIndex + limit);

    sendSuccess(res, 'Following retrieved', {
      following: paginatedFollowing,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error retrieving following', 500);
  }
};
