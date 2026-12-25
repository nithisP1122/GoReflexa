import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import { upload } from '../config/multer';
import {
  getMyProfile,
  getUserProfile,
  checkUsernameAvailability,
  updateProfile,
  updateAbout,
  addEducation,
  updateEducation,
  deleteEducation,
  updateInterests,
  updatePrivacySettings,
  getBlockedUsers,
  uploadAvatar,
  uploadCoverImage,
  blockUser,
  unblockUser,
} from '../controllers/profileController';

const router = Router();

router.use(authenticate);

// Profile retrieval & update
router.get('/me', getMyProfile);
router.get('/check-username', checkUsernameAvailability);
router.put('/', updateProfile);

// Granular Profile Section APIs (About, Education, Interests)
router.put('/about', updateAbout);
router.post('/education', addEducation);
router.put('/education/:eduId', updateEducation);
router.delete('/education/:eduId', deleteEducation);
router.put('/interests', updateInterests);

// Privacy & Media
router.get('/blocked-users', getBlockedUsers);
router.put('/privacy', updatePrivacySettings);
router.post('/upload-avatar', upload.single('avatar'), uploadAvatar);
router.post('/upload-cover', upload.single('cover'), uploadCoverImage);
router.post('/block/:userId', blockUser);
router.delete('/block/:userId', unblockUser);

// Public profile of other user (must be placed after specific subroutes)
router.get('/:username', getUserProfile);

export default router;
