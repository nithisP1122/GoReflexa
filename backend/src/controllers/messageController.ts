import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Conversation, IConversation } from '../models/Conversation';
import { Message } from '../models/Message';
import { User } from '../models/User';
import { Notification } from '../models/Notification';
import { FriendRequest } from '../models/FriendRequest';
import { Follow } from '../models/Follow';
import { realtimeEngine, runBackgroundTask } from '../utils/realtimeEngine';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { dispatchNotification } from '../utils/notificationDispatcher';
import { uploadBufferToStorage } from '../utils/cloudStorage';

// Short-lived in-process idempotency cache to coalesce rapid duplicate retries
// hitting the same instance without requiring any new production MongoDB index.
const CLIENT_MSG_CACHE_TTL_MS = 60_000;
const CLIENT_MSG_CACHE_MAX = 500;
const recentClientMessageCache = new Map<string, { expiresAt: number; payload: any }>();

const getCachedClientMessage = (key: string): any | null => {
  const entry = recentClientMessageCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    recentClientMessageCache.delete(key);
    return null;
  }
  return entry.payload;
};

const setCachedClientMessage = (key: string, payload: any): void => {
  if (recentClientMessageCache.size >= CLIENT_MSG_CACHE_MAX) {
    const now = Date.now();
    for (const [k, v] of recentClientMessageCache.entries()) {
      if (v.expiresAt <= now) recentClientMessageCache.delete(k);
    }
    if (recentClientMessageCache.size >= CLIENT_MSG_CACHE_MAX) {
      const oldestKey = recentClientMessageCache.keys().next().value;
      if (oldestKey) recentClientMessageCache.delete(oldestKey);
    }
  }
  recentClientMessageCache.set(key, {
    expiresAt: Date.now() + CLIENT_MSG_CACHE_TTL_MS,
    payload,
  });
};

/**
 * Formats an existing persisted message for an idempotent retry response
 * and refreshes the short-lived in-process clientMessageId cache.
 */
const formatIdempotentMessagePayload = (
  existingMsg: any,
  senderSummary: { _id: mongoose.Types.ObjectId; name: string; username: string; avatar: string },
  cacheKey: string
): any => {
  const existingPayload: any = {
    ...existingMsg,
    sender: senderSummary,
  };
  if (
    existingPayload.replyTo &&
    typeof existingPayload.replyTo === 'object' &&
    existingPayload.replyTo.isDeletedForEveryone
  ) {
    existingPayload.replyTo.text = 'This message was removed';
    existingPayload.replyTo.mediaUrl = '';
    existingPayload.replyTo.mediaType = 'none';
  }
  if (cacheKey) setCachedClientMessage(cacheKey, existingPayload);
  return existingPayload;
};

/**
 * Atomically persists a message before updating conversation unread counts so
 * concurrent requests with the same clientMessageId recover on E11000 without
 * double-incrementing unreadCount or emitting duplicate notifications.
 */
const persistMessageWithIdempotency = async (params: {
  messageDoc: Record<string, any>;
  conversationId: any;
  currentUserId: mongoose.Types.ObjectId;
  targetUserIdStr: string;
  lastMsgText: string;
  now: Date;
  cleanClientMessageId: string;
  senderSummary: { _id: mongoose.Types.ObjectId; name: string; username: string; avatar: string };
  cacheKey: string;
}): Promise<{ existingPayload: any | null }> => {
  try {
    await Message.create(params.messageDoc);
  } catch (err: any) {
    if (err?.code === 11000 && params.cleanClientMessageId) {
      const winner = await Message.findOne({
        conversation: params.conversationId,
        sender: params.currentUserId,
        clientMessageId: params.cleanClientMessageId,
      })
        .populate({
          path: 'replyTo',
          select: 'text sender mediaUrl mediaType isDeletedForEveryone',
          populate: { path: 'sender', select: 'name username avatar' },
        })
        .lean();
      if (winner) {
        return {
          existingPayload: formatIdempotentMessagePayload(
            winner,
            params.senderSummary,
            params.cacheKey
          ),
        };
      }
    }
    throw err;
  }

  await Conversation.updateOne(
    { _id: params.conversationId },
    {
      $set: {
        hiddenFor: [],
        lastMessage: {
          text: params.lastMsgText,
          sender: params.currentUserId,
          createdAt: params.now,
          isRead: false,
        },
        updatedAt: params.now,
      },
      $inc: {
        [`unreadCount.${params.targetUserIdStr}`]: 1,
      },
    }
  );

  return { existingPayload: null };
};

// Pure synchronous block/friendship check when data is already loaded
const evaluateMessagePermission = (
  senderId: mongoose.Types.ObjectId,
  targetUser: any,
  senderBlockedUsers: any[],
  isFriend: boolean
): { allowed: boolean; reason?: string } => {
  const senderIdStr = senderId.toString();
  const targetIdStr = targetUser._id.toString();

  const isBlockedByTarget = (targetUser.privacySettings?.blockedUsers || []).some(
    (bId: any) => bId.toString() === senderIdStr
  );
  if (isBlockedByTarget) {
    return { allowed: false, reason: 'You cannot message this user' };
  }

  const hasBlockedTarget = (senderBlockedUsers || []).some(
    (bId: any) => bId.toString() === targetIdStr
  );
  if (hasBlockedTarget) {
    return { allowed: false, reason: 'Unblock this user before sending messages' };
  }

  if (!isFriend) {
    return {
      allowed: false,
      reason: 'You can only message accepted friends. Send a friend request first.',
    };
  }

  return { allowed: true };
};

// Helper: strictly enforce that users can ONLY message accepted friends (and neither blocked)
const canUserMessageTarget = async (
  senderId: mongoose.Types.ObjectId,
  targetUser: any,
  senderBlockedUsers?: any[]
): Promise<{ allowed: boolean; reason?: string }> => {
  const isBlockedByTarget = (targetUser.privacySettings?.blockedUsers || []).some(
    (bId: any) => bId.toString() === senderId.toString()
  );
  if (isBlockedByTarget) {
    return { allowed: false, reason: 'You cannot message this user' };
  }

  const [resolvedBlockedUsers, isFriendDoc] = await Promise.all([
    senderBlockedUsers !== undefined
      ? Promise.resolve(senderBlockedUsers)
      : User.findById(senderId)
          .select('privacySettings.blockedUsers')
          .lean()
          .then((u) => u?.privacySettings?.blockedUsers || []),
    FriendRequest.exists({
      status: 'accepted',
      $or: [
        { sender: senderId, receiver: targetUser._id },
        { sender: targetUser._id, receiver: senderId },
      ],
    }),
  ]);

  return evaluateMessagePermission(senderId, targetUser, resolvedBlockedUsers, !!isFriendDoc);
};

// Helper: get Set of current accepted friend user IDs
const getAcceptedFriendIdSet = async (userId: mongoose.Types.ObjectId): Promise<Set<string>> => {
  const friendships = await FriendRequest.find({
    status: 'accepted',
    $or: [{ sender: userId }, { receiver: userId }],
  })
    .select('sender receiver')
    .lean();

  const set = new Set<string>();
  for (const f of friendships) {
    const otherId =
      f.sender.toString() === userId.toString() ? f.receiver.toString() : f.sender.toString();
    set.add(otherId);
  }
  return set;
};

const readMapOrRecord = <T>(container: any, key: string): T | undefined => {
  if (!container) return undefined;
  if (typeof container.get === 'function') {
    return container.get(key);
  }
  return container[key];
};

const escapeRegex = (input: string): string => input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isDeletedPlaceholderText = (text?: string | null): boolean => {
  if (!text) return false;
  const normalized = text.trim().toLowerCase();
  return normalized === 'this message was removed' || normalized === 'deleted message';
};

const buildLastMessageSnippet = (msg: any) => {
  if (!msg) return undefined;
  const text = (msg.text || (msg.mediaUrl ? 'Sent an attachment' : '')).trim();
  if (!text || isDeletedPlaceholderText(text)) return undefined;
  return {
    text,
    sender: msg.sender,
    createdAt: msg.createdAt,
    isRead: Boolean(msg.isRead),
  };
};

/**
 * Finds the most recent non-deleted message visible to `viewerUserId` (or to everyone when omitted)
 * so conversation previews never show deleted-message placeholders.
 */
const findLatestVisibleLastMessage = async (
  conversationId: any,
  viewerUserId?: mongoose.Types.ObjectId | null,
  clearedAt?: Date | string | null
) => {
  const filter: any = {
    conversation: conversationId,
    isDeletedForEveryone: { $ne: true },
  };
  if (viewerUserId) {
    filter.deletedFor = { $ne: viewerUserId };
  }
  if (clearedAt) {
    filter.createdAt = { $gt: new Date(clearedAt) };
  }
  const latest = await Message.findOne(filter)
    .sort({ createdAt: -1 })
    .select('text mediaUrl sender createdAt isRead')
    .populate('sender', 'name username')
    .lean();
  return buildLastMessageSnippet(latest);
};

// GET /api/messages/unread-count - Lightweight unread count for accepted non-blocked friends (avoids full conversation hydration & populates)
export const getUnreadMessageCount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const userIdStr = userId.toString();

    const [friendIdSet, blockedMeDocs, conversations] = await Promise.all([
      getAcceptedFriendIdSet(userId),
      User.find({ 'privacySettings.blockedUsers': userId }).select('_id').lean(),
      Conversation.find({
        participants: userId,
        hiddenFor: { $ne: userId },
      })
        .select('participants unreadCount')
        .lean(),
    ]);

    const blockedSet = new Set<string>([
      ...(req.user?.privacySettings?.blockedUsers || []).map((id: any) => id.toString()),
      ...blockedMeDocs.map((u: any) => u._id.toString()),
    ]);

    let unreadCount = 0;
    for (const conv of conversations) {
      const otherParticipant = (conv.participants || []).find((p: any) => p.toString() !== userIdStr);
      if (!otherParticipant) continue;
      const otherId = otherParticipant.toString();
      if (!friendIdSet.has(otherId) || blockedSet.has(otherId)) continue;
      const count = readMapOrRecord<number>(conv.unreadCount, userIdStr) || 0;
      unreadCount += Number(count) || 0;
    }

    sendSuccess(res, 'Unread message count retrieved', { unreadCount });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching unread message count', 500);
  }
};

// GET /api/messages/conversations - List all conversations with current accepted friends (excluding deleted/hidden)
export const getConversations = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const userIdStr = userId.toString();

    // Reuse req.user (already loaded by authenticate) instead of issuing a redundant User.findById query
    const [friendIdSet, blockedMeDocs, conversations] = await Promise.all([
      getAcceptedFriendIdSet(userId),
      User.find({ 'privacySettings.blockedUsers': userId }).select('_id').lean(),
      Conversation.find({
        participants: userId,
        hiddenFor: { $ne: userId },
      })
        .populate('participants', 'name username avatar headline')
        .populate('lastMessage.sender', 'name username')
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

    const mutedList: string[] = (req.user?.notificationSettings?.mutedConversations || []).map((id: any) =>
      id.toString()
    );
    const blockedSet = new Set<string>([
      ...(req.user?.privacySettings?.blockedUsers || []).map((id: any) => id.toString()),
      ...blockedMeDocs.map((u: any) => u._id.toString()),
    ]);

    // Strictly include ONLY conversations with current accepted friends who are not blocked
    const eligibleConversations = conversations.filter((conv: any) => {
      const otherParticipant = (conv.participants as any[]).find(
        (p) => p._id.toString() !== userIdStr
      );
      if (!otherParticipant) return false;
      const otherId = otherParticipant._id.toString();
      return friendIdSet.has(otherId) && !blockedSet.has(otherId);
    });

    const formatted = await Promise.all(
      eligibleConversations.map(async (conv: any) => {
        const otherParticipant = (conv.participants as any[]).find(
          (p) => p._id.toString() !== userIdStr
        );

        const unread = readMapOrRecord<number>(conv.unreadCount, userIdStr) || 0;
        const isOnline = otherParticipant ? realtimeEngine.isUserOnline(otherParticipant._id.toString()) : false;

        // Check if user cleared chat history after last message, and strip any deleted-message placeholders
        const clearedAt = readMapOrRecord<Date | string>(conv.clearedAt, userIdStr) || null;
        let lastMsg = conv.lastMessage;
        if (lastMsg && clearedAt && lastMsg.createdAt && new Date(lastMsg.createdAt) <= new Date(clearedAt)) {
          lastMsg = undefined;
        }
        if (lastMsg && isDeletedPlaceholderText(lastMsg.text)) {
          lastMsg = await findLatestVisibleLastMessage(conv._id, userId, clearedAt);
        }

        const isMuted = mutedList.includes(conv._id.toString());

        return {
          _id: conv._id,
          otherUser: otherParticipant
            ? {
                _id: otherParticipant._id,
                name: otherParticipant.name,
                username: otherParticipant.username,
                avatar: otherParticipant.avatar,
                headline: otherParticipant.headline,
                isOnline,
              }
            : null,
          lastMessage: lastMsg,
          unreadCount: unread,
          isBlocked: conv.isBlocked,
          isMuted,
          updatedAt: conv.updatedAt,
        };
      })
    );

    sendSuccess(res, 'Conversations retrieved', { conversations: formatted });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching conversations', 500);
  }
};

// GET /api/messages/conversations/:conversationId - Get single conversation by ID
export const getConversationById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const conversationId = req.params.conversationId as string;

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    const currentUser = await User.findById(userId).select('notificationSettings');
    const mutedList: string[] = (currentUser?.notificationSettings?.mutedConversations || []).map((id: any) =>
      id.toString()
    );

    const conv = await Conversation.findOne({
      _id: conversationId,
      participants: userId,
    })
      .populate('participants', 'name username avatar headline')
      .populate('lastMessage.sender', 'name username');

    if (!conv) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const otherUser = (conv.participants as any[]).find(
      (p: any) => p._id.toString() !== userId.toString()
    );

    // Strictly enforce current accepted friendship before allowing access to conversation
    if (otherUser) {
      const targetDoc = await User.findById(otherUser._id);
      if (!targetDoc) {
        sendError(res, 'User not found', 404);
        return;
      }
      const check = await canUserMessageTarget(userId, targetDoc);
      if (!check.allowed) {
        sendError(res, check.reason || 'Accepted friendship required to access this conversation', 403);
        return;
      }
    }

    const clearedAt = conv.clearedAt ? conv.clearedAt.get(userId.toString()) : null;
    let visibleLastMsg: any = conv.lastMessage;
    if (
      visibleLastMsg &&
      clearedAt &&
      visibleLastMsg.createdAt &&
      new Date(visibleLastMsg.createdAt) <= new Date(clearedAt)
    ) {
      visibleLastMsg = undefined;
    }
    if (visibleLastMsg && isDeletedPlaceholderText(visibleLastMsg.text)) {
      visibleLastMsg = await findLatestVisibleLastMessage(conv._id, userId, clearedAt);
    }

    const unreadCount = await Message.countDocuments({
      conversation: conv._id,
      receiver: userId,
      isRead: false,
      isDeletedForEveryone: false,
      deletedFor: { $ne: userId },
      ...(clearedAt ? { createdAt: { $gt: clearedAt } } : {}),
    });

    const isMuted = mutedList.includes(conv._id.toString());

    const formatted = {
      _id: conv._id,
      otherUser,
      lastMessage: visibleLastMsg,
      unreadCount,
      isBlocked: conv.isBlocked,
      isMuted,
      updatedAt: conv.updatedAt,
    };

    sendSuccess(res, 'Conversation retrieved', { conversation: formatted });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching conversation', 500);
  }
};

// GET /api/messages/user/:targetUserId - Get or create conversation with a specific user
export const getOrCreateConversation = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const targetUserId = req.params.targetUserId as string;

    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      sendError(res, 'Invalid target user ID', 400);
      return;
    }

    if (currentUserId.toString() === targetUserId) {
      sendError(res, 'Cannot start conversation with yourself', 400);
      return;
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser || !targetUser.isActive) {
      sendError(res, 'User not found or inactive', 404);
      return;
    }

    const check = await canUserMessageTarget(currentUserId, targetUser);
    if (!check.allowed) {
      sendError(res, check.reason || 'Permission denied', 403);
      return;
    }

    let conversation = await Conversation.findOne({
      participants: { $all: [currentUserId, new mongoose.Types.ObjectId(targetUserId)], $size: 2 },
    }).populate('participants', 'name username avatar headline');

    if (!conversation) {
      const initialMap = new Map<string, number>();
      initialMap.set(currentUserId.toString(), 0);
      initialMap.set(targetUserId, 0);

      conversation = await Conversation.create({
        participants: [currentUserId, new mongoose.Types.ObjectId(targetUserId)],
        unreadCount: initialMap,
        clearedAt: new Map(),
        hiddenFor: [],
      });
      conversation = await Conversation.findById(conversation._id).populate(
        'participants',
        'name username avatar headline'
      );
    } else if (
      conversation.hiddenFor &&
      conversation.hiddenFor.some((id: any) => id.toString() === currentUserId.toString())
    ) {
      // Re-show conversation if user previously hid it
      await Conversation.findByIdAndUpdate(conversation._id, {
        $pull: { hiddenFor: currentUserId },
      });
    }

    const otherParticipant = (conversation!.participants as any[]).find(
      (p) => p._id.toString() !== currentUserId.toString()
    );

    const clearedAt = conversation!.clearedAt
      ? conversation!.clearedAt.get(currentUserId.toString())
      : null;
    let visibleLastMsg = conversation!.lastMessage;
    if (
      visibleLastMsg &&
      clearedAt &&
      visibleLastMsg.createdAt &&
      new Date(visibleLastMsg.createdAt) <= new Date(clearedAt)
    ) {
      visibleLastMsg = undefined;
    }

    sendSuccess(res, 'Conversation ready', {
      conversation: {
        _id: conversation!._id,
        otherUser: otherParticipant
          ? {
              _id: otherParticipant._id,
              name: otherParticipant.name,
              username: otherParticipant.username,
              avatar: otherParticipant.avatar,
              headline: otherParticipant.headline,
              isOnline: realtimeEngine.isUserOnline(otherParticipant._id.toString()),
            }
          : null,
        lastMessage: visibleLastMsg,
        isBlocked: conversation!.isBlocked,
        unreadCount: conversation!.unreadCount?.get(currentUserId.toString()) || 0,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error getting conversation', 500);
  }
};

// GET /api/messages/:conversationId - Get messages in a conversation
export const getMessages = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const currentUserIdStr = currentUserId.toString();
    const conversationId = req.params.conversationId as string;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
    const search = (req.query.search as string)?.trim();

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    const conversation = await Conversation.findById(conversationId)
      .select('participants clearedAt')
      .lean();
    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isMember = (conversation.participants || []).some(
      (p: any) => p.toString() === currentUserIdStr
    );
    if (!isMember) {
      sendError(res, 'Access denied', 403);
      return;
    }

    // Strictly enforce current accepted friendship — unfriended users cannot access old conversations
    const otherUserId = (conversation.participants || []).find(
      (p: any) => p.toString() !== currentUserIdStr
    );
    if (otherUserId) {
      const [targetUser, isFriendDoc] = await Promise.all([
        User.findById(otherUserId).select('_id privacySettings.blockedUsers').lean(),
        FriendRequest.exists({
          status: 'accepted',
          $or: [
            { sender: currentUserId, receiver: otherUserId },
            { sender: otherUserId, receiver: currentUserId },
          ],
        }),
      ]);
      if (!targetUser) {
        sendError(res, 'User not found', 404);
        return;
      }
      const check = evaluateMessagePermission(
        currentUserId,
        targetUser,
        req.user?.privacySettings?.blockedUsers || [],
        !!isFriendDoc
      );
      if (!check.allowed) {
        sendError(res, check.reason || 'Accepted friendship required to view this conversation', 403);
        return;
      }
    }

    const clearedTime = readMapOrRecord<Date>(conversation.clearedAt, currentUserIdStr) || null;

    const query: any = {
      conversation: conversationId,
      deletedFor: { $ne: currentUserId },
      // Deleted messages must never appear in normal chat history (DB records remain preserved).
      isDeletedForEveryone: { $ne: true },
    };

    if (clearedTime) {
      query.createdAt = { $gt: clearedTime };
    }

    if (search) {
      query.text = { $regex: escapeRegex(search), $options: 'i' };
    }

    // Reverse-chronological scan on existing { conversation: 1, createdAt: 1 } index
    // avoids computing skip from total and runs count + page fetch in parallel.
    const skip = (page - 1) * limit;
    const [total, rawMessages] = await Promise.all([
      Message.countDocuments(query),
      Message.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('sender', 'name username avatar')
        .populate({
          path: 'replyTo',
          select: 'text sender mediaUrl mediaType isDeletedForEveryone',
          populate: { path: 'sender', select: 'name username avatar' },
        })
        .populate('reactions.user', 'name username avatar')
        .lean(),
    ]);

    const orderedMessages = rawMessages.reverse();

    // Sanitize reply references pointing to a deleted parent message without exposing deleted bubbles
    const formattedMessages = orderedMessages.map((doc: any) => {
      if (doc.replyTo && typeof doc.replyTo === 'object' && doc.replyTo.isDeletedForEveryone) {
        doc.replyTo.text = 'Original message deleted';
        doc.replyTo.mediaUrl = '';
        doc.replyTo.mediaType = 'none';
      }
      return doc;
    });

    sendSuccess(res, 'Messages fetched', {
      messages: formattedMessages,
      total,
      page,
      limit,
      hasMore: skip + formattedMessages.length < total,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching messages', 500);
  }
};

// POST /api/messages/:conversationId/send - Send a message
export const sendMessage = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const currentUserIdStr = currentUserId.toString();
    const conversationId = req.params.conversationId as string;
    const { text, mediaUrl, mediaType, replyToId, clientMessageId } = req.body;

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    const trimmedText = typeof text === 'string' ? text.trim() : '';
    const cleanMediaUrl = typeof mediaUrl === 'string' ? mediaUrl.trim() : '';
    if (!trimmedText && !cleanMediaUrl) {
      sendError(res, 'Message text or attachment is required', 400);
      return;
    }

    const cleanMediaType: 'image' | 'video' | 'file' | 'none' =
      mediaType === 'image' || mediaType === 'video' || mediaType === 'file' || mediaType === 'none'
        ? mediaType
        : cleanMediaUrl
        ? 'image'
        : 'none';

    const cleanClientMessageId =
      typeof clientMessageId === 'string' ? clientMessageId.trim().slice(0, 120) : '';

    // Fast in-process idempotency check BEFORE any DB query
    const cacheKey = cleanClientMessageId
      ? `${conversationId}:${currentUserIdStr}:${cleanClientMessageId}`
      : '';
    if (cacheKey) {
      const cachedPayload = getCachedClientMessage(cacheKey);
      if (cachedPayload) {
        sendSuccess(res, 'Message sent successfully', {
          message: cachedPayload,
          deduplicated: true,
        });
        return;
      }
    }

    // Stage 1: Parallelize conversation lookup, optional replyTo lookup, and bounded-window
    // idempotency check in 1 DB RTT (cuts critical-path DB work even further)
    const hasValidReplyTo = !!(replyToId && mongoose.Types.ObjectId.isValid(replyToId));
    const idempotencyCutoff = new Date(Date.now() - 5 * 60 * 1000);

    const [conversation, parentMsg, existingMsg] = await Promise.all([
      Conversation.findById(conversationId).select('participants').lean(),
      hasValidReplyTo
        ? Message.findOne({ _id: replyToId, conversation: conversationId })
            .select('_id text sender mediaUrl mediaType isDeletedForEveryone')
            .populate('sender', 'name username avatar')
            .lean()
        : Promise.resolve(null),
      cleanClientMessageId
        ? Message.findOne({
            conversation: conversationId,
            createdAt: { $gte: idempotencyCutoff },
            sender: currentUserId,
            clientMessageId: cleanClientMessageId,
          })
            .populate({
              path: 'replyTo',
              select: 'text sender mediaUrl mediaType isDeletedForEveryone',
              populate: { path: 'sender', select: 'name username avatar' },
            })
            .lean()
        : Promise.resolve(null),
    ]);

    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isMember = (conversation.participants || []).some(
      (p: any) => p.toString() === currentUserIdStr
    );
    if (!isMember) {
      sendError(res, 'Access denied', 403);
      return;
    }

    const targetUserId = (conversation.participants || []).find(
      (p: any) => p.toString() !== currentUserIdStr
    );
    if (!targetUserId) {
      sendError(res, 'Recipient not found', 400);
      return;
    }
    const targetUserIdStr = targetUserId.toString();

    // Stage 2: Parallelize recipient lookup & accepted friendship check (1 minimal DB RTT)
    const [targetUser, isFriendDoc] = await Promise.all([
      User.findById(targetUserId)
        .select('_id isActive privacySettings.blockedUsers notificationSettings')
        .lean(),
      FriendRequest.exists({
        status: 'accepted',
        $or: [
          { sender: currentUserId, receiver: targetUserId },
          { sender: targetUserId, receiver: currentUserId },
        ],
      }),
    ]);

    if (!targetUser) {
      sendError(res, 'Recipient not found', 404);
      return;
    }

    // Strictly enforce bidirectional blocks and accepted friendship (reusing req.user!)
    const check = evaluateMessagePermission(
      currentUserId,
      targetUser,
      req.user?.privacySettings?.blockedUsers || [],
      !!isFriendDoc
    );
    if (!check.allowed) {
      sendError(res, check.reason || 'Cannot send message', 403);
      return;
    }

    const senderSummary = {
      _id: currentUserId,
      name: req.user!.name,
      username: req.user!.username || '',
      avatar: req.user!.avatar || '',
    };

    // Idempotent retry: return previously persisted message without creating duplicates
    if (existingMsg) {
      sendSuccess(res, 'Message sent successfully', {
        message: formatIdempotentMessagePayload(existingMsg, senderSummary, cacheKey),
        deduplicated: true,
      });
      return;
    }

    const validatedReplyTo = parentMsg ? (parentMsg._id as mongoose.Types.ObjectId) : null;
    const messageId = new mongoose.Types.ObjectId();
    const now = new Date();
    const lastMsgText = (trimmedText || (cleanMediaUrl ? 'Sent an attachment' : '')).trim();

    // Stage 3: Atomically persist message before updating unread counts so concurrent retries dedupe safely
    const { existingPayload: dupPayload } = await persistMessageWithIdempotency({
      messageDoc: {
        _id: messageId,
        conversation: conversationId,
        sender: currentUserId,
        receiver: targetUserId,
        text: trimmedText,
        mediaUrl: cleanMediaUrl,
        mediaType: cleanMediaType,
        clientMessageId: cleanClientMessageId,
        replyTo: validatedReplyTo,
        isRead: false,
        deletedFor: [],
        reactions: [],
        isDeletedForEveryone: false,
        createdAt: now,
        updatedAt: now,
      },
      conversationId,
      currentUserId,
      targetUserIdStr,
      lastMsgText,
      now,
      cleanClientMessageId,
      senderSummary,
      cacheKey,
    });
    if (dupPayload) {
      sendSuccess(res, 'Message sent successfully', {
        message: dupPayload,
        deduplicated: true,
      });
      return;
    }

    // Assemble populated message directly in memory (eliminates redundant Message.findById().populate())
    let replyToPayload: any = null;
    if (parentMsg) {
      replyToPayload = {
        _id: parentMsg._id,
        text: parentMsg.isDeletedForEveryone ? 'This message was removed' : parentMsg.text,
        sender: parentMsg.sender,
        mediaUrl: parentMsg.isDeletedForEveryone ? '' : parentMsg.mediaUrl,
        mediaType: parentMsg.isDeletedForEveryone ? 'none' : parentMsg.mediaType,
        isDeletedForEveryone: !!parentMsg.isDeletedForEveryone,
      };
    }

    const populatedMessage: any = {
      _id: messageId,
      conversation: conversationId,
      sender: senderSummary,
      receiver: targetUserId,
      text: trimmedText,
      mediaUrl: cleanMediaUrl,
      mediaType: cleanMediaType,
      ...(cleanClientMessageId ? { clientMessageId: cleanClientMessageId } : {}),
      replyTo: replyToPayload,
      reactions: [],
      deletedFor: [],
      isDeletedForEveryone: false,
      deletedAt: null,
      isRead: false,
      readAt: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    if (cacheKey) {
      setCachedClientMessage(cacheKey, populatedMessage);
    }

    // Stage 4: Realtime dispatch to recipient (fast 120ms wait + waitUntil so Pusher delivers fast
    // without blocking sender ACK)
    await realtimeEngine.sendToUserAsync(
      targetUserIdStr,
      'new_message',
      {
        conversationId,
        message: populatedMessage,
      },
      120
    );

    // Stage 5: Non-blocking DM notification hook (pushes when recipient allows messages & chat is not muted;
    // habit-only history policy still keeps DMs out of the habit notification bell list)
    const recipientSettings = targetUser.notificationSettings;
    const isConvMuted = (recipientSettings?.mutedConversations || []).some(
      (id: any) => id.toString() === conversationId.toString()
    );
    const allowMessagePush = recipientSettings?.messages !== false && !isConvMuted;
    const showPreview = recipientSettings?.messagePreview !== false;

    const senderName = req.user!.name || 'Someone';
    const notifBody = showPreview
      ? trimmedText
        ? `${senderName}: ${trimmedText.length > 80 ? trimmedText.substring(0, 80) + '...' : trimmedText}`
        : `${senderName} sent an image.`
      : `You have a new message from ${senderName}.`;

    runBackgroundTask(
      dispatchNotification({
        userId: targetUserId,
        senderId: currentUserId,
        title: 'New Message',
        message: notifBody,
        type: 'message',
        url: `/messages?conversationId=${conversationId}&messageId=${messageId}`,
        tag: `chat-${conversationId}`,
        dedupeKey: `msg-${messageId}`,
        skipPush: !allowMessagePush,
        preloadedRecipient: targetUser,
        preloadedSender: senderSummary,
        metadata: {
          conversationId: conversationId.toString(),
          messageId: messageId.toString(),
          senderId: currentUserIdStr,
          senderName: req.user!.name,
          senderAvatar: req.user!.avatar,
          isMuted: isConvMuted || !allowMessagePush,
        },
      }),
      'chat-notification'
    );

    sendSuccess(res, 'Message sent successfully', { message: populatedMessage });
  } catch (error: any) {
    sendError(res, error.message || 'Error sending message', 500);
  }
};

// DELETE /api/messages/:messageId/me - Delete message for current user only
export const deleteMessageForMe = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const messageId = req.params.messageId as string;

    if (!messageId || !mongoose.Types.ObjectId.isValid(messageId)) {
      sendError(res, 'Invalid message ID', 400);
      return;
    }

    const message = await Message.findById(messageId);
    if (!message) {
      sendError(res, 'Message not found', 404);
      return;
    }

    const isParticipant =
      message.sender.toString() === currentUserId.toString() ||
      message.receiver.toString() === currentUserId.toString();
    if (!isParticipant) {
      sendError(res, 'Access denied', 403);
      return;
    }

    await Message.findByIdAndUpdate(messageId, {
      $addToSet: { deletedFor: currentUserId },
    });

    const convDoc = await Conversation.findById(message.conversation).select('clearedAt').lean();
    const clearedAt = readMapOrRecord<Date | string>(convDoc?.clearedAt, currentUserId.toString()) || null;
    const nextLastMessage = await findLatestVisibleLastMessage(
      message.conversation,
      currentUserId,
      clearedAt
    );

    sendSuccess(res, 'Message deleted for you', {
      messageId,
      conversationId: message.conversation.toString(),
      lastMessage: nextLastMessage || null,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error deleting message', 500);
  }
};

// DELETE /api/messages/:messageId/everyone - Delete message for everyone (Author only)
export const deleteMessageForEveryone = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const messageId = req.params.messageId as string;

    if (!messageId || !mongoose.Types.ObjectId.isValid(messageId)) {
      sendError(res, 'Invalid message ID', 400);
      return;
    }

    const message = await Message.findById(messageId);
    if (!message) {
      sendError(res, 'Message not found', 404);
      return;
    }

    // Author check
    if (message.sender.toString() !== currentUserId.toString()) {
      sendError(res, 'Only the author can delete this message for everyone', 403);
      return;
    }

    message.isDeletedForEveryone = true;
    message.deletedAt = new Date();
    message.text = '';
    message.mediaUrl = '';
    message.mediaType = 'none';
    message.reactions = [];
    await message.save();

    // Recalculate conversation lastMessage from the latest remaining non-deleted message
    // so deleted-message placeholders never appear in conversation previews.
    const nextLastMessage = await findLatestVisibleLastMessage(message.conversation);
    if (nextLastMessage) {
      await Conversation.updateOne(
        { _id: message.conversation },
        {
          $set: {
            lastMessage: {
              text: nextLastMessage.text,
              sender: (nextLastMessage.sender as any)?._id || nextLastMessage.sender,
              createdAt: nextLastMessage.createdAt,
              isRead: nextLastMessage.isRead,
            },
          },
        }
      );
    } else {
      await Conversation.updateOne(
        { _id: message.conversation },
        {
          $unset: { lastMessage: 1 },
        }
      );
    }

    const recipientId = message.receiver.toString();
    const payload = {
      conversationId: message.conversation.toString(),
      messageId: message._id.toString(),
      isDeletedForEveryone: true,
      lastMessage: nextLastMessage || null,
    };

    realtimeEngine.sendToUser(recipientId, 'message_deleted', payload);
    realtimeEngine.sendToUser(currentUserId.toString(), 'message_deleted', payload);

    sendSuccess(res, 'Message deleted for everyone', {
      messageId: message._id,
      conversationId: message.conversation.toString(),
      isDeletedForEveryone: true,
      lastMessage: nextLastMessage || null,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error deleting message for everyone', 500);
  }
};

// POST /api/messages/:messageId/reaction - Add, change or remove emoji reaction
export const toggleReaction = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const messageId = req.params.messageId as string;
    const { emoji } = req.body;

    if (!messageId || !mongoose.Types.ObjectId.isValid(messageId)) {
      sendError(res, 'Invalid message ID', 400);
      return;
    }

    if (!emoji || typeof emoji !== 'string') {
      sendError(res, 'Valid emoji is required', 400);
      return;
    }

    const message = await Message.findById(messageId);
    if (!message) {
      sendError(res, 'Message not found', 404);
      return;
    }

    if (message.isDeletedForEveryone) {
      sendError(res, 'Cannot react to a deleted message', 400);
      return;
    }

    const isParticipant =
      message.sender.toString() === currentUserId.toString() ||
      message.receiver.toString() === currentUserId.toString();
    if (!isParticipant) {
      sendError(res, 'Access denied', 403);
      return;
    }

    const existingIndex = message.reactions.findIndex(
      (r) => r.user.toString() === currentUserId.toString()
    );

    if (existingIndex > -1) {
      if (message.reactions[existingIndex].emoji === emoji) {
        // Toggle off
        message.reactions.splice(existingIndex, 1);
      } else {
        // Update reaction emoji
        message.reactions[existingIndex].emoji = emoji;
        message.reactions[existingIndex].createdAt = new Date();
      }
    } else {
      // Add reaction
      message.reactions.push({
        user: currentUserId,
        emoji,
        createdAt: new Date(),
      } as any);
    }

    await message.save();

    const updated = await Message.findById(messageId)
      .populate('reactions.user', 'name username avatar');

    const payload = {
      conversationId: message.conversation.toString(),
      messageId: message._id.toString(),
      reactions: updated?.reactions || [],
    };

    const otherUserId =
      message.sender.toString() === currentUserId.toString()
        ? message.receiver.toString()
        : message.sender.toString();

    realtimeEngine.sendToUser(otherUserId, 'message_reaction', payload);
    realtimeEngine.sendToUser(currentUserId.toString(), 'message_reaction', payload);

    sendSuccess(res, 'Reaction updated', {
      messageId: message._id,
      reactions: updated?.reactions || [],
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error updating reaction', 500);
  }
};

// POST /api/messages/conversations/:conversationId/clear - Clear chat history for current user only
export const clearConversationHistory = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const conversationId = req.params.conversationId as string;

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === currentUserId.toString()
    );
    if (!isParticipant) {
      sendError(res, 'Access denied', 403);
      return;
    }

    // Enforce current accepted friendship for conversation search
    const otherUserId = conversation.participants.find(
      (p) => p.toString() !== currentUserId.toString()
    );
    if (otherUserId) {
      const targetUser = await User.findById(otherUserId);
      if (targetUser) {
        const check = await canUserMessageTarget(currentUserId, targetUser);
        if (!check.allowed) {
          sendError(res, check.reason || 'Accepted friendship required', 403);
          return;
        }
      }
    }

    if (!conversation.clearedAt) {
      conversation.clearedAt = new Map();
    }
    const lastMsgMs = conversation.lastMessage?.createdAt
      ? new Date(conversation.lastMessage.createdAt).getTime()
      : 0;
    const clearCutoff = new Date(Math.max(Date.now(), lastMsgMs + 1));
    conversation.clearedAt.set(currentUserId.toString(), clearCutoff);

    // Reset unread count for current user
    if (conversation.unreadCount) {
      conversation.unreadCount.set(currentUserId.toString(), 0);
    }

    await conversation.save();

    sendSuccess(res, 'Chat history cleared successfully', { conversationId });
  } catch (error: any) {
    sendError(res, error.message || 'Error clearing chat history', 500);
  }
};

// DELETE /api/messages/conversations/:conversationId - Delete conversation from current user's list
export const deleteConversation = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const conversationId = req.params.conversationId as string;

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === currentUserId.toString()
    );
    if (!isParticipant) {
      sendError(res, 'Access denied', 403);
      return;
    }

    // Enforce current accepted friendship for conversation search
    const otherUserId = conversation.participants.find(
      (p) => p.toString() !== currentUserId.toString()
    );
    if (otherUserId) {
      const targetUser = await User.findById(otherUserId);
      if (targetUser) {
        const check = await canUserMessageTarget(currentUserId, targetUser);
        if (!check.allowed) {
          sendError(res, check.reason || 'Accepted friendship required', 403);
          return;
        }
      }
    }

    if (!conversation.hiddenFor) {
      conversation.hiddenFor = [];
    }
    if (!conversation.hiddenFor.some((id: any) => id.toString() === currentUserId.toString())) {
      conversation.hiddenFor.push(currentUserId);
    }

    if (!conversation.clearedAt) {
      conversation.clearedAt = new Map();
    }
    const lastMsgMs = conversation.lastMessage?.createdAt
      ? new Date(conversation.lastMessage.createdAt).getTime()
      : 0;
    const deleteCutoff = new Date(Math.max(Date.now(), lastMsgMs + 1));
    conversation.clearedAt.set(currentUserId.toString(), deleteCutoff);

    if (conversation.unreadCount) {
      conversation.unreadCount.set(currentUserId.toString(), 0);
    }

    await conversation.save();

    sendSuccess(res, 'Conversation deleted from list', { conversationId });
  } catch (error: any) {
    sendError(res, error.message || 'Error deleting conversation', 500);
  }
};

// GET /api/messages/:conversationId/search - Search messages in conversation
export const searchConversation = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const conversationId = req.params.conversationId as string;
    const query = ((req.query.q as string) || '').trim();

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    if (!query) {
      sendSuccess(res, 'No query provided', { results: [], totalMatches: 0 });
      return;
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === currentUserId.toString()
    );
    if (!isParticipant) {
      sendError(res, 'Access denied', 403);
      return;
    }

    // Enforce current accepted friendship for conversation search
    const otherUserId = conversation.participants.find(
      (p) => p.toString() !== currentUserId.toString()
    );
    if (otherUserId) {
      const targetUser = await User.findById(otherUserId);
      if (targetUser) {
        const check = await canUserMessageTarget(currentUserId, targetUser);
        if (!check.allowed) {
          sendError(res, check.reason || 'Accepted friendship required', 403);
          return;
        }
      }
    }

    const clearedTime = conversation.clearedAt ? conversation.clearedAt.get(currentUserId.toString()) : null;
    const includeDeletedParam = String(req.query.includeDeleted || '').toLowerCase() === 'true';
    const wantsDeletedResults = includeDeletedParam || /\b(deleted|removed)\b/i.test(query);

    const filter: any = {
      conversation: conversationId,
      deletedFor: { $ne: currentUserId },
      isDeletedForEveryone: { $ne: true },
      text: { $regex: escapeRegex(query), $options: 'i' },
    };

    if (clearedTime) {
      filter.createdAt = { $gt: clearedTime };
    }

    const deletedFilter: any = {
      conversation: conversationId,
      deletedFor: { $ne: currentUserId },
      isDeletedForEveryone: true,
    };
    if (clearedTime) {
      deletedFilter.createdAt = { $gt: clearedTime };
    }

    const [results, deletedMatches] = await Promise.all([
      Message.find(filter)
        .populate('sender', 'name username avatar')
        .sort({ createdAt: 1 })
        .limit(100)
        .lean(),
      wantsDeletedResults
        ? Message.find(deletedFilter)
            .populate('sender', 'name username avatar')
            .sort({ createdAt: 1 })
            .limit(25)
            .lean()
        : Promise.resolve([]),
    ]);

    const combined = [
      ...results.map((m: any) => ({
        _id: m._id,
        text: m.text,
        createdAt: m.createdAt,
        sender: m.sender,
        isDeletedForEveryone: false,
      })),
      ...deletedMatches.map((m: any) => ({
        _id: m._id,
        text: 'Deleted message',
        createdAt: m.createdAt,
        deletedAt: m.deletedAt || null,
        sender: m.sender,
        isDeletedForEveryone: true,
      })),
    ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    sendSuccess(res, 'Search completed', {
      results: combined,
      totalMatches: combined.length,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error searching conversation', 500);
  }
};

// POST /api/messages/:conversationId/read - Mark messages in conversation as read
export const markMessagesRead = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const currentUserIdStr = currentUserId.toString();
    const conversationId = req.params.conversationId as string;

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    const conversation = await Conversation.findById(conversationId)
      .select('participants')
      .lean();
    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isMember = (conversation.participants || []).some(
      (p: any) => p.toString() === currentUserIdStr
    );
    if (!isMember) {
      sendError(res, 'Access denied', 403);
      return;
    }

    // Strictly enforce current accepted friendship — unfriended users cannot access old conversations
    const otherUserId = (conversation.participants || []).find(
      (p: any) => p.toString() !== currentUserIdStr
    );
    if (otherUserId) {
      const [targetUser, isFriendDoc] = await Promise.all([
        User.findById(otherUserId).select('_id privacySettings.blockedUsers').lean(),
        FriendRequest.exists({
          status: 'accepted',
          $or: [
            { sender: currentUserId, receiver: otherUserId },
            { sender: otherUserId, receiver: currentUserId },
          ],
        }),
      ]);
      if (!targetUser) {
        sendError(res, 'User not found', 404);
        return;
      }
      const check = evaluateMessagePermission(
        currentUserId,
        targetUser,
        req.user?.privacySettings?.blockedUsers || [],
        !!isFriendDoc
      );
      if (!check.allowed) {
        sendError(res, check.reason || 'Accepted friendship required to view this conversation', 403);
        return;
      }
    }

    const readAt = new Date();
    // Mark unread messages as read and reset conversation unread count atomically in parallel
    await Promise.all([
      Message.updateMany(
        {
          conversation: conversationId,
          receiver: currentUserId,
          isRead: false,
        },
        {
          $set: {
            isRead: true,
            readAt,
          },
        }
      ),
      Conversation.updateOne(
        { _id: conversationId },
        {
          $set: {
            [`unreadCount.${currentUserIdStr}`]: 0,
          },
        }
      ),
    ]);

    // Notify the other participant only when user has Read Receipts enabled
    if (otherUserId && req.user?.privacySettings?.readReceipts !== false) {
      await realtimeEngine.sendToUserAsync(
        otherUserId.toString(),
        'messages_read',
        {
          conversationId,
          readBy: currentUserId,
          readAt,
        },
        200
      );
    }

    sendSuccess(res, 'Messages marked as read');
  } catch (error: any) {
    sendError(res, error.message || 'Error updating read receipts', 500);
  }
};

// POST /api/messages/:conversationId/typing - Send typing indicator
export const sendTypingStatus = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const currentUserIdStr = currentUserId.toString();
    const conversationId = req.params.conversationId as string;
    const { isTyping } = req.body;

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    const conversation = await Conversation.findById(conversationId)
      .select('participants')
      .lean();
    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isParticipant = (conversation.participants || []).some(
      (p: any) => p.toString() === currentUserIdStr
    );
    if (!isParticipant) {
      sendError(res, 'Access denied', 403);
      return;
    }

    const otherUserId = (conversation.participants || []).find(
      (p: any) => p.toString() !== currentUserIdStr
    );

    if (otherUserId) {
      const [targetUser, isFriendDoc] = await Promise.all([
        User.findById(otherUserId).select('_id privacySettings.blockedUsers').lean(),
        FriendRequest.exists({
          status: 'accepted',
          $or: [
            { sender: currentUserId, receiver: otherUserId },
            { sender: otherUserId, receiver: currentUserId },
          ],
        }),
      ]);
      if (!targetUser) {
        sendError(res, 'Recipient not found', 404);
        return;
      }
      const check = evaluateMessagePermission(
        currentUserId,
        targetUser,
        req.user?.privacySettings?.blockedUsers || [],
        !!isFriendDoc
      );
      if (!check.allowed) {
        sendError(res, check.reason || 'You can only interact with accepted friends', 403);
        return;
      }

      realtimeEngine.sendToUser(otherUserId.toString(), 'typing', {
        conversationId,
        userId: currentUserId,
        isTyping: !!isTyping,
      });
    }

    sendSuccess(res, 'Typing status sent', { success: true });
  } catch (error: any) {
    sendError(res, error.message || 'Error sending typing status', 500);
  }
};

// POST /api/messages/upload - Upload chat attachment image
export const uploadAttachment = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.file) {
      sendError(res, 'Please provide a file attachment', 400);
      return;
    }

    const uploadRes = await uploadBufferToStorage(req.file.buffer, {
      folder: 'messages',
      filename: req.file.originalname,
      mimetype: req.file.mimetype,
    });
    const mediaUrl = uploadRes.url;
    const mediaType = req.file.mimetype.startsWith('video/') ? 'video' : 'image';

    sendSuccess(res, 'Attachment uploaded', {
      mediaUrl,
      mediaType,
      bytes: uploadRes.bytes ?? req.file.size,
      provider: uploadRes.provider,
      ...(uploadRes.width ? { width: uploadRes.width } : {}),
      ...(uploadRes.height ? { height: uploadRes.height } : {}),
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error uploading message media', 500);
  }
};

// POST /api/messages/:conversationId/send-media - Single-RTT upload + persist + realtime dispatch
// Eliminates the redundant second serverless HTTP round-trip (/upload -> /send) while strictly
// enforcing conversation membership, accepted friendship / block privacy, and clientMessageId
// idempotency BEFORE writing anything to cloud/GridFS storage.
export const sendMediaMessage = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const currentUserIdStr = currentUserId.toString();
    const conversationId = req.params.conversationId as string;
    const { text, replyToId, clientMessageId } = req.body || {};

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    const trimmedText = typeof text === 'string' ? text.trim() : '';
    if (!req.file && !trimmedText) {
      sendError(res, 'Please provide a file attachment or message text', 400);
      return;
    }

    const cleanClientMessageId =
      typeof clientMessageId === 'string' ? clientMessageId.trim().slice(0, 120) : '';

    // Stage 1: Minimal lean conversation lookup BEFORE any storage upload
    const conversation = await Conversation.findById(conversationId)
      .select('participants')
      .lean();
    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isMember = (conversation.participants || []).some(
      (p: any) => p.toString() === currentUserIdStr
    );
    if (!isMember) {
      sendError(res, 'Access denied', 403);
      return;
    }

    const targetUserId = (conversation.participants || []).find(
      (p: any) => p.toString() !== currentUserIdStr
    );
    if (!targetUserId) {
      sendError(res, 'Recipient not found', 400);
      return;
    }
    const targetUserIdStr = targetUserId.toString();

    // Fast in-process idempotency check BEFORE DB queries or storage write
    const cacheKey = cleanClientMessageId
      ? `${conversationId}:${currentUserIdStr}:${cleanClientMessageId}`
      : '';
    if (cacheKey) {
      const cachedPayload = getCachedClientMessage(cacheKey);
      if (cachedPayload) {
        sendSuccess(res, 'Message sent successfully', {
          message: cachedPayload,
          deduplicated: true,
        });
        return;
      }
    }

    // Stage 2: Parallelize recipient lookup, accepted friendship check, optional replyTo lookup,
    // and bounded-window idempotency lookup — all BEFORE touching cloud/GridFS storage.
    const hasValidReplyTo = !!(replyToId && mongoose.Types.ObjectId.isValid(replyToId));
    const idempotencyCutoff = new Date(Date.now() - 5 * 60 * 1000);

    const [targetUser, isFriendDoc, parentMsg, existingMsg] = await Promise.all([
      User.findById(targetUserId)
        .select('_id isActive privacySettings.blockedUsers notificationSettings')
        .lean(),
      FriendRequest.exists({
        status: 'accepted',
        $or: [
          { sender: currentUserId, receiver: targetUserId },
          { sender: targetUserId, receiver: currentUserId },
        ],
      }),
      hasValidReplyTo
        ? Message.findOne({ _id: replyToId, conversation: conversationId })
            .select('_id text sender mediaUrl mediaType isDeletedForEveryone')
            .populate('sender', 'name username avatar')
            .lean()
        : Promise.resolve(null),
      cleanClientMessageId
        ? Message.findOne({
            conversation: conversationId,
            createdAt: { $gte: idempotencyCutoff },
            sender: currentUserId,
            clientMessageId: cleanClientMessageId,
          })
            .populate({
              path: 'replyTo',
              select: 'text sender mediaUrl mediaType isDeletedForEveryone',
              populate: { path: 'sender', select: 'name username avatar' },
            })
            .lean()
        : Promise.resolve(null),
    ]);

    if (!targetUser) {
      sendError(res, 'Recipient not found', 404);
      return;
    }

    // Strictly enforce bidirectional blocks and accepted friendship BEFORE uploading media
    const check = evaluateMessagePermission(
      currentUserId,
      targetUser,
      req.user?.privacySettings?.blockedUsers || [],
      !!isFriendDoc
    );
    if (!check.allowed) {
      sendError(res, check.reason || 'Cannot send message', 403);
      return;
    }

    const senderSummary = {
      _id: currentUserId,
      name: req.user!.name,
      username: req.user!.username || '',
      avatar: req.user!.avatar || '',
    };

    // Idempotent retry: return previously persisted message with ZERO duplicate upload or DB write
    if (existingMsg) {
      sendSuccess(res, 'Message sent successfully', {
        message: formatIdempotentMessagePayload(existingMsg, senderSummary, cacheKey),
        deduplicated: true,
      });
      return;
    }

    // Stage 3A: Upload attachment directly to persistent storage (Cloudinary or MongoDB GridFS)
    let cleanMediaUrl = '';
    let cleanMediaType: 'image' | 'video' | 'file' | 'none' = 'none';
    let uploadMeta: { provider?: string; bytes?: number } | undefined;

    if (req.file) {
      const uploadRes = await uploadBufferToStorage(req.file.buffer, {
        folder: 'messages',
        filename: req.file.originalname,
        mimetype: req.file.mimetype,
      });
      cleanMediaUrl = uploadRes.url;
      cleanMediaType = req.file.mimetype.startsWith('video/') ? 'video' : 'image';
      uploadMeta = {
        provider: uploadRes.provider,
        bytes: uploadRes.bytes ?? req.file.size,
      };
    }

    const validatedReplyTo = parentMsg ? (parentMsg._id as mongoose.Types.ObjectId) : null;
    const messageId = new mongoose.Types.ObjectId();
    const now = new Date();
    const lastMsgText = (trimmedText || (cleanMediaUrl ? 'Sent an attachment' : '')).trim();

    // Stage 3B: Atomically persist media message before updating unread counts
    const { existingPayload: dupMediaPayload } = await persistMessageWithIdempotency({
      messageDoc: {
        _id: messageId,
        conversation: conversationId,
        sender: currentUserId,
        receiver: targetUserId,
        text: trimmedText,
        mediaUrl: cleanMediaUrl,
        mediaType: cleanMediaType,
        clientMessageId: cleanClientMessageId,
        replyTo: validatedReplyTo,
        isRead: false,
        deletedFor: [],
        reactions: [],
        isDeletedForEveryone: false,
        createdAt: now,
        updatedAt: now,
      },
      conversationId,
      currentUserId,
      targetUserIdStr,
      lastMsgText,
      now,
      cleanClientMessageId,
      senderSummary,
      cacheKey,
    });
    if (dupMediaPayload) {
      sendSuccess(res, 'Message sent successfully', {
        message: dupMediaPayload,
        deduplicated: true,
      });
      return;
    }

    // Assemble populated message directly in memory (zero extra populate query)
    let replyToPayload: any = null;
    if (parentMsg) {
      replyToPayload = {
        _id: parentMsg._id,
        text: parentMsg.isDeletedForEveryone ? 'This message was removed' : parentMsg.text,
        sender: parentMsg.sender,
        mediaUrl: parentMsg.isDeletedForEveryone ? '' : parentMsg.mediaUrl,
        mediaType: parentMsg.isDeletedForEveryone ? 'none' : parentMsg.mediaType,
        isDeletedForEveryone: !!parentMsg.isDeletedForEveryone,
      };
    }

    const populatedMessage: any = {
      _id: messageId,
      conversation: conversationId,
      sender: senderSummary,
      receiver: targetUserId,
      text: trimmedText,
      mediaUrl: cleanMediaUrl,
      mediaType: cleanMediaType,
      ...(cleanClientMessageId ? { clientMessageId: cleanClientMessageId } : {}),
      replyTo: replyToPayload,
      reactions: [],
      deletedFor: [],
      isDeletedForEveryone: false,
      deletedAt: null,
      isRead: false,
      readAt: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    if (cacheKey) {
      setCachedClientMessage(cacheKey, populatedMessage);
    }

    // Stage 4: Realtime dispatch to recipient (bounded wait + waitUntil)
    await realtimeEngine.sendToUserAsync(
      targetUserIdStr,
      'new_message',
      {
        conversationId,
        message: populatedMessage,
      },
      250
    );

    // Stage 5: Persistent in-app notification off the critical ACK path (push disabled for DMs)
    const recipientSettings = targetUser.notificationSettings;
    const isConvMuted = (recipientSettings?.mutedConversations || []).some(
      (id: any) => id.toString() === conversationId.toString()
    );
    const allowMessagePush = recipientSettings?.messages !== false && !isConvMuted;
    const showPreview = recipientSettings?.messagePreview !== false;

    const senderName = req.user!.name || 'Someone';
    const notifBody = showPreview
      ? trimmedText
        ? `${senderName}: ${trimmedText.length > 80 ? trimmedText.substring(0, 80) + '...' : trimmedText}`
        : `${senderName} sent an image.`
      : `You have a new message from ${senderName}.`;

    const notifBg = runBackgroundTask(
      dispatchNotification({
        userId: targetUserId,
        senderId: currentUserId,
        title: 'New Message',
        message: notifBody,
        type: 'message',
        url: `/messages?conversationId=${conversationId}&messageId=${messageId}`,
        tag: `chat-${conversationId}`,
        dedupeKey: `msg-${messageId}`,
        skipPush: !allowMessagePush,
        preloadedRecipient: targetUser,
        preloadedSender: senderSummary,
        metadata: {
          conversationId: conversationId.toString(),
          messageId: messageId.toString(),
          senderId: currentUserIdStr,
          senderName: req.user!.name,
          senderAvatar: req.user!.avatar,
          isMuted: isConvMuted || !allowMessagePush,
        },
      }),
      'chat-media-notification'
    );

    if (notifBg.via === 'untracked-serverless') {
      let notifTimer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          notifBg.promise,
          new Promise<void>((resolve) => {
            notifTimer = setTimeout(resolve, 2500);
            if (notifTimer && typeof notifTimer.unref === 'function') notifTimer.unref();
          }),
        ]);
      } finally {
        if (notifTimer) clearTimeout(notifTimer);
      }
    }

    sendSuccess(res, 'Message sent successfully', {
      message: populatedMessage,
      ...(uploadMeta ? { upload: uploadMeta } : {}),
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error sending media message', 500);
  }
};

// POST /api/messages/conversations/:conversationId/mute - Toggle conversation mute
export const toggleMuteConversation = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user!._id;
    const conversationId = req.params.conversationId as string;

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    const user = await User.findById(userId);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (!user.notificationSettings) {
      user.notificationSettings = {
        messages: true,
        voiceCalls: true,
        videoCalls: true,
        sound: true,
        messagePreview: true,
        mutedConversations: [],
      };
    }

    const mutedIndex = user.notificationSettings.mutedConversations.findIndex(
      (id) => id.toString() === conversationId.toString()
    );

    let isMuted = false;
    if (mutedIndex > -1) {
      user.notificationSettings.mutedConversations.splice(mutedIndex, 1);
      isMuted = false;
    } else {
      user.notificationSettings.mutedConversations.push(new mongoose.Types.ObjectId(conversationId));
      isMuted = true;
    }

    await user.save();
    sendSuccess(res, isMuted ? 'Conversation muted' : 'Conversation unmuted', { isMuted });
  } catch (error: any) {
    sendError(res, error.message || 'Error toggling conversation mute', 500);
  }
};
