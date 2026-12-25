import { Response } from 'express';
import mongoose from 'mongoose';
import crypto from 'crypto';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Community } from '../models/Community';
import { CommunityMember } from '../models/CommunityMember';
import { CommunityPost } from '../models/CommunityPost';
import { CommunityEvent } from '../models/CommunityEvent';
import { FriendRequest } from '../models/FriendRequest';
import { uploadBufferToStorage } from '../utils/cloudStorage';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { dispatchNotification } from '../utils/notificationDispatcher';
import { realtimeEngine } from '../utils/realtimeEngine';
import { logUserActivity } from '../services/activityService';

function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-');
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateInviteCode(): string {
  const bytes = crypto.randomBytes(12);
  let token = '';
  for (let i = 0; i < 12; i++) {
    token += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return `HUD-${token.slice(0, 4)}-${token.slice(4, 8)}-${token.slice(8, 12)}`;
}

async function generateUniqueHuddleCode(): Promise<string> {
  for (let attempt = 0; attempt < 25; attempt++) {
    const num = crypto.randomInt(10000000, 100000000);
    const code = String(num);
    const exists = await Community.exists({ huddleCode: code });
    if (!exists) return code;
  }
  return String(Date.now()).slice(-8);
}

async function ensureHuddleCode(comm: any): Promise<string> {
  if (comm.huddleCode && /^\d{8}$/.test(String(comm.huddleCode))) {
    return String(comm.huddleCode);
  }
  const code = await generateUniqueHuddleCode();
  await Community.updateOne({ _id: comm._id }, { $set: { huddleCode: code } });
  return code;
}

function isPlatformAdminUser(user: any): boolean {
  const role = user?.role;
  return role === 'admin' || role === 'super_admin' || role === 'developer';
}

function isInviteExpired(community: any): boolean {
  return Boolean(community.inviteExpiresAt && new Date() > new Date(community.inviteExpiresAt));
}

function isInviteExhausted(community: any): boolean {
  return Boolean(
    community.inviteMaxUses &&
      community.inviteMaxUses > 0 &&
      (community.inviteUsesCount || 0) >= community.inviteMaxUses
  );
}

/**
 * Fetch all accepted friend user IDs for a given user
 */
export async function getAcceptedFriendIds(
  userId: string | mongoose.Types.ObjectId
): Promise<mongoose.Types.ObjectId[]> {
  const friendships = await FriendRequest.find({
    status: 'accepted',
    $or: [{ sender: userId }, { receiver: userId }],
  })
    .select('sender receiver')
    .lean();

  return friendships.map((f) =>
    f.sender.toString() === userId.toString()
      ? (f.receiver as mongoose.Types.ObjectId)
      : (f.sender as mongoose.Types.ObjectId)
  );
}

/**
 * Check if two users are accepted friends
 */
export async function areAcceptedFriends(
  user1: string | mongoose.Types.ObjectId,
  user2: string | mongoose.Types.ObjectId
): Promise<boolean> {
  if (user1.toString() === user2.toString()) return true;
  const count = await FriendRequest.countDocuments({
    status: 'accepted',
    $or: [
      { sender: user1, receiver: user2 },
      { sender: user2, receiver: user1 },
    ],
  });
  return count > 0;
}

/**
 * POST /api/communities
 * Create a new community with Public ON/OFF, profile picture, cover, and invite link
 */
export const createCommunity = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { name, description, category, isPublic, rules, tags } = req.body;

    if (!name || !name.trim()) {
      sendError(res, 'Community name is required', 400);
      return;
    }

    let slug = slugify(name);
    const existing = await Community.findOne({ slug });
    if (existing) {
      slug = `${slug}-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    let avatarUrl = typeof req.body.avatar === 'string' ? req.body.avatar : '';
    let coverUrl = typeof req.body.coverImage === 'string' ? req.body.coverImage : '';

    if (files?.avatar && files.avatar[0]) {
      const uploadRes = await uploadBufferToStorage(files.avatar[0].buffer, {
        folder: 'communities/avatars',
        filename: files.avatar[0].originalname,
        mimetype: files.avatar[0].mimetype,
      });
      avatarUrl = uploadRes.url;
    }

    if (files?.cover && files.cover[0]) {
      const uploadRes = await uploadBufferToStorage(files.cover[0].buffer, {
        folder: 'communities/covers',
        filename: files.cover[0].originalname,
        mimetype: files.cover[0].mimetype,
      });
      coverUrl = uploadRes.url;
    }

    // Strictly reject attempts to create public Huddles — all Huddles are automatically friends-only
    if (isPublic === true || isPublic === 'true' || isPublic === 'on') {
      sendError(res, 'Public Huddles are disabled. All Huddles are automatically friends-only.', 400);
      return;
    }
    const isPublicBool = false;
    const isPrivateBool = true;

    const parsedRules = Array.isArray(rules)
      ? rules
      : typeof rules === 'string' && rules.trim()
      ? rules.split('\n').map((r) => r.trim()).filter(Boolean)
      : ['Be respectful and encouraging', 'Stay on-topic and supportive'];

    const parsedTags = Array.isArray(tags)
      ? tags
      : typeof tags === 'string' && tags.trim()
      ? tags.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

    let inviteCode = generateInviteCode();
    // Ensure uniqueness
    while (await Community.findOne({ inviteCode })) {
      inviteCode = generateInviteCode();
    }
    const huddleCode = await generateUniqueHuddleCode();

    const expiresInHours = Math.min(24 * 90, Math.max(1, Number(req.body.expiresInHours) || 24 * 7));
    const inviteExpiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
    const inviteMaxUses = req.body.maxUses ? Math.max(1, Number(req.body.maxUses)) : null;

    const community = await Community.create({
      name: name.trim(),
      slug,
      description: description ? description.trim() : '',
      category: category ? category.trim() : 'General',
      isPublic: isPublicBool,
      isPrivate: isPrivateBool,
      avatar: avatarUrl,
      coverImage: coverUrl,
      creator: userId,
      rules: parsedRules,
      tags: parsedTags,
      membersCount: 1,
      postsCount: 0,
      huddleCode,
      inviteCode,
      inviteCreatedAt: new Date(),
      inviteExpiresAt,
      inviteMaxUses,
      inviteUsesCount: 0,
      allowMemberDiscussions: true,
      moderatorCanAnnounce: false,
      requireApproval: false,
    });

    // Add creator as Community Creator & Admin
    await CommunityMember.create({
      community: community._id,
      user: userId,
      role: 'creator',
      status: 'active',
      canPostAnnouncements: true,
    });

    sendSuccess(res, 'Community created successfully', { community }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create community', 500);
  }
};

/**
 * PUT /api/communities/:id
 * Update community details, Public ON/OFF privacy, and communication permissions
 */
export const updateCommunity = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const member = await CommunityMember.findOne({ community: commId, user: userId }).lean();
    const isCreator = community.creator.equals(userId);
    const isPlatformAdmin = isPlatformAdminUser(req.user);
    const isCommunityAdmin = member?.role === 'admin' || member?.role === 'creator';

    if (!isCreator && !isCommunityAdmin && !isPlatformAdmin) {
      sendError(res, 'Only the community creator or admins can update this community', 403);
      return;
    }

    const {
      name,
      description,
      category,
      isPublic,
      rules,
      tags,
      allowMemberDiscussions,
      moderatorCanAnnounce,
      requireApproval,
    } = req.body;

    if (name && name.trim()) community.name = name.trim();
    if (description !== undefined) community.description = String(description).trim();
    if (category && category.trim()) community.category = category.trim();

    // Strictly reject attempts to make a Huddle public — all Huddles remain friends-only
    if (isPublic === true || isPublic === 'true' || isPublic === 'on') {
      sendError(res, 'Public Huddles are disabled. All Huddles are automatically friends-only.', 400);
      return;
    }
    community.isPublic = false;
    community.isPrivate = true;

    if (allowMemberDiscussions !== undefined) {
      community.allowMemberDiscussions =
        allowMemberDiscussions === true || allowMemberDiscussions === 'true';
    }
    if (moderatorCanAnnounce !== undefined) {
      community.moderatorCanAnnounce =
        moderatorCanAnnounce === true || moderatorCanAnnounce === 'true';
    }
    if (requireApproval !== undefined) {
      community.requireApproval = requireApproval === true || requireApproval === 'true';
    }

    if (rules !== undefined) {
      community.rules = Array.isArray(rules)
        ? rules
        : typeof rules === 'string'
        ? rules.split('\n').map((r) => r.trim()).filter(Boolean)
        : community.rules;
    }

    if (tags !== undefined) {
      community.tags = Array.isArray(tags)
        ? tags
        : typeof tags === 'string'
        ? tags.split(',').map((t) => t.trim()).filter(Boolean)
        : community.tags;
    }

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    if (files?.avatar && files.avatar[0]) {
      const uploadRes = await uploadBufferToStorage(files.avatar[0].buffer, {
        folder: 'communities/avatars',
        filename: files.avatar[0].originalname,
        mimetype: files.avatar[0].mimetype,
      });
      community.avatar = uploadRes.url;
    } else if (req.body.avatar && typeof req.body.avatar === 'string') {
      community.avatar = req.body.avatar;
    }

    if (files?.cover && files.cover[0]) {
      const uploadRes = await uploadBufferToStorage(files.cover[0].buffer, {
        folder: 'communities/covers',
        filename: files.cover[0].originalname,
        mimetype: files.cover[0].mimetype,
      });
      community.coverImage = uploadRes.url;
    } else if (req.body.coverImage && typeof req.body.coverImage === 'string') {
      community.coverImage = req.body.coverImage;
    }

    await community.save();

    realtimeEngine.sendToCommunity(commId, 'settings_updated', {
      community: {
        _id: community._id,
        name: community.name,
        description: community.description,
        isPublic: community.isPublic,
        allowMemberDiscussions: community.allowMemberDiscussions,
        moderatorCanAnnounce: community.moderatorCanAnnounce,
      },
    });

    sendSuccess(res, 'Community updated successfully', { community });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update community', 500);
  }
};

/**
 * GET /api/communities
 * Browse communities with strict privacy enforcement and tab filtering (my / other / all)
 */
export const getCommunities = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { category, search, tab = 'all' } = req.query;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 20);

    // 1. Fetch user's active community memberships
    const myMemberships = await CommunityMember.find({
      user: userId,
      status: 'active',
    })
      .select('community role isMuted lastReadDiscussionAt lastReadAnnouncementsAt')
      .lean();
    const myCommIds = myMemberships.map((m) => m.community);

    // 2. Fetch accepted friend IDs
    const acceptedFriendIds = await getAcceptedFriendIds(userId);

    // 3. Build query filters based on requested tab
    // STRICT FRIENDS-ONLY RULE: Existing active membership alone never bypasses current accepted friendship.
    // Users only see Huddles they created OR Huddles created by their current accepted friends.
    const allowedCreatorIds = [userId, ...acceptedFriendIds];
    const baseQuery: any = {};
    if (category && category !== 'All') {
      baseQuery.category = category;
    }
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim(), 'i');
      baseQuery.$or = [{ name: regex }, { description: regex }, { category: regex }];
    }

    let finalQuery: any = {};

    if (tab === 'my') {
      finalQuery = {
        ...baseQuery,
        creator: { $in: allowedCreatorIds },
        $or: [{ _id: { $in: myCommIds } }, { creator: userId }],
      };
    } else if (tab === 'other') {
      // Strictly friends-only discovery: ONLY Huddles created by accepted friends (never strangers or pending requests)
      finalQuery = {
        ...baseQuery,
        _id: { $nin: myCommIds },
        creator: { $in: acceptedFriendIds },
      };
    } else {
      finalQuery = {
        ...baseQuery,
        creator: { $in: allowedCreatorIds },
      };
    }

    const total = await Community.countDocuments(finalQuery);
    const communities = await Community.find(finalQuery)
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('creator', 'name username avatar')
      .lean();

    // Map unread counts and membership info
    const myMembershipMap = new Map(myMemberships.map((m) => [m.community.toString(), m]));

    const populated = await Promise.all(
      communities.map(async (comm) => {
        const mem = myMembershipMap.get(comm._id.toString());
        const isCommCreator = comm.creator?._id
          ? comm.creator._id.toString() === userId.toString()
          : comm.creator?.toString() === userId.toString();
        const isMember = isCommCreator || mem?.status === 'active';
        let unreadCount = 0;

        if (isMember && mem) {
          const lastRead = mem.lastReadDiscussionAt || mem.lastReadAnnouncementsAt || new Date(0);
          unreadCount = await CommunityPost.countDocuments({
            community: comm._id,
            author: { $ne: userId },
            createdAt: { $gt: lastRead },
          });
        }

        const ensuredCode = await ensureHuddleCode(comm);
        const safeComm: any = { ...comm, huddleCode: ensuredCode };
        if (!isMember && !isCommCreator) {
          delete safeComm.inviteCode;
        }

        return {
          ...safeComm,
          isMember,
          membershipStatus: isMember ? 'active' : 'none',
          myRole: isCommCreator ? 'creator' : mem?.role || (isMember ? 'member' : null),
          isMuted: mem?.isMuted || false,
          unreadCount,
        };
      })
    );

    // Summary count metrics (respecting current accepted friendship)
    const [myCount, otherCount] = await Promise.all([
      Community.countDocuments({
        creator: { $in: allowedCreatorIds },
        $or: [{ _id: { $in: myCommIds } }, { creator: userId }],
      }),
      Community.countDocuments({
        _id: { $nin: myCommIds },
        creator: { $in: acceptedFriendIds },
      }),
    ]);

    sendSuccess(res, 'Communities retrieved successfully', {
      communities: populated,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      counts: {
        my: myCount,
        other: otherCount,
        total,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve communities', 500);
  }
};

/**
 * GET /api/communities/:slug
 * Retrieve community details by slug with strict privacy verification
 */
export const getCommunityBySlug = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { slug } = req.params;

    const community = await Community.findOne({ slug })
      .populate('creator', 'name username avatar headline')
      .lean();

    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const membership = await CommunityMember.findOne({
      community: community._id,
      user: userId,
    }).lean();

    const isCreator = community.creator._id
      ? community.creator._id.toString() === userId.toString()
      : community.creator.toString() === userId.toString();
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    // Auto-heal creator membership if missing or inactive
    let memberRecord = membership;
    if (isCreator && (!memberRecord || memberRecord.status !== 'active')) {
      memberRecord = await CommunityMember.findOneAndUpdate(
        { community: community._id, user: userId },
        {
          community: community._id,
          user: userId,
          role: 'creator',
          status: 'active',
          canPostAnnouncements: true,
          joinedAt: new Date(),
        },
        { upsert: true, new: true }
      ).lean();
    }

    // STRICT FRIENDS-ONLY PRIVACY GUARD:
    // Only the Huddle creator, current accepted friends of the creator, or platform admins may access details.
    // Existing active membership alone MUST NOT bypass current accepted-friendship authorization.
    const creatorId = community.creator._id ? community.creator._id : community.creator;
    const isAcceptedFriendOfCreator = isCreator || isPlatformAdmin
      ? true
      : await areAcceptedFriends(creatorId, userId);

    if (!isCreator && !isAcceptedFriendOfCreator && !isPlatformAdmin) {
      sendError(
        res,
        'You must be an accepted friend of this Huddle creator to access this Huddle.',
        403
      );
      return;
    }

    // Calculate unread counts for both groups
    let unreadDiscussionsCount = 0;
    let unreadAnnouncementsCount = 0;

    if (memberRecord && memberRecord.status === 'active') {
      const lastDisc = memberRecord.lastReadDiscussionAt || new Date(0);
      const lastAnn = memberRecord.lastReadAnnouncementsAt || new Date(0);

      const [discUnread, annUnread] = await Promise.all([
        CommunityPost.countDocuments({
          community: community._id,
          groupType: 'discussion',
          author: { $ne: userId },
          createdAt: { $gt: lastDisc },
        }),
        CommunityPost.countDocuments({
          community: community._id,
          groupType: 'announcement',
          author: { $ne: userId },
          createdAt: { $gt: lastAnn },
        }),
      ]);
      unreadDiscussionsCount = discUnread;
      unreadAnnouncementsCount = annUnread;
    }

    const isMember = isCreator || memberRecord?.status === 'active';
    const membershipStatus = isCreator ? 'active' : (memberRecord ? memberRecord.status : 'none');
    const myRole = isCreator ? 'creator' : memberRecord?.role || (isMember ? 'member' : null);
    const canPostAnnouncements =
      isCreator ||
      isPlatformAdmin ||
      memberRecord?.role === 'admin' ||
      (memberRecord?.role === 'moderator' && (community.moderatorCanAnnounce || memberRecord.canPostAnnouncements));

    const ensuredCode = await ensureHuddleCode(community);

    sendSuccess(res, 'Community details retrieved', {
      community: {
        ...community,
        huddleCode: ensuredCode,
        isMember,
        membershipStatus,
        myRole,
        canPostAnnouncements,
        isMuted: memberRecord?.isMuted || false,
        unreadDiscussionsCount,
        unreadAnnouncementsCount,
        // Expose inviteCode if member or creator
        inviteCode: isMember || isCreator ? community.inviteCode : undefined,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve community details', 500);
  }
};

/**
 * GET /api/communities/search-by-code?code=12345678
 * Exact 8-digit Huddle code lookup with strict accepted-friendship authorization.
 * - Partial or invalid codes return null (no results).
 * - Non-friends receive 403 Forbidden with ZERO Huddle details exposed.
 * - Creator or accepted friends receive safe Huddle details so they can view or join.
 */
export const searchCommunityByCode = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const rawCode = String(req.query.code || '').trim();

    if (!/^\d{8}$/.test(rawCode)) {
      sendSuccess(res, 'Enter an exact 8-digit Huddle code', { community: null });
      return;
    }

    const community = await Community.findOne({ huddleCode: rawCode })
      .populate('creator', 'name username avatar')
      .lean();

    if (!community) {
      sendSuccess(res, 'No Huddle found with this code', { community: null });
      return;
    }

    const creatorId = (community.creator as any)?._id || community.creator;
    const isCreator = creatorId.toString() === userId.toString();
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    if (!isCreator && !isPlatformAdmin) {
      const isFriend = await areAcceptedFriends(creatorId, userId);
      if (!isFriend) {
        sendError(
          res,
          'Access denied. Only accepted friends of this Huddle creator can view or join it.',
          403
        );
        return;
      }
    }

    const membership = await CommunityMember.findOne({
      community: community._id,
      user: userId,
    }).lean();

    const isMember = isCreator || membership?.status === 'active';

    sendSuccess(res, 'Huddle found', {
      community: {
        _id: community._id,
        name: community.name,
        slug: community.slug,
        description: community.description,
        category: community.category,
        avatar: community.avatar,
        huddleCode: community.huddleCode,
        membersCount: community.membersCount,
        creator: community.creator,
        isMember,
        membershipStatus: isCreator ? 'active' : membership?.status || 'none',
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to search Huddle by code', 500);
  }
};

/**
 * GET /api/communities/invite/:inviteCode
 * Preview community from invite link/code (works for authenticated and unauthenticated visitors)
 */
export const getCommunityByInviteCode = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rawCode = String(req.params.inviteCode || '').trim();
    if (!rawCode) {
      sendError(res, 'Invitation code is required', 400);
      return;
    }

    const community = await Community.findOne({
      inviteCode: { $regex: `^${rawCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    })
      .select(
        'name slug description avatar coverImage category membersCount isPublic isPrivate rules inviteExpiresAt inviteMaxUses inviteUsesCount'
      )
      .populate('creator', 'name username avatar')
      .lean();

    if (!community) {
      sendError(res, 'Invalid invitation code. Please verify the code and try again.', 404);
      return;
    }

    // Friends-only enforcement: non-friends cannot preview Huddle details even with a leaked/old code or prior membership
    const userId = req.user?._id;
    const creatorId = (community.creator as any)?._id || community.creator;
    const isPlatformAdmin = isPlatformAdminUser(req.user);
    if (userId && !isPlatformAdmin && creatorId.toString() !== userId.toString()) {
      const isFriend = await areAcceptedFriends(creatorId, userId);
      if (!isFriend) {
        sendError(res, 'Only accepted friends of the Huddle creator can access this Huddle.', 403);
        return;
      }
    }

    if (isInviteExpired(community)) {
      sendError(res, 'This invitation code has expired. Ask the Huddle admin for a new code.', 410);
      return;
    }

    if (isInviteExhausted(community)) {
      sendError(res, 'This invitation code has reached its maximum number of uses.', 410);
      return;
    }

    sendSuccess(res, 'Invitation preview', { community });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to lookup invitation', 500);
  }
};

/**
 * Shared helper to join a Huddle by validating its invitation code
 */
async function performInviteCodeJoin(req: AuthenticatedRequest, res: Response, rawCode: string): Promise<void> {
  const userId = req.user!._id;
  const trimmedCode = String(rawCode || '').trim();

  if (!trimmedCode) {
    sendError(res, 'Invitation code is required', 400);
    return;
  }

  const community = await Community.findOne({
    inviteCode: { $regex: `^${trimmedCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
  });

  if (!community) {
    sendError(res, 'Invalid invitation code. Please verify the code and try again.', 404);
    return;
  }

  // Strictly require accepted friendship with Huddle creator so non-friends cannot join using an old/leaked code
  if (!community.creator.equals(userId) && !isPlatformAdminUser(req.user)) {
    const isFriend = await areAcceptedFriends(community.creator, userId);
    if (!isFriend) {
      sendError(res, 'Only accepted friends of the Huddle creator can join this Huddle.', 403);
      return;
    }
  }

  if (isInviteExpired(community)) {
    sendError(res, 'This invitation code has expired. Ask the Huddle admin for a new code.', 410);
    return;
  }

  if (isInviteExhausted(community)) {
    sendError(res, 'This invitation code has reached its maximum number of uses.', 410);
    return;
  }

  const existingMember = await CommunityMember.findOne({ community: community._id, user: userId });
  if (existingMember) {
    if (existingMember.status === 'active') {
      sendSuccess(res, 'You are already a member of this Huddle', { community });
      return;
    }
    existingMember.status = 'active';
    existingMember.joinedAt = new Date();
    await existingMember.save();
    community.membersCount += 1;
    community.inviteUsesCount = (community.inviteUsesCount || 0) + 1;
    await community.save();
  } else {
    await CommunityMember.create({
      community: community._id,
      user: userId,
      role: 'member',
      status: 'active',
    });
    community.membersCount += 1;
    community.inviteUsesCount = (community.inviteUsesCount || 0) + 1;
    await community.save();
  }

  realtimeEngine.sendToCommunity(community._id.toString(), 'member_joined', {
    userId,
    name: req.user!.name,
    avatar: req.user!.avatar,
    membersCount: community.membersCount,
  });

  if (!community.creator.equals(userId)) {
    await dispatchNotification({
      userId: community.creator,
      senderId: userId,
      title: 'New Member Joined Huddle',
      message: `${req.user!.name} joined your Huddle "${community.name}" using an invitation code.`,
      type: 'community',
      metadata: { communityId: community._id, slug: community.slug },
      url: `/communities/${community.slug}`,
      dedupeKey: `huddle-join-${community._id}-${userId}`,
    });
  }

  sendSuccess(res, 'Joined Huddle successfully', { community });
}

/**
 * POST /api/communities/invite/:inviteCode/join
 * Join a community via invite code in URL param
 */
export const joinCommunityViaInvite = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    await performInviteCodeJoin(req, res, String(req.params.inviteCode || ''));
  } catch (error: any) {
    sendError(res, error.message || 'Failed to join Huddle via invitation code', 500);
  }
};

/**
 * POST /api/communities/join-by-code
 * Join a private Huddle by submitting { inviteCode } in request body
 */
export const joinCommunityByCode = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const code = req.body?.inviteCode || req.body?.code || '';
    await performInviteCodeJoin(req, res, String(code));
  } catch (error: any) {
    sendError(res, error.message || 'Failed to join Huddle via invitation code', 500);
  }
};

/**
 * POST /api/communities/:id/invite-link/revoke (and /regenerate)
 * Revoke and generate a fresh cryptographically secure invite code with expiry & optional maxUses (Admin only)
 */
export const revokeInviteLink = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const isCreator = community.creator.equals(userId);
    const member = await CommunityMember.findOne({ community: commId, user: userId }).lean();
    const isCommunityAdmin = member?.role === 'admin' || member?.role === 'creator';
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    if (!isCreator && !isCommunityAdmin && !isPlatformAdmin) {
      sendError(res, 'Only Huddle admins can regenerate invitation codes', 403);
      return;
    }

    let newCode = generateInviteCode();
    while (await Community.findOne({ inviteCode: newCode })) {
      newCode = generateInviteCode();
    }

    const expiresInHours = Math.min(24 * 90, Math.max(1, Number(req.body?.expiresInHours) || 24 * 7));
    const maxUses =
      req.body?.maxUses !== undefined && req.body?.maxUses !== null && req.body?.maxUses !== ''
        ? Math.max(1, Number(req.body.maxUses))
        : undefined;

    community.inviteCode = newCode;
    community.inviteCreatedAt = new Date();
    community.inviteExpiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
    community.inviteMaxUses = maxUses;
    community.inviteUsesCount = 0;
    await community.save();

    sendSuccess(res, 'Invitation code regenerated', {
      inviteCode: community.inviteCode,
      inviteExpiresAt: community.inviteExpiresAt,
      inviteMaxUses: community.inviteMaxUses,
      inviteUsesCount: community.inviteUsesCount,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to regenerate invitation code', 500);
  }
};

/**
 * POST /api/communities/:id/join
 * Join a community with strict private invitation code enforcement
 */
export const joinCommunity = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    // STRICT FRIENDS-ONLY HUDDLE ENFORCEMENT:
    // Non-friends (and pending/rejected requests) can NEVER join by guessing an ID or using an old link.
    if (!community.creator.equals(userId) && !isPlatformAdminUser(req.user)) {
      const isFriend = await areAcceptedFriends(community.creator, userId);
      if (!isFriend) {
        sendError(
          res,
          'Only accepted friends of the Huddle creator can join this Huddle.',
          403
        );
        return;
      }

      // If an invite code was provided, validate it is correct and not expired/exhausted
      const providedCode = String(req.body?.inviteCode || '').trim();
      if (providedCode) {
        if (providedCode.toLowerCase() !== String(community.inviteCode || '').toLowerCase()) {
          sendError(res, 'Invalid invitation code.', 403);
          return;
        }
        if (isInviteExpired(community)) {
          sendError(res, 'This invitation code has expired.', 410);
          return;
        }
        if (isInviteExhausted(community)) {
          sendError(res, 'This invitation code has reached its maximum number of uses.', 410);
          return;
        }
        community.inviteUsesCount = (community.inviteUsesCount || 0) + 1;
      }
    }

    const existingMember = await CommunityMember.findOne({ community: commId, user: userId });
    if (existingMember) {
      if (existingMember.status === 'active') {
        sendError(res, 'You are already a member of this community', 400);
        return;
      }
      if (existingMember.status === 'pending') {
        sendError(res, 'Your join request is already pending approval', 400);
        return;
      }
      existingMember.status = 'active';
      existingMember.joinedAt = new Date();
      await existingMember.save();
    } else {
      const status = community.requireApproval ? 'pending' : 'active';
      await CommunityMember.create({
        community: commId,
        user: userId,
        role: 'member',
        status,
      });

      if (status === 'active') {
        community.membersCount += 1;
        await community.save();
      }
    }

    // Realtime member update
    realtimeEngine.sendToCommunity(commId, 'member_joined', {
      userId,
      name: req.user!.name,
      avatar: req.user!.avatar,
      membersCount: community.membersCount,
    });

    // Notify creator
    await dispatchNotification({
      userId: community.creator,
      title: community.requireApproval ? 'New Huddle Join Request' : 'New Huddle Member',
      message: `${req.user!.name} ${community.requireApproval ? 'requested to join' : 'joined'} your Huddle "${community.name}".`,
      type: 'community',
      metadata: { communityId: community._id, slug: community.slug },
      url: `/communities/${community.slug}`,
    });

    sendSuccess(
      res,
      community.requireApproval ? 'Join request submitted for review' : 'Joined community successfully',
      { membersCount: community.membersCount, requireApproval: community.requireApproval }
    );
  } catch (error: any) {
    sendError(res, error.message || 'Failed to join community', 500);
  }
};

/**
 * POST /api/communities/:id/leave
 * Leave a community
 */
export const leaveCommunity = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    if (community.creator.equals(userId)) {
      sendError(res, 'The creator cannot leave their own Huddle. You may transfer ownership or delete it.', 400);
      return;
    }

    const deleted = await CommunityMember.findOneAndDelete({ community: commId, user: userId });
    if (deleted && deleted.status === 'active') {
      community.membersCount = Math.max(0, community.membersCount - 1);
      await community.save();

      realtimeEngine.sendToCommunity(commId, 'member_left', {
        userId,
        membersCount: community.membersCount,
      });
    }

    sendSuccess(res, 'Left community successfully', { membersCount: community.membersCount });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to leave community', 500);
  }
};

/**
 * GET /api/communities/:id/posts
 * Retrieve paginated messages for Announcements or Discussion group
 */
export const getCommunityPosts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const groupType = req.query.groupType === 'announcement' ? 'announcement' : 'discussion';
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, parseInt(req.query.limit as string) || 30);
    const search = req.query.search ? String(req.query.search).trim() : '';

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const isCreator = community.creator.equals(userId);
    const isPlatformAdmin = isPlatformAdminUser(req.user);
    const membership = await CommunityMember.findOne({ community: commId, user: userId, status: 'active' });

    // STRICT PRIVACY ENFORCEMENT: Require active membership AND current accepted friendship with creator
    if (!isCreator && !isPlatformAdmin) {
      const isFriend = await areAcceptedFriends(community.creator, userId);
      if (!membership || !isFriend) {
        sendError(res, 'Only active accepted friends of this Huddle can access messages', 403);
        return;
      }
    }

    const query: any = {
      community: commId,
      groupType,
      isDeleted: { $ne: true },
    };

    if (search) {
      query.content = new RegExp(search, 'i');
    }

    const total = await CommunityPost.countDocuments(query);
    const posts = await CommunityPost.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('author', 'name username avatar')
      .populate({
        path: 'replyTo',
        select: 'content author mediaType fileName',
        populate: { path: 'author', select: 'name username' },
      })
      .populate('reactions.user', 'name username')
      .lean();

    // Reverse to chronological order for chat rendering
    const ordered = posts.reverse();

    sendSuccess(res, 'Community messages retrieved', {
      posts: ordered,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve community messages', 500);
  }
};

/**
 * POST /api/communities/:id/posts
 * Send message to Announcements or Discussion group
 */
export const createCommunityPost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const { content, groupType = 'discussion', replyTo, fileName, fileSize } = req.body;

    const targetGroup = groupType === 'announcement' ? 'announcement' : 'discussion';

    if ((!content || !content.trim()) && !req.file) {
      sendError(res, 'Message text or attachment is required', 400);
      return;
    }

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const isCreator = community.creator.equals(userId);
    const isPlatformAdmin = isPlatformAdminUser(req.user);
    const membership = await CommunityMember.findOne({ community: commId, user: userId, status: 'active' });

    if (!isCreator && !isPlatformAdmin) {
      const isFriend = await areAcceptedFriends(community.creator, userId);
      if (!membership || !isFriend) {
        sendError(res, 'You must be an active accepted friend in this Huddle before posting messages', 403);
        return;
      }
    }

    // PERMISSION CHECKS:
    // A. Announcements Group: Only Creator, Admin, or authorized Moderator can post!
    if (targetGroup === 'announcement') {
      const isCommunityAdmin = membership?.role === 'admin' || membership?.role === 'creator';
      const isAuthorizedMod =
        membership?.role === 'moderator' &&
        (community.moderatorCanAnnounce || membership.canPostAnnouncements);

      if (!isCreator && !isCommunityAdmin && !isAuthorizedMod && !isPlatformAdmin) {
        sendError(res, 'Only community admins or authorized moderators can post in Announcements', 403);
        return;
      }
    }

    // B. Discussion Group: Members can post unless admin paused discussions
    if (targetGroup === 'discussion') {
      const isCommunityAdmin = membership?.role === 'admin' || membership?.role === 'creator';
      const isModerator = membership?.role === 'moderator';

      if (!community.allowMemberDiscussions && !isCreator && !isCommunityAdmin && !isModerator && !isPlatformAdmin) {
        sendError(res, 'Community discussions are currently paused by the admin', 403);
        return;
      }
    }

    let mediaUrl = '';
    let mediaType: 'image' | 'video' | 'audio' | 'document' | 'none' = 'none';
    let detectedFileName = fileName || '';
    let detectedFileSize = Number(fileSize) || 0;

    if (req.file) {
      detectedFileName = detectedFileName || req.file.originalname;
      detectedFileSize = detectedFileSize || req.file.size;

      const mime = req.file.mimetype;
      if (mime.startsWith('image/')) mediaType = 'image';
      else if (mime.startsWith('video/')) mediaType = 'video';
      else if (mime.startsWith('audio/')) mediaType = 'audio';
      else mediaType = 'document';

      const uploadRes = await uploadBufferToStorage(req.file.buffer, {
        folder: `communities/${targetGroup}`,
        filename: req.file.originalname,
        mimetype: req.file.mimetype,
      });
      mediaUrl = uploadRes.url;
    }

    const post = await CommunityPost.create({
      community: commId,
      author: userId,
      groupType: targetGroup,
      content: content ? content.trim() : '',
      mediaUrl,
      mediaType,
      fileName: detectedFileName,
      fileSize: detectedFileSize,
      replyTo: replyTo && mongoose.Types.ObjectId.isValid(replyTo) ? replyTo : null,
      reactions: [],
      isPinned: false,
      isEdited: false,
      isDeleted: false,
    });

    // Update community post counter & timestamp
    community.postsCount += 1;
    await community.save();

    // Populate for response & realtime emission
    const populated = await CommunityPost.findById(post._id)
      .populate('author', 'name username avatar')
      .populate({
        path: 'replyTo',
        select: 'content author mediaType fileName',
        populate: { path: 'author', select: 'name username' },
      })
      .lean();

    // 1. Real-time broadcast to all connected community tabs
    realtimeEngine.sendToCommunity(commId, 'new_message', {
      groupType: targetGroup,
      message: populated,
    });

    // 2. Dispatch in-app and push notifications to community members (asynchronously)
    (async () => {
      try {
        const membersToNotify = await CommunityMember.find({
          community: commId,
          user: { $ne: userId },
          status: 'active',
          isMuted: { $ne: true },
        })
          .select('user')
          .limit(100)
          .lean();

        const notifTitle =
          targetGroup === 'announcement'
            ? `📢 Huddle Board: ${community.name}`
            : `💬 Huddle Chat: ${community.name}`;
        const notifMessage = `${req.user!.name}: ${
          content ? content.slice(0, 80) : `Shared a ${mediaType}`
        }`;

        const creatorFriends = await getAcceptedFriendIds(community.creator);
        const allowedRecipientSet = new Set([
          community.creator.toString(),
          ...creatorFriends.map((id) => id.toString()),
        ]);

        for (const m of membersToNotify) {
          if (!allowedRecipientSet.has(m.user.toString())) continue;
          const isGroupChatMessage = targetGroup === 'discussion';
          dispatchNotification({
            userId: m.user,
            senderId: userId,
            title: notifTitle,
            message: notifMessage,
            type: 'community',
            skipPush: isGroupChatMessage,
            metadata: {
              communityId: community._id,
              slug: community.slug,
              groupType: targetGroup,
              isGroupMessage: isGroupChatMessage,
            },
            url: `/communities/${community.slug}?tab=${targetGroup}`,
          }).catch(() => {});
        }
      } catch (err) {
        // non-blocking
      }
    })();

    sendSuccess(res, 'Message sent successfully', { post: populated }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to send message', 500);
  }
};

/**
 * PUT /api/communities/:id/posts/:postId
 * Edit message text
 */
export const editCommunityPost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const postId = String(req.params.postId);
    const { content } = req.body;

    if (!content || !content.trim()) {
      sendError(res, 'Message text is required', 400);
      return;
    }

    const post = await CommunityPost.findOne({ _id: postId, community: commId });
    if (!post) {
      sendError(res, 'Message not found', 404);
      return;
    }

    const isAuthor = post.author.equals(userId);
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    if (!isAuthor && !isPlatformAdmin) {
      sendError(res, 'You can only edit your own messages', 403);
      return;
    }

    post.content = content.trim();
    post.isEdited = true;
    await post.save();

    const populated = await CommunityPost.findById(post._id)
      .populate('author', 'name username avatar')
      .populate({
        path: 'replyTo',
        select: 'content author mediaType fileName',
        populate: { path: 'author', select: 'name username' },
      })
      .lean();

    realtimeEngine.sendToCommunity(commId, 'message_updated', {
      groupType: post.groupType,
      message: populated,
    });

    sendSuccess(res, 'Message updated successfully', { post: populated });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update message', 500);
  }
};

/**
 * DELETE /api/communities/:id/posts/:postId
 * Delete a message
 */
export const deleteCommunityPost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const postId = String(req.params.postId);

    const post = await CommunityPost.findOne({ _id: postId, community: commId });
    if (!post) {
      sendError(res, 'Message not found', 404);
      return;
    }

    const community = await Community.findById(commId);
    const isAuthor = post.author.equals(userId);
    const isCreator = community?.creator.equals(userId);
    const member = await CommunityMember.findOne({ community: commId, user: userId }).lean();
    const isCommunityAdmin = member?.role === 'admin' || member?.role === 'creator';
    const isModerator = member?.role === 'moderator';
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    if (!isAuthor && !isCreator && !isCommunityAdmin && !isModerator && !isPlatformAdmin) {
      sendError(res, 'You do not have permission to delete this message', 403);
      return;
    }

    post.isDeleted = true;
    post.content = 'This message was deleted';
    post.mediaUrl = '';
    post.mediaType = 'none';
    await post.save();

    realtimeEngine.sendToCommunity(commId, 'message_deleted', {
      groupType: post.groupType,
      postId: post._id,
    });

    sendSuccess(res, 'Message deleted successfully', { postId });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete message', 500);
  }
};

/**
 * POST /api/communities/:id/posts/:postId/react
 * Toggle emoji reaction on message
 */
export const toggleReactCommunityPost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const postId = String(req.params.postId);
    const { emoji } = req.body;

    if (!emoji || !emoji.trim()) {
      sendError(res, 'Emoji is required', 400);
      return;
    }

    const post = await CommunityPost.findOne({ _id: postId, community: commId });
    if (!post) {
      sendError(res, 'Message not found', 404);
      return;
    }

    post.reactions = post.reactions || [];
    const existingIndex = post.reactions.findIndex(
      (r) => r.emoji === emoji && r.user.toString() === userId.toString()
    );

    if (existingIndex >= 0) {
      post.reactions.splice(existingIndex, 1);
    } else {
      post.reactions.push({ emoji: emoji.trim(), user: userId });
    }

    await post.save();

    const populated = await CommunityPost.findById(post._id)
      .populate('reactions.user', 'name username')
      .select('reactions')
      .lean();

    realtimeEngine.sendToCommunity(commId, 'message_reaction', {
      groupType: post.groupType,
      postId: post._id,
      reactions: populated?.reactions || [],
    });

    sendSuccess(res, 'Reaction updated', { reactions: populated?.reactions || [] });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to react to message', 500);
  }
};

/**
 * POST /api/communities/:id/posts/:postId/pin
 * Pin or unpin a message (Admin / Moderator only)
 */
export const togglePinCommunityPost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const postId = String(req.params.postId);

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const isCreator = community.creator.equals(userId);
    const member = await CommunityMember.findOne({ community: commId, user: userId }).lean();
    const isCommunityAdmin = member?.role === 'admin' || member?.role === 'creator';
    const isModerator = member?.role === 'moderator';
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    if (!isCreator && !isCommunityAdmin && !isModerator && !isPlatformAdmin) {
      sendError(res, 'Only community admins or moderators can pin messages', 403);
      return;
    }

    const post = await CommunityPost.findOne({ _id: postId, community: commId });
    if (!post) {
      sendError(res, 'Message not found', 404);
      return;
    }

    post.isPinned = !post.isPinned;
    post.pinnedAt = post.isPinned ? new Date() : undefined;
    post.pinnedBy = post.isPinned ? userId : undefined;
    await post.save();

    realtimeEngine.sendToCommunity(commId, 'message_pinned', {
      groupType: post.groupType,
      postId: post._id,
      isPinned: post.isPinned,
    });

    sendSuccess(res, post.isPinned ? 'Message pinned' : 'Message unpinned', {
      isPinned: post.isPinned,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to toggle pin', 500);
  }
};

/**
 * POST /api/communities/:id/typing
 * Broadcast typing indicator to group
 */
export const broadcastTyping = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const { isTyping, groupType = 'discussion' } = req.body;

    const [community, membership] = await Promise.all([
      Community.findById(commId).select('creator').lean(),
      CommunityMember.findOne({ community: commId, user: userId, status: 'active' }).lean(),
    ]);
    if (!community) {
      sendError(res, 'Huddle not found', 404);
      return;
    }
    if (!community.creator.equals(userId) && !isPlatformAdminUser(req.user)) {
      const isFriend = await areAcceptedFriends(community.creator, userId);
      if (!membership || !isFriend) {
        sendError(res, 'Only active accepted friends can broadcast typing events in this Huddle', 403);
        return;
      }
    }

    realtimeEngine.sendToCommunity(commId, 'user_typing', {
      userId,
      name: req.user!.name,
      isTyping: Boolean(isTyping),
      groupType,
    });

    sendSuccess(res, 'Typing broadcasted', { isTyping: Boolean(isTyping) });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to broadcast typing', 500);
  }
};

/**
 * POST /api/communities/:id/read
 * Mark messages in Announcements or Discussion as read
 */
export const markMessagesRead = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const { groupType = 'discussion' } = req.body;

    const member = await CommunityMember.findOne({ community: commId, user: userId });
    if (member) {
      if (groupType === 'announcement') {
        member.lastReadAnnouncementsAt = new Date();
      } else {
        member.lastReadDiscussionAt = new Date();
      }
      await member.save();
    }

    sendSuccess(res, 'Marked as read', { groupType, readAt: new Date() });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to mark as read', 500);
  }
};

/**
 * GET /api/communities/:id/members
 * Member management list with role, join date, and permissions
 */
export const getCommunityMembers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const isCreator = community.creator.equals(userId);
    const isPlatformAdmin = isPlatformAdminUser(req.user);
    const membership = await CommunityMember.findOne({ community: commId, user: userId, status: 'active' });

    if (!isCreator && !isPlatformAdmin) {
      const isFriend = await areAcceptedFriends(community.creator, userId);
      if (!membership || !isFriend) {
        sendError(res, 'Only active accepted friends can view members of this Huddle', 403);
        return;
      }
    }

    const members = await CommunityMember.find({ community: commId, status: 'active' })
      .populate('user', 'name username avatar headline honorPoints xp')
      .sort({ role: 1, joinedAt: 1 })
      .lean();

    // If requester is Admin or Mod, also return pending join requests
    let pendingRequests: any[] = [];
    const isCommunityAdmin = membership?.role === 'admin' || membership?.role === 'creator' || isCreator;
    if (isCommunityAdmin || isPlatformAdmin) {
      pendingRequests = await CommunityMember.find({ community: commId, status: 'pending' })
        .populate('user', 'name username avatar headline')
        .sort({ createdAt: -1 })
        .lean();
    }

    sendSuccess(res, 'Community members retrieved', {
      members,
      pendingRequests,
      totalMembers: members.length,
      totalPending: pendingRequests.length,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve community members', 500);
  }
};

/**
 * PATCH /api/communities/:id/members/:memberUserId/role
 * Admin updates member role (promote to Moderator / demote to Member)
 */
export const updateMemberRole = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const memberUserId = String(req.params.memberUserId);
    const { role } = req.body;

    if (!['moderator', 'member'].includes(role)) {
      sendError(res, 'Valid role is either "moderator" or "member"', 400);
      return;
    }

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const isCreator = community.creator.equals(userId);
    const member = await CommunityMember.findOne({ community: commId, user: userId }).lean();
    const isCommunityAdmin = member?.role === 'admin' || member?.role === 'creator' || isCreator;
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    if (!isCommunityAdmin && !isPlatformAdmin) {
      sendError(res, 'Only community admins can change member roles', 403);
      return;
    }

    if (community.creator.toString() === memberUserId.toString()) {
      sendError(res, 'Cannot change role of community creator', 400);
      return;
    }

    const targetMember = await CommunityMember.findOne({ community: commId, user: memberUserId });
    if (!targetMember) {
      sendError(res, 'Member not found', 404);
      return;
    }

    targetMember.role = role;
    if (role === 'member') {
      targetMember.canPostAnnouncements = false;
    }
    await targetMember.save();

    // Notify member
    await dispatchNotification({
      userId: memberUserId,
      title: 'Huddle Role Updated',
      message: `Your role in "${community.name}" was changed to ${role === 'moderator' ? 'Huddle Guardian' : role === 'admin' ? 'Huddle Owner' : 'Member'}.`,
      type: 'community',
      metadata: { communityId: community._id, slug: community.slug, newRole: role },
      url: `/communities/${community.slug}`,
    });

    realtimeEngine.sendToCommunity(commId, 'member_role_changed', {
      memberUserId,
      newRole: role,
    });

    sendSuccess(res, `Member role updated to ${role}`, { member: targetMember });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update member role', 500);
  }
};

/**
 * PATCH /api/communities/:id/members/:memberUserId/permissions
 * Admin configures moderator permissions (e.g. canPostAnnouncements)
 */
export const updateMemberPermissions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const memberUserId = String(req.params.memberUserId);
    const { canPostAnnouncements } = req.body;

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const isCreator = community.creator.equals(userId);
    const member = await CommunityMember.findOne({ community: commId, user: userId }).lean();
    const isCommunityAdmin = member?.role === 'admin' || member?.role === 'creator' || isCreator;
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    if (!isCommunityAdmin && !isPlatformAdmin) {
      sendError(res, 'Only community admins can configure moderator permissions', 403);
      return;
    }

    const targetMember = await CommunityMember.findOne({ community: commId, user: memberUserId });
    if (!targetMember) {
      sendError(res, 'Member not found', 404);
      return;
    }

    if (canPostAnnouncements !== undefined) {
      targetMember.canPostAnnouncements = Boolean(canPostAnnouncements);
    }
    await targetMember.save();

    sendSuccess(res, 'Member permissions updated', { member: targetMember });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update member permissions', 500);
  }
};

/**
 * DELETE /api/communities/:id/members/:memberUserId
 * Admin or Moderator removes a member from the community
 */
export const removeMember = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const memberUserId = String(req.params.memberUserId);

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    if (community.creator.toString() === memberUserId.toString()) {
      sendError(res, 'Cannot remove the community creator', 400);
      return;
    }

    const isCreator = community.creator.equals(userId);
    const member = await CommunityMember.findOne({ community: commId, user: userId }).lean();
    const isCommunityAdmin = member?.role === 'admin' || member?.role === 'creator' || isCreator;
    const isModerator = member?.role === 'moderator';
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    if (!isCommunityAdmin && !isModerator && !isPlatformAdmin) {
      sendError(res, 'Only community admins or moderators can remove members', 403);
      return;
    }

    const targetMember = await CommunityMember.findOne({ community: commId, user: memberUserId });
    if (!targetMember) {
      sendError(res, 'Member not found', 404);
      return;
    }

    // Moderators cannot remove Admins or other Moderators
    if (isModerator && !isCommunityAdmin && (targetMember.role === 'admin' || targetMember.role === 'moderator')) {
      sendError(res, 'Moderators cannot remove admins or other moderators', 403);
      return;
    }

    await CommunityMember.findOneAndDelete({ community: commId, user: memberUserId });
    community.membersCount = Math.max(0, community.membersCount - 1);
    await community.save();

    // Notify removed member
    await dispatchNotification({
      userId: memberUserId,
      title: 'Removed from Huddle',
      message: `You were removed from "${community.name}".`,
      type: 'community',
      metadata: { communityId: community._id },
    });

    realtimeEngine.sendToCommunity(commId, 'member_removed', {
      memberUserId,
      membersCount: community.membersCount,
    });

    sendSuccess(res, 'Member removed successfully', { membersCount: community.membersCount });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to remove member', 500);
  }
};

/**
 * POST /api/communities/:id/join-requests/:requestId/approve
 * Approve pending join request
 */
export const approveJoinRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const requestId = String(req.params.requestId);

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const isCreator = community.creator.equals(userId);
    const member = await CommunityMember.findOne({ community: commId, user: userId }).lean();
    const isCommunityAdmin = member?.role === 'admin' || member?.role === 'creator' || isCreator;
    const isModerator = member?.role === 'moderator';
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    if (!isCommunityAdmin && !isModerator && !isPlatformAdmin) {
      sendError(res, 'Only community admins or moderators can approve join requests', 403);
      return;
    }

    const pendingMember = await CommunityMember.findOne({ _id: requestId, community: commId, status: 'pending' });
    if (!pendingMember) {
      sendError(res, 'Join request not found', 404);
      return;
    }

    pendingMember.status = 'active';
    pendingMember.joinedAt = new Date();
    await pendingMember.save();

    community.membersCount += 1;
    await community.save();

    // Notify approved user
    await dispatchNotification({
      userId: pendingMember.user,
      title: 'Huddle Request Approved!',
      message: `Your request to join "${community.name}" was approved!`,
      type: 'community',
      metadata: { communityId: community._id, slug: community.slug },
      url: `/communities/${community.slug}`,
    });

    sendSuccess(res, 'Join request approved', { member: pendingMember });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to approve join request', 500);
  }
};

/**
 * POST /api/communities/:id/join-requests/:requestId/reject
 * Reject pending join request
 */
export const rejectJoinRequest = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const requestId = String(req.params.requestId);

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    const isCreator = community.creator.equals(userId);
    const member = await CommunityMember.findOne({ community: commId, user: userId }).lean();
    const isCommunityAdmin = member?.role === 'admin' || member?.role === 'creator' || isCreator;
    const isModerator = member?.role === 'moderator';
    const isPlatformAdmin = isPlatformAdminUser(req.user);

    if (!isCommunityAdmin && !isModerator && !isPlatformAdmin) {
      sendError(res, 'Only community admins or moderators can reject join requests', 403);
      return;
    }

    const pendingMember = await CommunityMember.findOneAndDelete({ _id: requestId, community: commId, status: 'pending' });
    if (!pendingMember) {
      sendError(res, 'Join request not found', 404);
      return;
    }

    // Notify rejected user
    await dispatchNotification({
      userId: pendingMember.user,
      title: 'Huddle Request Update',
      message: `Your request to join "${community.name}" was declined.`,
      type: 'community',
      metadata: { communityId: community._id },
    });

    sendSuccess(res, 'Join request rejected');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to reject join request', 500);
  }
};

/**
 * POST /api/communities/:id/invite-friends
 * Send community invitations to selected friends
 */
export const inviteFriends = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const friendUserIds = req.body.friendUserIds || req.body.friendIds;

    if (!Array.isArray(friendUserIds) || friendUserIds.length === 0) {
      sendError(res, 'Please provide a list of friend IDs to invite', 400);
      return;
    }

    const community = await Community.findById(commId);
    if (!community) {
      sendError(res, 'Community not found', 404);
      return;
    }

    // Verify requesting user is a member
    const membership = await CommunityMember.findOne({ community: commId, user: userId, status: 'active' });
    const isCreator = community.creator.equals(userId);
    if (!membership && !isCreator) {
      sendError(res, 'You must be a community member to invite friends', 403);
      return;
    }

    // Ensure an active non-expired invite code exists before sending invitations
    if (!community.inviteCode || isInviteExpired(community)) {
      let freshCode = generateInviteCode();
      while (await Community.findOne({ inviteCode: freshCode })) {
        freshCode = generateInviteCode();
      }
      community.inviteCode = freshCode;
      community.inviteCreatedAt = new Date();
      community.inviteExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      community.inviteUsesCount = 0;
      await community.save();
    }

    let sentCount = 0;
    for (const friendId of friendUserIds) {
      if (!mongoose.Types.ObjectId.isValid(String(friendId))) continue;
      // Only invite accepted friends
      const isFriend = await areAcceptedFriends(userId, friendId);
      if (!isFriend) continue;

      // Check if already member
      const isAlready = await CommunityMember.findOne({ community: commId, user: friendId, status: 'active' });
      if (!isAlready) {
        await dispatchNotification({
          userId: friendId,
          senderId: userId,
          title: 'Huddle Invitation',
          message: `${req.user!.name} invited you to the "${community.name}" huddle.`,
          type: 'huddle_invite',
          metadata: {
            communityId: community._id,
            slug: community.slug,
            inviteCode: community.inviteCode,
            inviteExpiresAt: community.inviteExpiresAt,
          },
          url: `/communities/join/${community.inviteCode}`,
          dedupeKey: `huddle-invite-${community._id}-${friendId}-${community.inviteCode}`,
        });
        logUserActivity({
          userId: friendId,
          category: 'platform',
          actionType: 'huddle_invite',
          title: 'Huddle invitation',
          description: `${req.user!.name} invited you to "${community.name}".`,
          url: `/communities/join/${community.inviteCode}`,
          dedupeKey: `act-huddle-${community._id}-${friendId}-${community.inviteCode}`,
          metadata: { communityId: community._id, slug: community.slug },
        }).catch(() => {});
        sentCount += 1;
      }
    }

    sendSuccess(res, `Invitations sent to ${sentCount} friends`, { sentCount });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to send friend invitations', 500);
  }
};

/**
 * PATCH /api/communities/:id/notifications
 * Mute or unmute notifications for a community
 */
export const toggleCommunityNotifications = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const commId = String(req.params.id);
    const { isMuted } = req.body;

    const member = await CommunityMember.findOne({ community: commId, user: userId });
    if (!member) {
      sendError(res, 'You are not a member of this community', 404);
      return;
    }

    member.isMuted = isMuted !== undefined ? Boolean(isMuted) : !member.isMuted;
    await member.save();

    sendSuccess(res, `Notifications ${member.isMuted ? 'muted' : 'unmuted'}`, {
      isMuted: member.isMuted,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to toggle notifications', 500);
  }
};

/**
 * Compatibility: Toggle like on a community post
 */
export const toggleLikeCommunityPost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { postId } = req.params;
    const post = await CommunityPost.findById(postId);
    if (!post) {
      sendError(res, 'Post not found', 404);
      return;
    }

    post.likesCount = (post.likesCount || 0) + 1;
    await post.save();

    sendSuccess(res, 'Post reaction updated', { likesCount: post.likesCount });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to react to post', 500);
  }
};

/**
 * Legacy events stub (preserves backwards compatibility without challenges)
 */
export const getCommunityEvents = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    sendSuccess(res, 'Community events retrieved', { events: [] });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve events', 500);
  }
};

export const createCommunityEvent = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    sendSuccess(res, 'Events functionality is replaced by Announcements & Discussions', {}, 200);
  } catch (error: any) {
    sendError(res, error.message, 500);
  }
};

export const joinCommunityEvent = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    sendSuccess(res, 'Joined', {}, 200);
  } catch (error: any) {
    sendError(res, error.message, 500);
  }
};
