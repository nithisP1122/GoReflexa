import { Router } from 'express';
import {
  verifyInvitation,
  activateAdminAccount,
  listInvitations,
  generateInvitation,
  revokeInvitation,
  getInvitationAudit,
} from '../controllers/adminInvitationController';
import { authenticate } from '../middleware/authMiddleware';
import { requireAdmin } from '../middleware/adminMiddleware';
import { invitationRateLimiter } from '../middleware/invitationRateLimiter';

const router = Router();

// Public routes for prospective administrators verifying and activating invite codes
router.post('/verify', invitationRateLimiter, verifyInvitation);
router.post('/activate', invitationRateLimiter, activateAdminAccount);

// Protected routes for authorized super-admins managing invitations
router.use(authenticate, requireAdmin);

router.get('/', listInvitations);
router.post('/', generateInvitation);
router.patch('/:id/revoke', revokeInvitation);
router.get('/audit', getInvitationAudit);

export default router;
