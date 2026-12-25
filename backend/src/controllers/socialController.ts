import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Post, IPostMedia } from '../models/Post';
import { FeedNote } from '../models/FeedNote';
import { PostLike } from '../models/PostLike';
import { PostComment } from '../models/PostComment';
import { SavedPost } from '../models/SavedPost';
import { Follow } from '../models/Follow';
import { FriendRequest } from '../models/FriendRequest';
import { User } from '../models/User';
import { ContentReport } from '../models/ContentReport';
import { Notification } from '../models/Notification';
import { uploadBufferToStorage } from '../utils/cloudStorage';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { dispatchNotification } from '../utils/notificationDispatcher';
import { getUserSocialGraph } from '../utils/userGraphCache';
import { logUserActivity } from '../services/activityService';

const encodeFeedCursor = (createdAt: Date | string, id: mongoose.Types.ObjectId | string): string => {
  return Buffer.from(
    JSON.stringify({ t: new Date(createdAt).toISOString(), id: id.toString() }),
    'utf8'
  ).toString('base64url');
};

const decodeFeedCursor = (
  raw?: string
): { createdAt: Date; id: mongoose.Types.ObjectId } | null => {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!parsed?.t || !parsed?.id || !mongoose.Types.ObjectId.isValid(parsed.id)) {
      return null;
    }
    const createdAt = new Date(parsed.t);
    if (Number.isNaN(createdAt.getTime())) return null;
    return { createdAt, id: new mongoose.Types.ObjectId(parsed.id) };
  } catch {
    return null;
  }
};

/**
 * Returns array of user IDs who are accepted friends with `userId`.
 */
export const getAcceptedFriendIds = async (
  userId: string | mongoose.Types.ObjectId
): Promise<mongoose.Types.ObjectId[]> => {
  const { friendIds } = await getUserSocialGraph(userId);
  return friendIds;
};

/**
 * Checks if userA and userB are accepted friends.
 */
export const areFriends = async (
  userA: string | mongoose.Types.ObjectId,
  userB: string | mongoose.Types.ObjectId
): Promise<boolean> => {
  if (userA.toString() === userB.toString()) return true;
  const match = await FriendRequest.exists({
    status: 'accepted',
    $or: [
      { sender: userA, receiver: userB },
      { sender: userB, receiver: userA },
    ],
  });
  return !!match;
};

/**
 * Returns all user IDs that are either blocked by userId or have blocked userId.
 */
export const getBlockedUserIds = async (
  userId: string | mongoose.Types.ObjectId
): Promise<mongoose.Types.ObjectId[]> => {
  const { blockedIds } = await getUserSocialGraph(userId);
  return blockedIds;
};

/**
 * Parses comma-separated or JSON array ID fields into unique valid ObjectIds.
 */
const parseObjectIdArrayField = (raw: unknown): mongoose.Types.ObjectId[] => {
  if (!raw) return [];
  let items: unknown[] = [];
  if (Array.isArray(raw)) {
    items = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) items = parsed;
      } catch {
        items = [];
      }
    } else {
      items = trimmed.split(',').map((s) => s.trim());
    }
  }
  const seen = new Set<string>();
  const out: mongoose.Types.ObjectId[] = [];
  for (const item of items) {
    const s = String(item || '').trim();
    if (mongoose.Types.ObjectId.isValid(s) && !seen.has(s)) {
      seen.add(s);
      out.push(new mongoose.Types.ObjectId(s));
    }
  }
  return out;
};

/**
 * Shared Mongo query conditions for published posts visible to `viewerId`.
 */
const buildPublishedPostVisibilityFilter = (
  viewerId: mongoose.Types.ObjectId,
  allowedFriendIds: mongoose.Types.ObjectId[],
  now: Date
) => ({
  $and: [
    {
      $or: [
        { status: 'published' },
        { status: { $exists: false } },
        { status: 'scheduled', scheduledAt: { $lte: now } },
      ],
    },
    {
      $or: [
        { user: viewerId },
        {
          user: { $in: allowedFriendIds },
          $or: [
            { visibility: 'friends' },
            { visibility: { $exists: false }, isPublic: true },
            { visibility: 'custom', customAudience: viewerId },
          ],
        },
      ],
    },
  ],
});

/**
 * Promotes due scheduled posts to published status without blocking read latency.
 */
const promoteDueScheduledPosts = async (now: Date): Promise<void> => {
  await Post.updateMany(
    { status: 'scheduled', scheduledAt: { $ne: null, $lte: now } },
    { $set: { status: 'published' } }
  ).catch(() => {});
};

/**
 * Checks if a viewer is authorized to view a post.
 * Rules (Public visibility has been completely removed):
 * 1. Author can always view own posts ('friends', 'private', 'custom', published or scheduled).
 * 2. Future scheduled posts are strictly hidden from non-authors until scheduledAt arrives.
 * 3. If visibility === 'private', ONLY the post owner can view it.
 * 4. If visibility === 'custom', ONLY listed customAudience friends (not blocked) can view it.
 * 5. If visibility === 'friends', ONLY accepted friends (not blocked) can view it.
 * 6. Non-friends can NEVER view another user's post.
 */
export const canViewPost = async (
  viewerId: string | mongoose.Types.ObjectId,
  post: {
    user: string | mongoose.Types.ObjectId | any;
    isPublic?: boolean;
    visibility?: 'friends' | 'private' | 'custom';
    customAudience?: Array<string | mongoose.Types.ObjectId>;
    status?: 'published' | 'scheduled';
    scheduledAt?: Date | string | null;
  }
): Promise<boolean> => {
  const authorId =
    typeof post.user === 'object' && post.user !== null && '_id' in post.user
      ? post.user._id
      : post.user;

  // 1. Author can always view own posts
  if (authorId.toString() === viewerId.toString()) {
    return true;
  }

  // 2. Future scheduled posts stay private until scheduled release time
  if (
    post.status === 'scheduled' &&
    post.scheduledAt &&
    new Date(post.scheduledAt).getTime() > Date.now()
  ) {
    return false;
  }

  // 3. Private ("Just Me") posts are strictly visible ONLY to the post owner
  const effectiveVisibility = post.visibility || (post.isPublic === false ? 'private' : 'friends');
  if (effectiveVisibility === 'private') {
    return false;
  }

  // 4. Custom audience must explicitly include viewer
  if (effectiveVisibility === 'custom') {
    const allowedSet = new Set((post.customAudience || []).map((id) => id.toString()));
    if (!allowedSet.has(viewerId.toString())) {
      return false;
    }
  }

  // 5. Friends-only / Custom posts: Strictly visible ONLY to accepted friends
  const isFriend = await areFriends(authorId, viewerId);
  if (!isFriend) {
    return false;
  }

  // 6. Check blocking in either direction
  const [authorUser, viewerUser] = await Promise.all([
    User.findById(authorId).select('privacySettings.blockedUsers').lean(),
    User.findById(viewerId).select('privacySettings.blockedUsers').lean(),
  ]);

  const authorBlocked = (authorUser?.privacySettings?.blockedUsers || []).map((id: any) => id.toString());
  const viewerBlocked = (viewerUser?.privacySettings?.blockedUsers || []).map((id: any) => id.toString());

  if (authorBlocked.includes(viewerId.toString()) || viewerBlocked.includes(authorId.toString())) {
    return false;
  }

  return true;
};

/**
 * POST /api/social/posts
 * Create a new social post (strictly friends-only or private; public visibility is disabled).
 */
export const createPost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const {
      caption = '',
      hashtags = [],
      habitRef,
      location = '',
      visibility,
      isPublic,
      postType: rawPostType,
      taggedUsers: rawTaggedUsers,
      customAudience: rawCustomAudience,
      scheduledAt: rawScheduledAt,
      mediaMeta: rawMediaMeta,
    } = req.body;

    const requestedType =
      typeof rawPostType === 'string' ? rawPostType.trim().toLowerCase() : '';

    const files = (req.files as Express.Multer.File[]) || (req.file ? [req.file] : []);
    const hasMedia = files && files.length > 0;
    const hasCaption = caption && typeof caption === 'string' && caption.trim().length > 0;

    if (requestedType === 'note' && !hasCaption) {
      sendError(res, 'Please write your note before publishing.', 400);
      return;
    }

    if (!hasMedia && !hasCaption) {
      sendError(res, 'Please provide text content or at least one photo, video, or voice note.', 400);
      return;
    }

    // Parse optional per-media trim/dimensions metadata
    let mediaMetaList: Array<{ trimStartSec?: number; trimEndSec?: number }> = [];
    if (typeof rawMediaMeta === 'string' && rawMediaMeta.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(rawMediaMeta);
        if (Array.isArray(parsed)) mediaMetaList = parsed;
      } catch {
        mediaMetaList = [];
      }
    }

    const mediaList: IPostMedia[] = [];

    if (hasMedia && requestedType !== 'note') {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const isVideo = file.mimetype.startsWith('video/');
        const isAudio = file.mimetype.startsWith('audio/');
        const folder = isVideo ? 'posts/videos' : isAudio ? 'posts/voice' : 'posts/photos';
        const uploadRes = await uploadBufferToStorage(file.buffer, {
          folder,
          filename: file.originalname,
          mimetype: file.mimetype,
        });

        const meta = mediaMetaList[i] || {};
        mediaList.push({
          url: uploadRes.url,
          type: isVideo ? 'video' : isAudio ? 'audio' : 'image',
          ...(typeof meta.trimStartSec === 'number' && Number.isFinite(meta.trimStartSec)
            ? { trimStartSec: Math.max(0, meta.trimStartSec) }
            : {}),
          ...(typeof meta.trimEndSec === 'number' && Number.isFinite(meta.trimEndSec)
            ? { trimEndSec: Math.max(0, meta.trimEndSec) }
            : {}),
        });
      }
    }

    const resolvedPostType: 'photo' | 'video' | 'note' | 'voice' | 'live' =
      requestedType === 'note'
        ? 'note'
        : requestedType === 'voice' || mediaList.some((m) => m.type === 'audio')
        ? 'voice'
        : requestedType === 'live'
        ? 'live'
        : requestedType === 'video' || mediaList.some((m) => m.type === 'video')
        ? 'video'
        : 'photo';

    // Extract hashtags from caption if not explicitly provided or combine them
    let parsedTags: string[] = Array.isArray(hashtags)
      ? hashtags.map((t) => t.replace(/^#/, '').trim().toLowerCase())
      : [];

    if (caption) {
      const matches = caption.match(/#[a-zA-Z0-9_]+/g);
      if (matches) {
        const fromCaption = matches.map((tag: string) => tag.replace('#', '').toLowerCase());
        parsedTags = Array.from(new Set([...parsedTags, ...fromCaption]));
      }
    }

    // Strictly reject any attempt to create a public post — only friends, private, or custom are allowed
    const normalizedVisRaw =
      typeof visibility === 'string' ? visibility.trim().toLowerCase() : 'friends';
    if (normalizedVisRaw === 'public' || isPublic === true || isPublic === 'true') {
      sendError(res, 'Public posts are disabled. Only Friends Only, Just Me, or Custom friends are allowed.', 400);
      return;
    }

    const resolvedVisibility: 'friends' | 'private' | 'custom' =
      normalizedVisRaw === 'private'
        ? 'private'
        : normalizedVisRaw === 'custom'
        ? 'custom'
        : 'friends';

    // Validate accepted friends for taggedUsers & customAudience
    const acceptedFriends = await getAcceptedFriendIds(userId);
    const acceptedSet = new Set(acceptedFriends.map((id) => id.toString()));

    const taggedUsers = parseObjectIdArrayField(rawTaggedUsers).filter((id) =>
      acceptedSet.has(id.toString())
    );
    const customAudience =
      resolvedVisibility === 'custom'
        ? parseObjectIdArrayField(rawCustomAudience).filter((id) => acceptedSet.has(id.toString()))
        : [];

    if (resolvedVisibility === 'custom' && customAudience.length === 0) {
      sendError(res, 'Please select at least one accepted friend for Custom privacy.', 400);
      return;
    }

    // Validate optional scheduledAt timestamp
    let scheduledAt: Date | null = null;
    let status: 'published' | 'scheduled' = 'published';
    if (typeof rawScheduledAt === 'string' && rawScheduledAt.trim().length > 0) {
      const parsedDate = new Date(rawScheduledAt.trim());
      if (Number.isNaN(parsedDate.getTime())) {
        sendError(res, 'Invalid schedule date/time provided.', 400);
        return;
      }
      if (parsedDate.getTime() > Date.now() + 30_000) {
        scheduledAt = parsedDate;
        status = 'scheduled';
      }
    }

    const post = await Post.create({
      user: userId,
      postType: resolvedPostType,
      caption: caption.trim(),
      media: mediaList,
      hashtags: parsedTags,
      taggedUsers,
      habitRef: habitRef && mongoose.Types.ObjectId.isValid(habitRef) ? habitRef : null,
      location: location.trim(),
      visibility: resolvedVisibility,
      customAudience,
      scheduledAt,
      status,
      isPublic: false,
    });

    const populated = await Post.findById(post._id)
      .populate('user', 'name username avatar headline')
      .populate('habitRef', 'name category currentStreak')
      .populate('taggedUsers', 'name username avatar');

    // Notify tagged friends & @mentions only for immediately published visible posts
    if (status === 'published') {
      const notifiedIds = new Set<string>();
      for (const tId of taggedUsers) {
        const authorized = await canViewPost(tId, post);
        if (authorized) {
          notifiedIds.add(tId.toString());
          await dispatchNotification({
            userId: tId,
            senderId: userId,
            title: 'Tagged in a Post',
            message: `@${req.user?.username} tagged you in a post`,
            type: 'social',
            metadata: { postId: post._id, sender: userId },
            url: `/feed#post-${post._id}`,
            dedupeKey: `tag-${post._id}-${tId}`,
          });
        }
      }

      if (caption) {
        const mentionMatches = caption.match(/@([a-zA-Z0-9_]+)/g);
        if (mentionMatches) {
          const mentionedUsernames = Array.from(
            new Set(mentionMatches.map((m: string) => m.replace('@', '').toLowerCase()))
          );

          for (const mUsername of mentionedUsernames) {
            const target = await User.findOne({ username: mUsername });
            if (target && !target._id.equals(userId) && !notifiedIds.has(target._id.toString())) {
              const authorized = await canViewPost(target._id, post);
              if (authorized) {
                notifiedIds.add(target._id.toString());
                await dispatchNotification({
                  userId: target._id,
                  senderId: userId,
                  title: 'Mentioned in a Post',
                  message: `@${req.user?.username} mentioned you in a post`,
                  type: 'social',
                  metadata: { postId: post._id, sender: userId },
                  url: `/feed#post-${post._id}`,
                  dedupeKey: `mention-${post._id}-${target._id}`,
                });
              }
            }
          }
        }
      }

      // Notify eligible accepted friends about new friend post (respecting Friends Only / Custom privacy)
      if (resolvedVisibility !== 'private') {
        const audienceCandidates =
          resolvedVisibility === 'custom'
            ? customAudience
            : Array.from(acceptedSet).map((id) => new mongoose.Types.ObjectId(id));
        const recipients = audienceCandidates.filter(
          (fid) => !fid.equals(userId) && !notifiedIds.has(fid.toString())
        );
        await Promise.allSettled(
          recipients.slice(0, 50).map((fid) =>
            dispatchNotification({
              userId: fid,
              senderId: userId,
              title: 'New Post from Friend',
              message: `${req.user?.name || req.user?.username || 'A friend'} shared a new post`,
              type: 'social',
              metadata: { postId: post._id, sender: userId },
              url: `/feed#post-${post._id}`,
              dedupeKey: `new-post-${post._id}-${fid}`,
            })
          )
        );
      }

      logUserActivity({
        userId,
        category: 'social',
        actionType: 'post_published',
        title: 'Post published',
        description: caption.trim()
          ? `Shared a post: "${caption.trim().slice(0, 90)}"`
          : 'You shared a new post on your feed.',
        url: `/profile?tab=posts&postId=${post._id}`,
        dedupeKey: `act-post-${post._id}`,
        timezone: req.user?.timezone || 'Asia/Kolkata',
        metadata: { postId: post._id },
      }).catch(() => {});
    }

    sendSuccess(
      res,
      status === 'scheduled' ? 'Post scheduled successfully' : 'Post published successfully',
      { post: populated },
      201
    );
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create post', 500);
  }
};

/**
 * PUT /api/social/posts/:id
 * Edit own post (caption, location, visibility: friends | private).
 */
export const updatePost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const postId = req.params.id;
    const { caption, location, visibility, isPublic } = req.body;

    const post = await Post.findById(postId);
    if (!post || post.isArchived) {
      sendError(res, 'Post not found', 404);
      return;
    }

    if (!post.user.equals(userId)) {
      sendError(res, 'Unauthorized to edit this post', 403);
      return;
    }

    if (caption !== undefined) {
      post.caption = caption.trim();
      const matches = post.caption.match(/#[a-zA-Z0-9_]+/g);
      post.hashtags = matches ? matches.map((tag: string) => tag.replace('#', '').toLowerCase()) : [];
    }

    if (location !== undefined) {
      post.location = location.trim();
    }

    // Strictly reject public visibility updates — all posts remain friends-only
    if (
      (typeof visibility === 'string' && visibility.trim().toLowerCase() === 'public') ||
      isPublic === true ||
      isPublic === 'true'
    ) {
      sendError(res, 'Public posts are disabled. All posts are automatically friends-only.', 400);
      return;
    }

    post.visibility = 'friends';
    post.isPublic = false;

    await post.save();

    const populated = await Post.findById(post._id)
      .populate('user', 'name username avatar headline')
      .populate('habitRef', 'name category currentStreak');

    sendSuccess(res, 'Post updated successfully', { post: populated });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update post', 500);
  }
};

/**
 * GET /api/social/feed
 * Strictly enforces private/friends-only visibility:
 * - myposts: all posts by logged-in user
 * - friends / foryou (default): own posts + accepted friends' 'friends'-visibility posts (excluding blocked users)
 */
export const getFeed = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const tab = ((req.query.tab as string) || 'friends').toLowerCase();
    const tag = (req.query.tag as string)?.trim();
    const rawCursor = typeof req.query.cursor === 'string' ? req.query.cursor.trim() : '';
    const decodedCursor = decodeFeedCursor(rawCursor);
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(30, Math.max(1, parseInt(req.query.limit as string) || 10));

    const now = new Date();
    await promoteDueScheduledPosts(now);

    const { friendIds, blockedIds } = await getUserSocialGraph(userId);
    const blockedSet = new Set(blockedIds.map((id) => id.toString()));
    const allowedFriendIds = friendIds.filter((id) => !blockedSet.has(id.toString()));

    const conditions: any[] = [{ isArchived: false }];

    if (tag) {
      conditions.push({ hashtags: tag.toLowerCase().replace(/^#/, '') });
    }

    if (tab === 'myposts') {
      conditions.push({ user: userId });
    } else if (tab === 'scheduled') {
      conditions.push({ user: userId, status: 'scheduled', scheduledAt: { $gt: now } });
    } else {
      conditions.push(buildPublishedPostVisibilityFilter(userId, allowedFriendIds, now));
    }

    if (decodedCursor) {
      conditions.push({
        $or: [
          { createdAt: { $lt: decodedCursor.createdAt } },
          { createdAt: decodedCursor.createdAt, _id: { $lt: decodedCursor.id } },
        ],
      });
    }

    const query = conditions.length === 1 ? conditions[0] : { $and: conditions };

    const findQuery = Post.find(query)
      .select('postType user caption media hashtags taggedUsers likesCount commentsCount habitRef location visibility scheduledAt status createdAt')
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1);

    if (!decodedCursor && page > 1) {
      findQuery.skip((page - 1) * limit);
    }

    const rawPosts = await findQuery
      .populate('user', 'name username avatar headline')
      .populate('habitRef', 'name category currentStreak')
      .populate('taggedUsers', 'name username avatar')
      .lean();

    const hasMore = rawPosts.length > limit;
    const posts = hasMore ? rawPosts.slice(0, limit) : rawPosts;

    let likedSet = new Set<string>();
    let savedSet = new Set<string>();
    if (posts.length > 0) {
      const postIds = posts.map((p) => p._id);
      const [userLikes, userSaves] = await Promise.all([
        PostLike.find({ user: userId, post: { $in: postIds } }).select('post').lean(),
        SavedPost.find({ user: userId, post: { $in: postIds } }).select('post').lean(),
      ]);
      likedSet = new Set(userLikes.map((l) => l.post.toString()));
      savedSet = new Set(userSaves.map((s) => s.post.toString()));
    }

    const enrichedPosts = posts.map((post) => ({
      ...post,
      isLiked: likedSet.has(post._id.toString()),
      isSaved: savedSet.has(post._id.toString()),
    }));

    const lastPost = posts[posts.length - 1];
    const nextCursor =
      hasMore && lastPost ? encodeFeedCursor(lastPost.createdAt, lastPost._id) : null;

    sendSuccess(res, 'Feed retrieved successfully', {
      posts: enrichedPosts,
      tab,
      nextCursor,
      hasMore,
      pagination: {
        page,
        limit,
        hasMore,
        nextCursor,
        totalPages: hasMore ? page + 1 : page,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve feed', 500);
  }
};

/**
 * GET /api/social/explore
 * Discovery page: trending posts, search, and suggested accounts.
 * Strictly respects post visibility: non-friends' friends-only posts are excluded.
 */
export const getExplore = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const query = (req.query.q as string || '').trim();
    const tag = (req.query.tag as string || '').trim().replace(/^#/, '').toLowerCase();
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(30, parseInt(req.query.limit as string) || 15);

    const now = new Date();
    const [blockedIds, friendIds] = await Promise.all([
      getBlockedUserIds(userId),
      getAcceptedFriendIds(userId),
    ]);

    // Authorized posts only: viewer's own posts OR accepted friends' published posts
    const blockedSet = new Set(blockedIds.map((id) => id.toString()));
    const allowedFriendIds = friendIds.filter((id) => !blockedSet.has(id.toString()));
    const postFilter: any = {
      isArchived: false,
      ...buildPublishedPostVisibilityFilter(userId, allowedFriendIds, now),
    };

    if (tag) {
      postFilter.hashtags = tag;
    } else if (query) {
      postFilter.$and = [
        {
          $or: [
            { caption: { $regex: query, $options: 'i' } },
            { hashtags: { $regex: query.toLowerCase(), $options: 'i' } },
            { location: { $regex: query, $options: 'i' } },
          ],
        },
      ];
    }

    const posts = await Post.find(postFilter)
      .sort({ likesCount: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('user', 'name username avatar')
      .lean();

    const postIds = posts.map((p) => p._id);
    const [userLikes, userSaves] = await Promise.all([
      PostLike.find({ user: userId, post: { $in: postIds } }).select('post').lean(),
      SavedPost.find({ user: userId, post: { $in: postIds } }).select('post').lean(),
    ]);

    const likedSet = new Set(userLikes.map((l) => l.post.toString()));
    const savedSet = new Set(userSaves.map((s) => s.post.toString()));

    const enrichedPosts = posts.map((post) => ({
      ...post,
      isLiked: likedSet.has(post._id.toString()),
      isSaved: savedSet.has(post._id.toString()),
    }));

    // Automatic user recommendations & stranger discovery are disabled (exact 8-digit ID search only)
    sendSuccess(res, 'Explore results retrieved', {
      posts: enrichedPosts,
      matchedUsers: [],
      suggestedUsers: [],
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve explore results', 500);
  }
};

/**
 * GET /api/social/posts/:id
 * Retrieve a single post by ID with strict visibility enforcement.
 */
export const getPostById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const postId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

    if (!postId || !mongoose.Types.ObjectId.isValid(postId)) {
      sendError(res, 'Invalid post ID', 400);
      return;
    }

    const post = await Post.findById(postId)
      .populate('user', 'name username avatar headline')
      .populate('habitRef', 'name category currentStreak')
      .populate('taggedUsers', 'name username avatar')
      .lean();

    if (!post || post.isArchived) {
      sendError(res, 'Post not found', 404);
      return;
    }

    // Authorization check
    const authorized = await canViewPost(userId, post);
    if (!authorized) {
      sendError(res, 'Post not found or you do not have permission to view it', 404);
      return;
    }

    const [isLiked, isSaved] = await Promise.all([
      PostLike.exists({ user: userId, post: postId }),
      SavedPost.exists({ user: userId, post: postId }),
    ]);

    sendSuccess(res, 'Post retrieved', {
      post: {
        ...post,
        isLiked: !!isLiked,
        isSaved: !!isSaved,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve post', 500);
  }
};

/**
 * POST /api/social/posts/:id/like
 * Toggle like / unlike on a post.
 * Strictly verifies viewer authorization before allowing interaction.
 */
export const toggleLikePost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const postId = req.params.id;

    const post = await Post.findById(postId);
    if (!post || post.isArchived) {
      sendError(res, 'Post not found', 404);
      return;
    }

    const authorized = await canViewPost(userId, post);
    if (!authorized) {
      sendError(res, 'You do not have permission to interact with this post', 403);
      return;
    }

    // Atomic toggle: try deleting an existing like first to prevent duplicate-like races
    const deletedLike = await PostLike.findOneAndDelete({ post: postId, user: userId });

    if (deletedLike) {
      const likesCount = await PostLike.countDocuments({ post: postId });
      await Post.updateOne({ _id: postId }, { $set: { likesCount } });

      sendSuccess(res, 'Post unliked', { isLiked: false, likesCount });
      return;
    }

    let createdNewLike = false;
    try {
      await PostLike.create({ post: postId, user: userId });
      createdNewLike = true;
    } catch (createErr: any) {
      // Compound unique index { post: 1, user: 1 } guarantees zero duplicate likes
      // even under simultaneous parallel requests from the same user.
      if (createErr?.code !== 11000) {
        throw createErr;
      }
    }

    const likesCount = await PostLike.countDocuments({ post: postId });
    await Post.updateOne({ _id: postId }, { $set: { likesCount } });

    // Send notification to post author if not liking own post (only on newly created like)
    if (createdNewLike && !post.user.equals(userId)) {
      await dispatchNotification({
        userId: post.user,
        senderId: userId,
        title: 'New Like',
        message: `${req.user?.name} liked your post`,
        type: 'like',
        metadata: { postId: post._id, sender: userId },
        url: `/feed#post-${post._id}`,
        dedupeKey: `like-${post._id}-${userId}`,
      });
    }

    if (createdNewLike) {
      logUserActivity({
        userId,
        category: 'social',
        actionType: 'post_liked',
        title: 'Post liked',
        description: `You liked ${post.user.equals(userId) ? 'your' : 'a friend\'s'} post.`,
        url: `/feed#post-${post._id}`,
        dedupeKey: `act-like-${post._id}-${userId}`,
        timezone: req.user?.timezone || 'Asia/Kolkata',
        metadata: { postId: post._id },
      }).catch(() => {});
    }

    sendSuccess(res, 'Post liked', { isLiked: true, likesCount });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to toggle like', 500);
  }
};

/**
 * POST /api/social/posts/:id/comments
 * Add a comment or reply to a comment.
 * Strictly verifies viewer authorization before allowing comment.
 */
export const addComment = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const postId = req.params.id;
    const { text, replyTo } = req.body;

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      sendError(res, 'Comment text is required', 400);
      return;
    }

    const post = await Post.findById(postId);
    if (!post || post.isArchived) {
      sendError(res, 'Post not found', 404);
      return;
    }

    const authorized = await canViewPost(userId, post);
    if (!authorized) {
      sendError(res, 'You do not have permission to comment on this post', 403);
      return;
    }

    const comment = await PostComment.create({
      post: postId,
      user: userId,
      text: text.trim(),
      replyTo: replyTo && mongoose.Types.ObjectId.isValid(replyTo) ? replyTo : null,
    });

    post.commentsCount += 1;
    await post.save();

    const populated = await PostComment.findById(comment._id).populate('user', 'name username avatar');

    // Notify parent comment author if reply
    if (replyTo && mongoose.Types.ObjectId.isValid(replyTo)) {
      const parentComment = await PostComment.findById(replyTo);
      if (parentComment && !parentComment.user.equals(userId) && !parentComment.user.equals(post.user)) {
        await dispatchNotification({
          userId: parentComment.user,
          senderId: userId,
          title: 'New Reply',
          message: `${req.user?.name} replied to your comment: "${text.trim().slice(0, 50)}"`,
          type: 'comment',
          metadata: { postId: post._id, commentId: comment._id, sender: userId },
          url: `/feed#post-${post._id}`,
          dedupeKey: `comment-${comment._id}-${parentComment.user}`,
        });
      }
    }

    // Notify post author
    if (!post.user.equals(userId)) {
      await dispatchNotification({
        userId: post.user,
        senderId: userId,
        title: 'New Comment',
        message: `${req.user?.name} commented: "${text.trim().slice(0, 50)}"`,
        type: 'comment',
        metadata: { postId: post._id, commentId: comment._id, sender: userId },
        url: `/feed#post-${post._id}`,
        dedupeKey: `comment-${comment._id}-${post.user}`,
      });
    }

    logUserActivity({
      userId,
      category: 'social',
      actionType: 'comment_made',
      title: 'Comment posted',
      description: `You commented: "${text.trim().slice(0, 90)}"`,
      url: `/feed#post-${post._id}`,
      dedupeKey: `act-comment-${comment._id}`,
      timezone: req.user?.timezone || 'Asia/Kolkata',
      metadata: { postId: post._id, commentId: comment._id },
    }).catch(() => {});

    sendSuccess(res, 'Comment added', { comment: populated, commentsCount: post.commentsCount }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to add comment', 500);
  }
};

/**
 * PUT /api/social/posts/:postId/comments/:commentId
 * Edit own comment.
 */
export const updateComment = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { postId, commentId } = req.params;
    const { text } = req.body;

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      sendError(res, 'Comment text is required', 400);
      return;
    }

    const comment = await PostComment.findOne({ _id: commentId, post: postId });
    if (!comment) {
      sendError(res, 'Comment not found', 404);
      return;
    }

    if (!comment.user.equals(userId)) {
      sendError(res, 'Unauthorized to edit this comment', 403);
      return;
    }

    comment.text = text.trim();
    await comment.save();

    const populated = await PostComment.findById(comment._id).populate('user', 'name username avatar');
    sendSuccess(res, 'Comment updated successfully', { comment: populated });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update comment', 500);
  }
};

/**
 * DELETE /api/social/posts/:postId/comments/:commentId
 * Delete own comment or post owner/admin deleting comment.
 */
export const deleteComment = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { postId, commentId } = req.params;

    const post = await Post.findById(postId);
    if (!post) {
      sendError(res, 'Post not found', 404);
      return;
    }

    const comment = await PostComment.findOne({ _id: commentId, post: postId });
    if (!comment) {
      sendError(res, 'Comment not found', 404);
      return;
    }

    const isCommentAuthor = comment.user.equals(userId);
    const isPostAuthor = post.user.equals(userId);
    const isAdmin = req.user?.role === 'admin';

    if (!isCommentAuthor && !isPostAuthor && !isAdmin) {
      sendError(res, 'Unauthorized to delete this comment', 403);
      return;
    }

    await PostComment.deleteOne({ _id: commentId });
    post.commentsCount = Math.max(0, post.commentsCount - 1);
    await post.save();

    sendSuccess(res, 'Comment deleted successfully', { commentsCount: post.commentsCount });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete comment', 500);
  }
};

/**
 * GET /api/social/posts/:id/comments
 * Get comments for a post. Enforces visibility.
 */
export const getComments = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const postId = req.params.id;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));

    const post = await Post.findById(postId).select('user visibility isPublic isArchived').lean();
    if (!post || post.isArchived) {
      sendError(res, 'Post not found', 404);
      return;
    }

    const authorized = await canViewPost(userId, post);
    if (!authorized) {
      sendError(res, 'You do not have permission to view comments for this post', 403);
      return;
    }

    const rawComments = await PostComment.find({ post: postId })
      .select('post user text replyTo likesCount createdAt')
      .sort({ createdAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit + 1)
      .populate('user', 'name username avatar')
      .populate('replyTo', 'text user')
      .lean();

    const hasMore = rawComments.length > limit;
    const comments = hasMore ? rawComments.slice(0, limit) : rawComments;

    sendSuccess(res, 'Comments retrieved', { comments, hasMore, nextPage: hasMore ? page + 1 : null });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve comments', 500);
  }
};

/**
 * POST /api/social/posts/:id/save
 * Toggle save / bookmark post. Enforces visibility.
 */
export const toggleSavePost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const postId = req.params.id;

    const post = await Post.findById(postId);
    if (!post || post.isArchived) {
      sendError(res, 'Post not found', 404);
      return;
    }

    const authorized = await canViewPost(userId, post);
    if (!authorized) {
      sendError(res, 'You do not have permission to save this post', 403);
      return;
    }

    const existingSave = await SavedPost.findOne({ user: userId, post: postId });

    if (existingSave) {
      await SavedPost.deleteOne({ _id: existingSave._id });
      sendSuccess(res, 'Post removed from saved collection', { isSaved: false });
      return;
    }

    await SavedPost.create({ user: userId, post: postId });
    sendSuccess(res, 'Post saved to collection', { isSaved: true });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to toggle save post', 500);
  }
};

/**
 * GET /api/social/saved
 * List user's saved / bookmarked posts.
 * Filters out any posts the user is no longer authorized to see.
 */
export const getSavedPosts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(30, parseInt(req.query.limit as string) || 15);

    const [{ friendIds, blockedIds }, saved] = await Promise.all([
      getUserSocialGraph(userId),
      SavedPost.find({ user: userId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({
          path: 'post',
          select: 'postType user caption media hashtags likesCount commentsCount habitRef location visibility isPublic isArchived createdAt',
          populate: [
            { path: 'user', select: 'name username avatar headline' },
            { path: 'habitRef', select: 'name category currentStreak' },
          ],
        })
        .lean(),
    ]);

    const friendIdSet = new Set(friendIds.map((id) => id.toString()));
    const blockedSet = new Set(blockedIds.map((id) => id.toString()));
    const viewerIdStr = userId.toString();

    const authorizedPosts: any[] = [];
    for (const s of saved) {
      const postObj = s.post as any;
      if (!postObj || postObj.isArchived) continue;
      const authorIdStr =
        typeof postObj.user === 'object' && postObj.user?._id
          ? postObj.user._id.toString()
          : String(postObj.user);
      if (authorIdStr === viewerIdStr) {
        authorizedPosts.push(postObj);
        continue;
      }
      const effectiveVis = postObj.visibility || (postObj.isPublic === false ? 'private' : 'friends');
      if (effectiveVis !== 'private' && friendIdSet.has(authorIdStr) && !blockedSet.has(authorIdStr)) {
        authorizedPosts.push(postObj);
      }
    }

    const postIds = authorizedPosts.map((p) => p._id);
    const userLikes =
      postIds.length > 0
        ? await PostLike.find({ user: userId, post: { $in: postIds } }).select('post').lean()
        : [];
    const likedSet = new Set(userLikes.map((l) => l.post.toString()));

    const enriched = authorizedPosts.map((p) => ({
      ...p,
      isLiked: likedSet.has(p._id.toString()),
      isSaved: true,
    }));

    sendSuccess(res, 'Saved posts retrieved', { posts: enriched });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve saved posts', 500);
  }
};

/**
 * GET /api/social/user/:userId/posts
 * Retrieve posts belonging to a specific user.
 * Rules:
 * - Author: sees all own posts.
 * - Accepted friend: sees all posts (friends-only + public).
 * - Non-friend: sees ONLY isPublic: true posts.
 */
export const getUserPosts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const rawTargetUserId = req.params.userId;
    const targetUserId = (Array.isArray(rawTargetUserId) ? rawTargetUserId[0] : rawTargetUserId) as string;

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      sendError(res, 'User not found', 404);
      return;
    }

    const isSelf = currentUserId.toString() === targetUserId.toString();
    const isFriend = isSelf ? true : await areFriends(currentUserId, targetUserId);

    // Check blocking in either direction
    const [targetBlocked, currentBlocked] = await Promise.all([
      (targetUser.privacySettings?.blockedUsers || []).map((id: any) => id.toString()),
      (req.user?.privacySettings?.blockedUsers || []).map((id: any) => id.toString()),
    ]);

    if (targetBlocked.includes(currentUserId.toString()) || currentBlocked.includes(targetUserId.toString())) {
      sendError(res, 'You do not have permission to view this user\'s posts', 403);
      return;
    }

    // Strict privacy enforcement:
    // 1. Author sees all own unarchived posts (friends + private).
    // 2. Non-friends receive 403 Forbidden (preventing unauthorized direct API access).
    // 3. Accepted friends see only friends-visible posts (private posts are strictly owner-only).
    if (!isSelf && !isFriend) {
      sendError(res, 'You must be accepted friends to view this user\'s posts', 403);
      return;
    }

    // Notes are Social Feed only and MUST NOT appear in the Profile post gallery/feed
    const query: any = {
      user: targetUserId,
      isArchived: false,
      postType: { $ne: 'note' },
    };

    const now = new Date();
    if (!isSelf) {
      query.$and = [
        {
          $or: [
            { status: 'published' },
            { status: { $exists: false } },
            { status: 'scheduled', scheduledAt: { $lte: now } },
          ],
        },
        {
          $or: [
            { visibility: 'friends' },
            { visibility: { $exists: false }, isPublic: true },
            { visibility: 'custom', customAudience: currentUserId },
          ],
        },
      ];
    }

    const posts = await Post.find(query)
      .sort({ createdAt: -1 })
      .populate('user', 'name username avatar headline')
      .populate('habitRef', 'name category currentStreak')
      .populate('taggedUsers', 'name username avatar')
      .lean();

    const postIds = posts.map((p) => p._id);
    const [userLikes, userSaves] = await Promise.all([
      PostLike.find({ user: currentUserId, post: { $in: postIds } }).select('post').lean(),
      SavedPost.find({ user: currentUserId, post: { $in: postIds } }).select('post').lean(),
    ]);

    const likedSet = new Set(userLikes.map((l) => l.post.toString()));
    const savedSet = new Set(userSaves.map((s) => s.post.toString()));

    const enrichedPosts = posts.map((post) => ({
      ...post,
      isLiked: likedSet.has(post._id.toString()),
      isSaved: savedSet.has(post._id.toString()),
    }));

    sendSuccess(res, 'User posts retrieved', {
      posts: enrichedPosts,
      isFriend,
      isSelf,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve user posts', 500);
  }
};

/**
 * DELETE /api/social/posts/:id
 * Delete own post (or admin moderation).
 */
export const deletePost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const postId = req.params.id;

    const post = await Post.findById(postId);
    if (!post) {
      sendError(res, 'Post not found', 404);
      return;
    }

    if (!post.user.equals(userId) && req.user?.role !== 'admin') {
      sendError(res, 'Unauthorized to delete this post', 403);
      return;
    }

    await Post.findByIdAndDelete(postId);
    await PostLike.deleteMany({ post: postId });
    await PostComment.deleteMany({ post: postId });
    await SavedPost.deleteMany({ post: postId });

    sendSuccess(res, 'Post deleted successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete post', 500);
  }
};

/**
 * POST /api/social/report
 * Report a post, story, comment, or user for admin review.
 */
export const reportContent = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const reporterId = req.user!._id;
    const { targetType, targetId, reason, description } = req.body;

    if (!targetType || !targetId || !reason) {
      sendError(res, 'Target type, target ID, and reason are required', 400);
      return;
    }

    const report = await ContentReport.create({
      reporter: reporterId,
      targetType,
      targetId,
      reason,
      description: description || '',
    });

    if (targetType === 'post') {
      await Post.findByIdAndUpdate(targetId, { $set: { isReported: true } });
    }

    sendSuccess(res, 'Report submitted for administrator review', { reportId: report._id }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to submit report', 500);
  }
};

/**
 * GET /api/social/notes
 * Retrieve active (24h) feed notes for current user and accepted friends (excluding blocked users).
 */
export const getFeedNotes = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const now = new Date();

    const [blockedIds, friendIds] = await Promise.all([
      getBlockedUserIds(userId),
      getAcceptedFriendIds(userId),
    ]);

    const blockedSet = new Set(blockedIds.map((id) => id.toString()));
    const allowedUserIds = [userId, ...friendIds.filter((id) => !blockedSet.has(id.toString()))];

    const notes = await FeedNote.find({
      user: { $in: allowedUserIds },
      expiresAt: { $gt: now },
    })
      .sort({ updatedAt: -1 })
      .populate('user', 'name username avatar')
      .lean();

    // Put current user's own note first
    const sorted = notes.sort((a: any, b: any) => {
      if (a.user?._id?.toString() === userId.toString()) return -1;
      if (b.user?._id?.toString() === userId.toString()) return 1;
      return 0;
    });

    sendSuccess(res, 'Feed notes retrieved', { notes: sorted });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve feed notes', 500);
  }
};

/**
 * POST /api/social/notes
 * Create or replace current user's active 24h feed note.
 */
export const upsertFeedNote = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { text = '', mood = '' } = req.body;
    const trimmed = typeof text === 'string' ? text.trim() : '';

    if (!trimmed) {
      sendError(res, 'Note text is required', 400);
      return;
    }

    if (trimmed.length > 120) {
      sendError(res, 'Note must be 120 characters or fewer', 400);
      return;
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    // Keep one active note per user
    await FeedNote.deleteMany({ user: userId });

    const note = await FeedNote.create({
      user: userId,
      text: trimmed,
      mood: typeof mood === 'string' ? mood.trim().slice(0, 16) : '',
      expiresAt,
    });

    const populated = await FeedNote.findById(note._id)
      .populate('user', 'name username avatar')
      .lean();

    sendSuccess(res, 'Note shared with friends for 24 hours', { note: populated }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to save note', 500);
  }
};

/**
 * DELETE /api/social/notes/:id
 * Delete current user's feed note.
 */
export const deleteFeedNote = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const noteId = String(req.params.id);

    if (noteId === 'mine') {
      await FeedNote.deleteMany({ user: userId });
      sendSuccess(res, 'Note removed');
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      sendError(res, 'Invalid note ID', 400);
      return;
    }

    const deleted = await FeedNote.findOneAndDelete({ _id: noteId, user: userId });
    if (!deleted) {
      sendError(res, 'Note not found or unauthorized', 404);
      return;
    }

    sendSuccess(res, 'Note removed');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete note', 500);
  }
};
