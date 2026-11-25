import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Conversation, IConversation } from '../models/Conversation';
import { Message } from '../models/Message';
import { User } from '../models/User';
import { Notification } from '../models/Notification';
import { FriendRequest } from '../models/FriendRequest';
import { Follow } from '../models/Follow';
import { realtimeEngine } from '../utils/realtimeEngine';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { dispatchNotification } from '../utils/notificationDispatcher';
import { uploadBufferToStorage } from '../utils/cloudStorage';

// Helper: strictly enforce that users can ONLY message accepted friends (and neither blocked)
const canUserMessageTarget = async (
  senderId: mongoose.Types.ObjectId,
  targetUser: any
): Promise<{ allowed: boolean; reason?: string }> => {
  // Check bidirectional blocks
  const isBlockedByTarget = (targetUser.privacySettings?.blockedUsers || []).some(
    (bId: any) => bId.toString() === senderId.toString()
  );
  if (isBlockedByTarget) {
    return { allowed: false, reason: 'You cannot message this user' };
  }

  const senderUser = await User.findById(senderId).select('privacySettings.blockedUsers').lean();
  const hasBlockedTarget = (senderUser?.privacySettings?.blockedUsers || []).some(
    (bId: any) => bId.toString() === targetUser._id.toString()
  );
  if (hasBlockedTarget) {
    return { allowed: false, reason: 'Unblock this user before sending messages' };
  }

  // Strictly require an accepted friendship before messaging
  const isFriend = await FriendRequest.exists({
    status: 'accepted',
    $or: [
      { sender: senderId, receiver: targetUser._id },
      { sender: targetUser._id, receiver: senderId },
    ],
  });

  if (!isFriend) {
    return {
      allowed: false,
      reason: 'You can only message accepted friends. Send a friend request first.',
    };
  }

  return { allowed: true };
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

// GET /api/messages/conversations - List all conversations with current accepted friends (excluding deleted/hidden)
export const getConversations = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;

    // Get current user's muted conversations, blocked list, and current accepted friends
    const [currentUser, friendIdSet, blockedMeDocs] = await Promise.all([
      User.findById(userId).select('notificationSettings privacySettings.blockedUsers').lean(),
      getAcceptedFriendIdSet(userId),
      User.find({ 'privacySettings.blockedUsers': userId }).select('_id').lean(),
    ]);

    const mutedList: string[] = (currentUser?.notificationSettings?.mutedConversations || []).map((id: any) =>
      id.toString()
    );
    const blockedSet = new Set<string>([
      ...(currentUser?.privacySettings?.blockedUsers || []).map((id: any) => id.toString()),
      ...blockedMeDocs.map((u: any) => u._id.toString()),
    ]);

    const conversations = await Conversation.find({
      participants: userId,
      hiddenFor: { $ne: userId },
    })
      .populate('participants', 'name username displayId avatar headline')
      .populate('lastMessage.sender', 'name username')
      .sort({ updatedAt: -1 });

    // Strictly include ONLY conversations with current accepted friends who are not blocked
    const eligibleConversations = conversations.filter((conv) => {
      const otherParticipant = (conv.participants as any[]).find(
        (p) => p._id.toString() !== userId.toString()
      );
      if (!otherParticipant) return false;
      const otherId = otherParticipant._id.toString();
      return friendIdSet.has(otherId) && !blockedSet.has(otherId);
    });

    const formatted = eligibleConversations.map((conv) => {
      const otherParticipant = (conv.participants as any[]).find(
        (p) => p._id.toString() !== userId.toString()
      );

      const unread = conv.unreadCount ? (conv.unreadCount.get(userId.toString()) || 0) : 0;
      const isOnline = otherParticipant ? realtimeEngine.isUserOnline(otherParticipant._id.toString()) : false;

      // Check if user cleared chat history after last message
      const clearedAt = conv.clearedAt ? conv.clearedAt.get(userId.toString()) : null;
      let lastMsg = conv.lastMessage;
      if (lastMsg && clearedAt && lastMsg.createdAt && new Date(lastMsg.createdAt) <= new Date(clearedAt)) {
        lastMsg = undefined;
      }

      const isMuted = mutedList.includes(conv._id.toString());

      return {
        _id: conv._id,
        otherUser: otherParticipant
          ? {
              _id: otherParticipant._id,
              name: otherParticipant.name,
              username: otherParticipant.username,
              displayId: otherParticipant.displayId,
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
    });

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
    let visibleLastMsg = conv.lastMessage;
    if (
      visibleLastMsg &&
      clearedAt &&
      visibleLastMsg.createdAt &&
      new Date(visibleLastMsg.createdAt) <= new Date(clearedAt)
    ) {
      visibleLastMsg = undefined;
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
    const conversationId = req.params.conversationId as string;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const search = (req.query.search as string)?.trim();

    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
      sendError(res, 'Invalid conversation ID', 400);
      return;
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isMember = conversation.participants.some(
      (p) => p.toString() === currentUserId.toString()
    );
    if (!isMember) {
      sendError(res, 'Access denied', 403);
      return;
    }

    // Strictly enforce current accepted friendship — unfriended users cannot access old conversations
    const otherUserId = conversation.participants.find(
      (p) => p.toString() !== currentUserId.toString()
    );
    if (otherUserId) {
      const targetUser = await User.findById(otherUserId);
      if (!targetUser) {
        sendError(res, 'User not found', 404);
        return;
      }
      const check = await canUserMessageTarget(currentUserId, targetUser);
      if (!check.allowed) {
        sendError(res, check.reason || 'Accepted friendship required to view this conversation', 403);
        return;
      }
    }

    const clearedTime = conversation.clearedAt ? conversation.clearedAt.get(currentUserId.toString()) : null;

    const query: any = {
      conversation: conversationId,
      deletedFor: { $ne: currentUserId },
    };

    if (clearedTime) {
      query.createdAt = { $gt: clearedTime };
    }

    if (search) {
      query.text = { $regex: search, $options: 'i' };
      query.isDeletedForEveryone = { $ne: true };
    }

    const total = await Message.countDocuments(query);
    const sliceEnd = Math.max(0, total - (page - 1) * limit);
    const sliceStart = Math.max(0, total - page * limit);
    const actualLimit = Math.max(0, sliceEnd - sliceStart);

    const messages =
      actualLimit > 0
        ? await Message.find(query)
            .populate('sender', 'name username avatar')
            .populate({
              path: 'replyTo',
              select: 'text sender mediaUrl mediaType isDeletedForEveryone',
              populate: { path: 'sender', select: 'name username avatar' },
            })
            .populate('reactions.user', 'name username avatar')
            .sort({ createdAt: 1 })
            .skip(sliceStart)
            .limit(actualLimit)
        : [];

    // Sanitize messages deleted for everyone
    const formattedMessages = messages.map((m) => {
      const doc: any = m.toObject();
      if (doc.isDeletedForEveryone) {
        doc.text = 'This message was removed';
        doc.mediaUrl = '';
        doc.mediaType = 'none';
        doc.reactions = [];
      }
      if (doc.replyTo && typeof doc.replyTo === 'object' && doc.replyTo.isDeletedForEveryone) {
        doc.replyTo.text = 'This message was removed';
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
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching messages', 500);
  }
};

// POST /api/messages/:conversationId/send - Send a message
export const sendMessage = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user!._id;
    const conversationId = req.params.conversationId as string;
    const { text, mediaUrl, mediaType, replyToId } = req.body;

    if (!text && !mediaUrl) {
      sendError(res, 'Message text or attachment is required', 400);
      return;
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isMember = conversation.participants.some(
      (p) => p.toString() === currentUserId.toString()
    );
    if (!isMember) {
      sendError(res, 'Access denied', 403);
      return;
    }

    // Strictly enforce current accepted friendship — unfriended users cannot access old conversations
    const otherUserId = conversation.participants.find(
      (p) => p.toString() !== currentUserId.toString()
    );
    if (otherUserId) {
      const targetUser = await User.findById(otherUserId);
      if (!targetUser) {
        sendError(res, 'User not found', 404);
        return;
      }
      const check = await canUserMessageTarget(currentUserId, targetUser);
      if (!check.allowed) {
        sendError(res, check.reason || 'Accepted friendship required to view this conversation', 403);
        return;
      }
    }

    const targetUserId = conversation.participants.find(
      (p) => p.toString() !== currentUserId.toString()
    );
    if (!targetUserId) {
      sendError(res, 'Recipient not found', 400);
      return;
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      sendError(res, 'Recipient not found', 404);
      return;
    }

    const check = await canUserMessageTarget(currentUserId, targetUser);
    if (!check.allowed) {
      sendError(res, check.reason || 'Cannot send message', 403);
      return;
    }

    // Verify replyToId if supplied
    let validatedReplyTo: mongoose.Types.ObjectId | null = null;
    if (replyToId && mongoose.Types.ObjectId.isValid(replyToId)) {
      const parentMsg = await Message.findOne({ _id: replyToId, conversation: conversationId });
      if (parentMsg) {
        validatedReplyTo = parentMsg._id;
      }
    }

    const message = await Message.create({
      conversation: conversationId,
      sender: currentUserId,
      receiver: targetUserId,
      text: (text || '').trim(),
      mediaUrl: mediaUrl || '',
      mediaType: mediaType || (mediaUrl ? 'image' : 'none'),
      replyTo: validatedReplyTo,
      isRead: false,
      deletedFor: [],
      reactions: [],
      isDeletedForEveryone: false,
    });

    // Unhide conversation for both participants
    if (conversation.hiddenFor && conversation.hiddenFor.length > 0) {
      conversation.hiddenFor = [];
    }

    // Update conversation lastMessage & unreadCount
    if (!conversation.unreadCount) conversation.unreadCount = new Map();
    const currentUnread = conversation.unreadCount.get(targetUserId.toString()) || 0;
    conversation.unreadCount.set(targetUserId.toString(), currentUnread + 1);

    conversation.lastMessage = {
      text: (text || (mediaUrl ? 'Sent an attachment' : '')).trim(),
      sender: currentUserId,
      createdAt: new Date(),
      isRead: false,
    };
    await conversation.save();

    const populatedMessage = await Message.findById(message._id)
      .populate('sender', 'name username avatar')
      .populate({
        path: 'replyTo',
        select: 'text sender mediaUrl mediaType isDeletedForEveryone',
        populate: { path: 'sender', select: 'name username avatar' },
      })
      .populate('reactions.user', 'name username avatar');

    // Real-time dispatch to active client socket/SSE
    realtimeEngine.sendToUser(targetUserId.toString(), 'new_message', {
      conversationId,
      message: populatedMessage,
    });

    // Check recipient notification preferences
    const recipientSettings = targetUser.notificationSettings;
    const isConvMuted = (recipientSettings?.mutedConversations || []).some(
      (id: any) => id.toString() === conversationId.toString()
    );
    const allowMessagePush = recipientSettings?.messages !== false && !isConvMuted;
    const showPreview = recipientSettings?.messagePreview !== false;

    const notifBody = showPreview
      ? (text ? (text.length > 80 ? text.substring(0, 80) + '...' : text) : '📷 Sent an image attachment')
      : 'Sent you a message';

    // Persistent in-app notification + realtime badge + push via unified dispatcher
    await dispatchNotification({
      userId: targetUserId,
      senderId: currentUserId,
      title: req.user!.name,
      message: notifBody,
      type: 'message',
      url: `/messages?conversationId=${conversationId}&messageId=${message._id}`,
      tag: `chat-${conversationId}`,
      dedupeKey: `msg-${message._id}`,
      metadata: {
        conversationId: conversationId.toString(),
        messageId: message._id.toString(),
        senderId: currentUserId.toString(),
        senderName: req.user!.name,
        senderAvatar: req.user!.avatar,
        isMuted: isConvMuted || !allowMessagePush,
      },
    });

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

    sendSuccess(res, 'Message deleted for you', { messageId });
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

    // Check if this was conversation's lastMessage
    const conversation = await Conversation.findById(message.conversation);
    if (
      conversation &&
      conversation.lastMessage &&
      conversation.lastMessage.createdAt &&
      Math.abs(new Date(conversation.lastMessage.createdAt).getTime() - new Date(message.createdAt).getTime()) < 2000
    ) {
      conversation.lastMessage.text = 'This message was removed';
      await conversation.save();
    }

    const recipientId = message.receiver.toString();
    const payload = {
      conversationId: message.conversation.toString(),
      messageId: message._id.toString(),
      isDeletedForEveryone: true,
    };

    realtimeEngine.sendToUser(recipientId, 'message_deleted', payload);
    realtimeEngine.sendToUser(currentUserId.toString(), 'message_deleted', payload);

    sendSuccess(res, 'Message deleted for everyone', {
      messageId: message._id,
      isDeletedForEveryone: true,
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

    const filter: any = {
      conversation: conversationId,
      deletedFor: { $ne: currentUserId },
      isDeletedForEveryone: { $ne: true },
      text: { $regex: query, $options: 'i' },
    };

    if (clearedTime) {
      filter.createdAt = { $gt: clearedTime };
    }

    const results = await Message.find(filter)
      .populate('sender', 'name username avatar')
      .sort({ createdAt: 1 })
      .limit(100);

    sendSuccess(res, 'Search completed', {
      results: results.map((m) => ({
        _id: m._id,
        text: m.text,
        createdAt: m.createdAt,
        sender: m.sender,
      })),
      totalMatches: results.length,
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
    const conversationId = req.params.conversationId as string;

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      sendError(res, 'Conversation not found', 404);
      return;
    }

    const isMember = conversation.participants.some(
      (p) => p.toString() === currentUserId.toString()
    );
    if (!isMember) {
      sendError(res, 'Access denied', 403);
      return;
    }

    // Strictly enforce current accepted friendship — unfriended users cannot access old conversations
    const otherUserId = conversation.participants.find(
      (p) => p.toString() !== currentUserId.toString()
    );
    if (otherUserId) {
      const targetUser = await User.findById(otherUserId);
      if (!targetUser) {
        sendError(res, 'User not found', 404);
        return;
      }
      const check = await canUserMessageTarget(currentUserId, targetUser);
      if (!check.allowed) {
        sendError(res, check.reason || 'Accepted friendship required to view this conversation', 403);
        return;
      }
    }

    // Mark unread messages sent to current user as read
    await Message.updateMany(
      {
        conversation: conversationId,
        receiver: currentUserId,
        isRead: false,
      },
      {
        $set: {
          isRead: true,
          readAt: new Date(),
        },
      }
    );

    // Reset unread count for current user
    if (conversation.unreadCount) {
      conversation.unreadCount.set(currentUserId.toString(), 0);
      await conversation.save();
    }

    // Notify the other participant
    if (otherUserId) {
      realtimeEngine.sendToUser(otherUserId.toString(), 'messages_read', {
        conversationId,
        readBy: currentUserId,
        readAt: new Date(),
      });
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
    const conversationId = req.params.conversationId as string;
    const { isTyping } = req.body;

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

    const otherUserId = conversation.participants.find(
      (p) => p.toString() !== currentUserId.toString()
    );

    if (otherUserId) {
      const targetUser = await User.findById(otherUserId).select('_id privacySettings');
      if (!targetUser) {
        sendError(res, 'Recipient not found', 404);
        return;
      }
      const check = await canUserMessageTarget(currentUserId, targetUser);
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
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error uploading message media', 500);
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
