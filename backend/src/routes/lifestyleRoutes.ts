import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import {
  getLifestyleOverview,
  createGoal,
  getGoals,
  updateGoalProgress,
  deleteGoal,
  logMood,
  getMoodHistory,
  createJournalEntry,
  getJournalEntries,
  getJournalEntryById,
  updateJournalEntry,
  deleteJournalEntry,
  createCalendarEvent,
  getCalendarEvents,
  deleteCalendarEvent,
} from '../controllers/lifestyleController';

const router = Router();

// Lifestyle Dashboard Overview
router.get('/overview', authenticate, getLifestyleOverview);

// Fitness & Daily Goals
router.post('/goals', authenticate, createGoal);
router.get('/goals', authenticate, getGoals);
router.patch('/goals/:id/progress', authenticate, updateGoalProgress);
router.delete('/goals/:id', authenticate, deleteGoal);

// Mood Tracking
router.post('/mood', authenticate, logMood);
router.get('/mood/history', authenticate, getMoodHistory);

// Private Personal Journal (Confidential)
router.post('/journal', authenticate, createJournalEntry);
router.get('/journal', authenticate, getJournalEntries);
router.get('/journal/:id', authenticate, getJournalEntryById);
router.put('/journal/:id', authenticate, updateJournalEntry);
router.delete('/journal/:id', authenticate, deleteJournalEntry);

// Calendar Events
router.post('/calendar', authenticate, createCalendarEvent);
router.get('/calendar', authenticate, getCalendarEvents);
router.delete('/calendar/:id', authenticate, deleteCalendarEvent);

export default router;
