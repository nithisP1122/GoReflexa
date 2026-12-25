import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Story } from '../models/Story';
import { UserStreak } from '../models/UserStreak';
import { Follow } from '../models/Follow';
import { uploadBufferToStorage } from '../utils/cloudStorage';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { dispatchNotification } from '../utils/notificationDispatcher';
import { getAcceptedFriendIds, getBlockedUserIds, areFriends } from './socialController';

/**
 * POST /api/stories
 * Create and publish a 24-hour ephemeral story.
 */
export const createStory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { caption = '' } = req.body;
    // Public stories are disabled; all stories are strictly friends-only
    const privacy = 'friends';

    if (!req.file) {
      sendError(res, 'Please provide an image or video for your story', 400);
      return;
    }

    const isVideo = req.file.mimetype.startsWith('video/');
    const uploadRes = await uploadBufferToStorage(req.file.buffer, {
      folder: isVideo ? 'stories/videos' : 'stories/photos',
      filename: req.file.originalname,
      mimetype: req.file.mimetype,
    });

    // Automatically expires in exactly 24 hours
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const story = await Story.create({
      user: userId,
      mediaUrl: uploadRes.url,
      mediaType: isVideo ? 'video' : 'image',
      caption,
      privacy,
      expiresAt,
    });

    const populated = await Story.findById(story._id).populate('user', 'name username avatar');

    // Notify accepted non-blocked friends that a new Moment/Story was uploaded
    const [friendIds, blockedIds] = await Promise.all([
      getAcceptedFriendIds(userId),
      getBlockedUserIds(userId),
    ]);
    const blockedSet = new Set(blockedIds.map((b) => b.toString()));
    const eligibleFriends = friendIds.filter(
      (fid) => !fid.equals(userId) && !blockedSet.has(fid.toString())
    );
    await Promise.allSettled(
      eligibleFriends.slice(0, 50).map((fid) =>
        dispatchNotification({
          userId: fid,
          senderId: userId,
          title: 'New Moment',
          message: `${req.user?.name || req.user?.username || 'A friend'} uploaded a new Moment`,
          type: 'social',
          metadata: { storyId: story._id, sender: userId },
          url: '/feed',
          dedupeKey: `new-story-${story._id}-${fid}`,
        })
      )
    );

    sendSuccess(res, 'Story published successfully (active for 24 hours)', { story: populated }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create story', 500);
  }
};

/**
 * GET /api/stories/active
 * Retrieve active (unexpired) stories grouped by user.
 */
export const getActiveStories = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const now = new Date();

    const [blockedIds, friendIds] = await Promise.all([
      getBlockedUserIds(userId),
      getAcceptedFriendIds(userId),
    ]);

    const blockedIdStrs = new Set(blockedIds.map((b) => b.toString()));
    const allowedIds = [...friendIds.filter((id) => !blockedIdStrs.has(id.toString())), userId];

    // Active unexpired stories (strictly for self and accepted friends, excluding blocked users)
    const stories = await Story.find({
      user: { $in: allowedIds },
      expiresAt: { $gt: now },
      isDeleted: false,
    })
      .select('user mediaUrl mediaType caption expiresAt viewers.user createdAt')
      .sort({ createdAt: 1 })
      .populate('user', 'name username avatar')
      .lean();

    // Group stories by user without transmitting raw viewers arrays over the wire
    const userStoryMap = new Map<string, { user: any; stories: any[]; hasUnviewed: boolean }>();
    const viewerIdStr = userId.toString();

    for (const story of stories) {
      const storyUserId = (story.user as any)._id.toString();
      const viewersList = Array.isArray(story.viewers) ? story.viewers : [];
      const hasViewed = viewersList.some((v: any) => v.user?.toString() === viewerIdStr);

      if (!userStoryMap.has(storyUserId)) {
        userStoryMap.set(storyUserId, {
          user: story.user,
          stories: [],
          hasUnviewed: false,
        });
      }

      const group = userStoryMap.get(storyUserId)!;
      group.stories.push({
        _id: story._id,
        user: story.user,
        mediaUrl: story.mediaUrl,
        mediaType: story.mediaType,
        caption: story.caption,
        expiresAt: story.expiresAt,
        createdAt: story.createdAt,
        viewersCount: viewersList.length,
        hasViewed,
      });

      if (!hasViewed && storyUserId !== viewerIdStr) {
        group.hasUnviewed = true;
      }
    }

    // Convert to array: Put own stories first, then users with unviewed stories, then rest
    const grouped = Array.from(userStoryMap.values());
    const sorted = grouped.sort((a, b) => {
      if (a.user._id.toString() === userId.toString()) return -1;
      if (b.user._id.toString() === userId.toString()) return 1;
      if (a.hasUnviewed && !b.hasUnviewed) return -1;
      if (!a.hasUnviewed && b.hasUnviewed) return 1;
      return 0;
    });

    sendSuccess(res, 'Active stories retrieved', { storyGroups: sorted });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve active stories', 500);
  }
};

/**
 * GET /api/stories/mine
 * Retrieve all captured non-deleted Moments belonging to the authenticated user in chronological order.
 */
export const getMyStories = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const now = new Date();

    const stories = await Story.find({
      user: userId,
      isDeleted: false,
    })
      .sort({ createdAt: 1 })
      .populate('user', 'name username avatar')
      .lean();

    const formatted = stories.map((story) => ({
      ...story,
      hasViewed: true,
      isExpired: new Date(story.expiresAt).getTime() <= now.getTime(),
      viewersCount: Array.isArray(story.viewers) ? story.viewers.length : 0,
      reactionsCount: Array.isArray(story.reactions) ? story.reactions.length : 0,
    }));

    sendSuccess(res, 'Captured moments retrieved', { stories: formatted });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve captured moments', 500);
  }
};

/**
 * POST /api/stories/:id/view
 * Record that current user viewed the story.
 */
export const viewStory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const storyId = req.params.id;

    const story = await Story.findById(storyId);
    if (!story || story.isDeleted || story.expiresAt < new Date()) {
      sendError(res, 'Story not found or expired', 404);
      return;
    }

    const isOwner = story.user.equals(userId);
    if (!isOwner) {
      const [isFriend, blockedIds] = await Promise.all([
        areFriends(story.user, userId),
        getBlockedUserIds(userId),
      ]);
      const isBlocked = blockedIds.some((id) => id.toString() === story.user.toString());
      if (!isFriend || isBlocked) {
        sendError(res, 'Story not found or inaccessible', 403);
        return;
      }
    }

    const alreadyViewed = story.viewers.some((v) => v.user.equals(userId));
    if (!alreadyViewed) {
      story.viewers.push({
        user: userId,
        viewedAt: new Date(),
      });
      await story.save();
    }

    sendSuccess(res, 'Story viewed recorded', { viewersCount: story.viewers.length });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to record story view', 500);
  }
};

/**
 * GET /api/stories/:id/viewers
 * Get list of viewers for own story.
 */
export const getStoryViewers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const storyId = req.params.id;

    const story = await Story.findById(storyId).populate('viewers.user', 'name username avatar');
    if (!story) {
      sendError(res, 'Story not found', 404);
      return;
    }

    if (!story.user.equals(userId) && req.user?.role !== 'admin') {
      sendError(res, 'Unauthorized to view viewers for this story', 403);
      return;
    }

    sendSuccess(res, 'Story viewers retrieved', {
      viewers: story.viewers,
      reactions: story.reactions,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve viewers', 500);
  }
};

/**
 * POST /api/stories/:id/react
 * React to a story with an emoji.
 */
export const reactToStory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const storyId = req.params.id;
    const { emoji = '❤️' } = req.body;

    const story = await Story.findById(storyId);
    if (!story || story.isDeleted || story.expiresAt < new Date()) {
      sendError(res, 'Story not found or expired', 404);
      return;
    }

    const isOwner = story.user.equals(userId);
    if (!isOwner) {
      const [isFriend, blockedIds] = await Promise.all([
        areFriends(story.user, userId),
        getBlockedUserIds(userId),
      ]);
      const isBlocked = blockedIds.some((id) => id.toString() === story.user.toString());
      if (!isFriend || isBlocked) {
        sendError(res, 'Story not found or inaccessible', 403);
        return;
      }
    }

    story.reactions.push({
      user: userId,
      emoji,
      createdAt: new Date(),
    });
    await story.save();

    // Notify story author
    if (!story.user.equals(userId)) {
      await dispatchNotification({
        userId: story.user,
        senderId: userId,
        title: 'Story Reaction',
        message: `${req.user?.name} reacted with ${emoji} to your story`,
        type: 'story_reaction',
        metadata: { storyId: story._id, emoji, sender: userId },
        url: '/feed',
      });
    }

    sendSuccess(res, 'Reaction recorded', { emoji });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to record reaction', 500);
  }
};

/**
 * DELETE /api/stories/:id
 * Delete own story.
 */
export const deleteStory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const storyId = req.params.id;

    const story = await Story.findById(storyId);
    if (!story) {
      sendError(res, 'Story not found', 404);
      return;
    }

    if (!story.user.equals(userId) && req.user?.role !== 'admin') {
      sendError(res, 'Unauthorized to delete this story', 403);
      return;
    }

    story.isDeleted = true;
    await story.save();

    sendSuccess(res, 'Story deleted successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete story', 500);
  }
};

/**
 * GET /api/stories/streaks
 * Retrieve snap streaks for current user.
 */
export const getUserStreaks = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const now = new Date();

    const streaks = await UserStreak.find({ users: userId })
      .populate('users', 'name username avatar')
      .lean();

    const formatted = streaks.map((s) => {
      const partner = s.users.find((u: any) => u._id.toString() !== userId.toString());
      const hoursRemaining = Math.max(0, Math.round((new Date(s.expiresAt).getTime() - now.getTime()) / (1000 * 60 * 60)));
      const isExpiringSoon = hoursRemaining <= 4 && hoursRemaining > 0;

      return {
        _id: s._id,
        partner,
        streakCount: s.streakCount,
        hoursRemaining,
        isExpiringSoon,
        status: hoursRemaining === 0 ? 'broken' : isExpiringSoon ? 'warning' : 'active',
      };
    });

    sendSuccess(res, 'User streaks retrieved', { streaks: formatted });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve streaks', 500);
  }
};
