import { Router } from 'express';
import { submitContactQuery } from '../controllers/contactController';

const router = Router();

router.post('/', submitContactQuery);

export default router;
