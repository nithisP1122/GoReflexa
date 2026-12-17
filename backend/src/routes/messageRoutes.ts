import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import { upload } from '../config/multer';
import {
  getUnreadMessageCount,
  getConversations,
  getConversationById,
  getOrCreateConversation,
  getMessages,
  sendMessage,
  sendMediaMessage,
  markMessagesRead,
  sendTypingStatus,
  uploadAttachment,
  deleteMessageForMe,
  deleteMessageForEveryone,
  toggleReaction,
  clearConversationHistory,
  deleteConversation,
  searchConversation,
  toggleMuteConversation,
} from '../controllers/messageController';

const router = Router();

// Existing accepted-friend conversations remain available to authenticated users regardless of subscription status.
// Every message handler enforces strict participant and accepted-friendship authorization.
router.use(authenticate);

// 1. Conversation collection operations
router.get('/unread-count', getUnreadMessageCount);
router.get('/conversations', getConversations);
router.get('/conversations/:conversationId', getConversationById);
router.get('/user/:targetUserId', getOrCreateConversation);
router.post('/conversations/:conversationId/clear', clearConversationHistory);
router.delete('/conversations/:conversationId', deleteConversation);
router.post('/conversations/:conversationId/mute', toggleMuteConversation);

// 2. File upload
router.post('/upload', upload.single('attachment'), uploadAttachment);

// 3. Conversation-level search and operations
router.get('/:conversationId/search', searchConversation);
router.get('/:conversationId', getMessages);
router.post('/:conversationId/send', sendMessage);
router.post('/:conversationId/send-media', upload.single('attachment'), sendMediaMessage);
router.post('/:conversationId/read', markMessagesRead);
router.post('/:conversationId/typing', sendTypingStatus);

// 4. Message-level operations (reactions and deletions)
router.post('/:messageId/reaction', toggleReaction);
router.delete('/:messageId/me', deleteMessageForMe);
router.delete('/:messageId/everyone', deleteMessageForEveryone);

export default router;
