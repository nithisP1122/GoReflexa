import { Router } from 'express';
import { getFile, getFileMetadata } from '../controllers/storageController';

const router = Router();

// Stream or inspect media file by ID
router.get('/:id', getFile);
router.head('/:id', getFile);

// Inspect metadata
router.get('/meta/:id', getFileMetadata);

export default router;
