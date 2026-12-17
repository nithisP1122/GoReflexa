import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import {
  getIceConfig,
  initiateCall,
  getIncomingCalls,
  getIncomingSync,
  getCallState,
  acceptCall,
  rejectCall,
  endCall,
  sendIceCandidate,
  renegotiateCall,
  getCallHistory,
} from '../controllers/callController';
import {
  startGroupCall,
  getActiveGroupCalls,
  joinGroupCall,
  declineGroupCall,
  sendGroupCallSignal,
  getGroupCallState,
  updateGroupCallMediaState,
  leaveGroupCall,
  inviteToGroupCall,
} from '../controllers/groupCallController';

const router = Router();

router.use(authenticate);

// 1-to-1 Call Signaling & Config
router.get('/ice-config', getIceConfig);
router.get('/incoming-sync', getIncomingSync);
router.get('/incoming', getIncomingCalls);
router.post('/initiate', initiateCall);
router.post('/accept', acceptCall);
router.post('/reject', rejectCall);
router.post('/end', endCall);
router.post('/ice-candidate', sendIceCandidate);
router.post('/renegotiate', renegotiateCall);
router.get('/history', getCallHistory);

// Multi-participant (3+) Group Audio/Video Calls
router.post('/group/start', startGroupCall);
router.get('/group/active', getActiveGroupCalls);
router.post('/group/:roomId/join', joinGroupCall);
router.post('/group/:roomId/decline', declineGroupCall);
router.post('/group/:roomId/signal', sendGroupCallSignal);
router.get('/group/:roomId/state', getGroupCallState);
router.patch('/group/:roomId/media-state', updateGroupCallMediaState);
router.post('/group/:roomId/invite', inviteToGroupCall);
router.post('/group/:roomId/leave', leaveGroupCall);

// Parameterized 1-to-1 call state (must be last)
router.get('/:callId', getCallState);

export default router;
