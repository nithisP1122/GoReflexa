import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import { requireSubscription } from '../middleware/subscriptionMiddleware';
import { upload } from '../config/multer';
import {
  createPost,
  updatePost,
  getFeed,
  getExplore,
  getPostById,
  toggleLikePost,
  addComment,
  updateComment,
  deleteComment,
  getComments,
  toggleSavePost,
  getSavedPosts,
  getUserPosts,
  deletePost,
  reportContent,
  getFeedNotes,
  upsertFeedNote,
  deleteFeedNote,
} from '../controllers/socialController';

const router = Router();

// Protected Social Feed & Interaction Routes require active subscription
router.use(authenticate, requireSubscription);

// Feed & Explore
router.get('/feed', getFeed);
router.get('/explore', getExplore);
router.get('/saved', getSavedPosts);

// Social Feed Notes (24h friends-only short notes)
router.get('/notes', getFeedNotes);
router.post('/notes', upsertFeedNote);
router.delete('/notes/:id', deleteFeedNote);

// Posts CRUD
router.post('/posts', upload.array('media', 10), createPost);
router.get('/posts/:id', getPostById);
router.put('/posts/:id', updatePost);
router.delete('/posts/:id', deletePost);

// Interactions
router.post('/posts/:id/like', toggleLikePost);
router.post('/posts/:id/comments', addComment);
router.get('/posts/:id/comments', getComments);
router.put('/posts/:postId/comments/:commentId', updateComment);
router.delete('/posts/:postId/comments/:commentId', deleteComment);
router.post('/posts/:id/save', toggleSavePost);

// User profile posts
router.get('/user/:userId/posts', getUserPosts);

// Reporting
router.post('/report', reportContent);

export default router;
