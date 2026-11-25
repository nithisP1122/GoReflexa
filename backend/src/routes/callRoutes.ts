import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import {
  getIceConfig,
  initiateCall,
  getCallState,
  acceptCall,
  rejectCall,
  endCall,
  sendIceCandidate,
  renegotiateCall,
  getCallHistory,
} from '../controllers/callController';

const router = Router();

router.use(authenticate);

router.get('/ice-config', getIceConfig);
router.post('/initiate', initiateCall);
router.post('/accept', acceptCall);
router.post('/reject', rejectCall);
router.post('/end', endCall);
router.post('/ice-candidate', sendIceCandidate);
router.post('/renegotiate', renegotiateCall);
router.get('/history', getCallHistory);
router.get('/:callId', getCallState);

export default router;
