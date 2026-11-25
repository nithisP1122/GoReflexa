import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import { requireSubscription } from '../middleware/subscriptionMiddleware';
import {
  getAIStatus,
  chatWithCoach,
  getConversation,
  clearConversation,
  activateRoadmap,
  getGoalsDashboard,
  getGoalDetails,
  updateTaskStatus,
  rescheduleTask,
  updateTaskNotes,
  queryGoalAssistant,
  applyProposedModification,
} from '../controllers/goalCoachController';

const router = Router();

// All protected goal routes require active subscription
router.use(authenticate, requireSubscription);

// AI Provider status
router.get('/status', getAIStatus);

// Conversational Coach
router.post('/coach/chat', chatWithCoach);
router.get('/coach/conversation', getConversation);
router.delete('/coach/conversation', clearConversation);

// Follow This Roadmap – Automatic Application
router.post('/activate-roadmap', activateRoadmap);

// Goal Execution Dashboard & Details
router.get('/', getGoalsDashboard);
router.get('/:id', getGoalDetails);

// Task Execution & Management
router.patch('/tasks/:taskId/status', updateTaskStatus);
router.patch('/tasks/:taskId/reschedule', rescheduleTask);
router.patch('/tasks/:taskId/notes', updateTaskNotes);

// In-Context Roadmap Assistant
router.post('/:id/assistant', queryGoalAssistant);
router.post('/:id/apply-modification', applyProposedModification);

export default router;
