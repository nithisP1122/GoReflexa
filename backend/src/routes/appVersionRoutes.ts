import express from 'express';
import { getLatestRelease, setReleaseConfig } from '../controllers/appVersionController';
import { authenticate } from '../middleware/authMiddleware';
import { requireAdmin } from '../middleware/adminMiddleware';

const router = express.Router();

// GET /api/app-version/latest - Public endpoint consumed by Android app and Web clients
router.get('/latest', getLatestRelease);

// POST /api/app-version/set-release - Admin-only endpoint to publish a new verified release
router.post('/set-release', authenticate, requireAdmin, setReleaseConfig);

export default router;
