import express from 'express';
import { getLatestRelease, setReleaseConfig } from '../controllers/appVersionController';

const router = express.Router();

// GET /api/app-version/latest - Public endpoint consumed by Android app and Web clients
router.get('/latest', getLatestRelease);

// POST /api/app-version/set-release - Update/set release config
router.post('/set-release', setReleaseConfig);

export default router;
