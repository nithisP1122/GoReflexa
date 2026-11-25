import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { AIConversation } from '../models/AIConversation';
import { Goal } from '../models/Goal';
import { GoalRoadmap } from '../models/GoalRoadmap';
import { GoalMilestone } from '../models/GoalMilestone';
import { GoalTask } from '../models/GoalTask';
import { GoalReminder } from '../models/GoalReminder';
import { CalendarEvent } from '../models/CalendarEvent';
import { AIGoalService, RoadmapDraft } from '../services/aiGoalService';
import { dispatchNotification } from '../utils/notificationDispatcher';

interface AuthenticatedRequest extends Request {
  user?: any;
}

/**
 * Recalculate progress for a milestone and its parent goal
 */
async function recalculateGoalProgress(goalId: mongoose.Types.ObjectId, userId: mongoose.Types.ObjectId) {
  const allTasks = await GoalTask.find({ goal: goalId, user: userId });
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter((t) => t.status === 'completed').length;
  const missedTasks = allTasks.filter(
    (t) => t.status === 'pending' && new Date(t.deadline) < new Date()
  ).length;
  const pendingTasks = allTasks.filter((t) => t.status === 'pending').length;

  const progressPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const goal = await Goal.findById(goalId);
  if (goal) {
    goal.totalTasks = totalTasks;
    goal.completedTasks = completedTasks;
    goal.pendingTasks = pendingTasks;
    goal.missedTasks = missedTasks;
    goal.progressPercentage = progressPercentage;

    if (progressPercentage === 100 && goal.status === 'active') {
      goal.status = 'completed';
      goal.completedAt = new Date();

      // Dispatch celebration notification
      await dispatchNotification({
        userId,
        title: 'Goal Achieved! 🏆',
        message: `Congratulations! You completed all tasks in "${goal.title}".`,
        type: 'goal',
        url: `/goals/${goal._id}`,
      }).catch((e: any) => console.warn('Goal achievement notification error:', e));
    }
    await goal.save();
  }

  // Update milestone-level progress
  const milestones = await GoalMilestone.find({ goal: goalId });
  for (const m of milestones) {
    const mTasks = allTasks.filter((t) => t.milestone.toString() === m._id.toString());
    const mTotal = mTasks.length;
    const mCompleted = mTasks.filter((t) => t.status === 'completed').length;
    m.totalTasks = mTotal;
    m.completedTasks = mCompleted;
    m.progressPercentage = mTotal > 0 ? Math.round((mCompleted / mTotal) * 100) : 0;
    if (m.progressPercentage === 100) {
      m.status = 'completed';
      m.completedAt = m.completedAt || new Date();
    } else if (mCompleted > 0) {
      m.status = 'in_progress';
    } else {
      m.status = 'pending';
    }
    await m.save();
  }
}

/**
 * 1. AI Provider Status & Health
 */
export const getAIStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const health = AIGoalService.getProviderHealth();
    res.json({
      success: true,
      data: health,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * 2. Conversational Coach Chat with Automatic Retry, Timeout, & Fallback
 */
export const chatWithCoach = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const userId = req.user._id;
  const userKey = userId.toString();

  // Prevent duplicate concurrent submissions
  if (AIGoalService.isUserRequestInFlight(userKey)) {
    res.status(429).json({
      success: false,
      error: 'DUPLICATE_REQUEST',
      message: 'A coach response is already being generated for you. Please wait a moment.',
      canRetry: true,
    });
    return;
  }

  AIGoalService.setUserRequestInFlight(userKey);

  try {
    const { message, conversationId } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ success: false, message: 'Message content is required.' });
      return;
    }

    if (!AIGoalService.isConfigured()) {
      res.status(400).json({
        success: false,
        error: 'AI_PROVIDER_NOT_CONFIGURED',
        message:
          'No AI provider API key found. Please set GEMINI_API_KEY or OPENAI_API_KEY in your backend .env file to enable the AI Goal Coach.',
        canRetry: false,
      });
      return;
    }

    let conversation: any;
    if (conversationId && mongoose.Types.ObjectId.isValid(conversationId)) {
      conversation = await AIConversation.findOne({ _id: conversationId, user: userId });
    }

    if (!conversation) {
      conversation = new AIConversation({
        user: userId,
        title: message.slice(0, 50) + (message.length > 50 ? '...' : ''),
        messages: [],
      });
    }

    // Append user message
    conversation.messages.push({
      role: 'user',
      content: message.trim(),
      timestamp: new Date(),
    });

    // Prepare history for AI
    const history = conversation.messages.map((m: any) => ({
      role: m.role,
      content: m.content,
    }));

    const aiResponse = await AIGoalService.chatWithCoach(history, {
      name: req.user.name,
    });

    // Append assistant response
    conversation.messages.push({
      role: 'assistant',
      content: aiResponse.message,
      roadmapDraft: aiResponse.roadmapDraft || null,
      timestamp: new Date(),
    });

    if (aiResponse.roadmapDraft?.title) {
      conversation.title = aiResponse.roadmapDraft.title;
      conversation.category = aiResponse.roadmapDraft.category;
    }

    await conversation.save();

    res.json({
      success: true,
      data: {
        conversationId: conversation._id,
        message: aiResponse.message,
        roadmapDraft: aiResponse.roadmapDraft || null,
        messages: conversation.messages,
        providerUsed: aiResponse.providerUsed,
        retriesAttempted: aiResponse.retriesAttempted,
        fallbackTriggered: aiResponse.fallbackTriggered,
      },
    });
  } catch (err: any) {
    console.error('[GoalCoachController] Chat error:', err);

    const rawMsg = err.message || '';
    let friendlyMsg = 'Reflexa AI Coach is temporarily experiencing high load. Please try again in a few moments.';
    let statusCode = 500;
    let canRetry = true;

    if (rawMsg.includes('AI_PROVIDER_NOT_CONFIGURED')) {
      friendlyMsg = 'AI provider is not configured. Please add GEMINI_API_KEY or OPENAI_API_KEY to your backend .env file.';
      statusCode = 400;
      canRetry = false;
    } else if (rawMsg.includes('AI_TEMPORARILY_UNAVAILABLE') || rawMsg.includes('503') || rawMsg.includes('429')) {
      friendlyMsg = 'The AI service is temporarily busy (503/429). Please try again in a few seconds.';
      statusCode = 503;
      canRetry = true;
    } else if (rawMsg.includes('401') || rawMsg.includes('API_KEY_INVALID')) {
      friendlyMsg = 'AI provider authentication failed. Please verify your API key in backend/.env.';
      statusCode = 401;
      canRetry = false;
    }

    res.status(statusCode).json({
      success: false,
      error: statusCode === 503 ? 'TEMPORARILY_UNAVAILABLE' : 'COACH_ERROR',
      message: friendlyMsg,
      canRetry,
    });
  } finally {
    AIGoalService.clearUserRequestInFlight(userKey);
  }
};

/**
 * 3. Get Conversation History
 */
export const getConversation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user._id;
    const conversationId = req.query.conversationId as string;

    let conversation: any;
    if (conversationId && mongoose.Types.ObjectId.isValid(conversationId)) {
      conversation = await AIConversation.findOne({ _id: conversationId, user: userId });
    } else {
      conversation = await AIConversation.findOne({ user: userId, status: 'active' }).sort({
        updatedAt: -1,
      });
    }

    res.json({
      success: true,
      data: {
        conversation: conversation || null,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * 4. Clear/Archive Conversation
 */
export const clearConversation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user._id;
    await AIConversation.updateMany({ user: userId, status: 'active' }, { status: 'archived' });
    res.json({ success: true, message: 'Conversation cleared. You can start a fresh goal now.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * 5. Follow This Roadmap – Automatic Application (With Data Safety & Duplicate Protection)
 */
export const activateRoadmap = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const userId = req.user._id;
  const userKey = userId.toString();
  const lockKey = `activate_${userKey}`;

  // Prevent concurrent duplicate activation requests
  if (AIGoalService.isUserRequestInFlight(lockKey)) {
    res.status(429).json({
      success: false,
      error: 'DUPLICATE_REQUEST',
      message: 'Roadmap activation is already in progress. Please do not submit multiple times.',
    });
    return;
  }

  AIGoalService.setUserRequestInFlight(lockKey);

  try {
    const { roadmapDraft, startDate, dailyTimeMinutes, conversationId } = req.body;

    // Strict Roadmap Schema Validation
    const validation = AIGoalService.validateRoadmapDraft(roadmapDraft);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        error: 'VALIDATION_ERROR',
        message: `Incomplete or invalid roadmap data: ${validation.errors.join('; ')}`,
      });
      return;
    }

    const cleanDraft = validation.cleanDraft || roadmapDraft;

    // Idempotency: Check if a Goal with this title was already created by user in the last 30s
    const existingRecentGoal = await Goal.findOne({
      user: userId,
      title: cleanDraft.title,
      createdAt: { $gte: new Date(Date.now() - 30 * 1000) },
    });

    if (existingRecentGoal) {
      res.status(200).json({
        success: true,
        message: 'Roadmap already activated.',
        data: {
          goalId: existingRecentGoal._id,
          roadmapId: existingRecentGoal.activeRoadmap,
          totalTasks: existingRecentGoal.totalTasks,
          targetDate: existingRecentGoal.targetDate,
          isDuplicate: true,
        },
      });
      return;
    }

    const start = startDate ? new Date(startDate) : new Date();
    const dailyMinutes = dailyTimeMinutes || cleanDraft.dailyTimeMinutes || 60;
    const durationMonths = cleanDraft.durationMonths || 1;

    // Calculate overall target date if not provided
    let targetDate = cleanDraft.expectedCompletionDate ? new Date(cleanDraft.expectedCompletionDate) : null;
    if (!targetDate || isNaN(targetDate.getTime())) {
      targetDate = new Date(start);
      targetDate.setMonth(targetDate.getMonth() + Math.ceil(durationMonths));
    }

    // 1. Create Goal
    const goal = new Goal({
      user: userId,
      title: cleanDraft.title,
      description: cleanDraft.description || '',
      category: cleanDraft.category || 'career',
      targetDate,
      startDate: start,
      durationMonths,
      dailyTimeMinutes: dailyMinutes,
      status: 'active',
      conversationId: conversationId && mongoose.Types.ObjectId.isValid(conversationId) ? conversationId : undefined,
    });
    await goal.save();

    // 2. Create GoalRoadmap
    const roadmap = new GoalRoadmap({
      goal: goal._id,
      user: userId,
      version: 1,
      summary: cleanDraft.description || '',
      overallDuration: `${durationMonths} Months`,
      expectedCompletionDate: targetDate,
      dailyCommitmentMinutes: dailyMinutes,
      milestonesCount: cleanDraft.milestones.length,
      status: 'active',
      rawDraft: cleanDraft,
    });
    await roadmap.save();

    goal.activeRoadmap = roadmap._id;

    // 3. Create Milestones and Tasks
    let totalTasksCount = 0;
    const createdTasks: any[] = [];
    const createdReminders: any[] = [];
    const createdCalendarEvents: any[] = [];

    for (let mIdx = 0; mIdx < roadmapDraft.milestones.length; mIdx++) {
      const mDraft = roadmapDraft.milestones[mIdx];
      const mTargetDate = mDraft.targetDate ? new Date(mDraft.targetDate) : new Date(start);
      if (!mDraft.targetDate) {
        mTargetDate.setMonth(mTargetDate.getMonth() + (mDraft.monthNumber || mIdx + 1));
      }

      const milestone = new GoalMilestone({
        goal: goal._id,
        roadmap: roadmap._id,
        user: userId,
        order: mDraft.order || mIdx + 1,
        monthNumber: mDraft.monthNumber || mIdx + 1,
        title: mDraft.title,
        description: mDraft.description || '',
        targetDate: mTargetDate,
        completionCriteria: mDraft.completionCriteria || '',
        status: mIdx === 0 ? 'in_progress' : 'pending',
      });
      await milestone.save();

      if (mIdx === 0) {
        goal.currentMilestone = milestone._id;
      }

      // Add Calendar event for Milestone target date
      createdCalendarEvents.push({
        user: userId,
        title: `🎯 Milestone: ${milestone.title}`,
        description: milestone.description || `Milestone for ${goal.title}`,
        category: 'goal',
        startDate: mTargetDate,
        endDate: mTargetDate,
        isAllDay: true,
        color: '#203D30',
      });

      // Add Milestone Reminder (3 days before target date)
      const mReminderDate = new Date(mTargetDate);
      mReminderDate.setDate(mReminderDate.getDate() - 3);
      if (mReminderDate > new Date()) {
        createdReminders.push({
          user: userId,
          goal: goal._id,
          milestone: milestone._id,
          type: 'milestone',
          reminderTime: mReminderDate,
          title: `Milestone Approaching: ${milestone.title}`,
          message: `Check your progress for milestone "${milestone.title}" due on ${mTargetDate.toLocaleDateString()}.`,
        });
      }

      // Create Tasks
      const tasksDraft = Array.isArray(mDraft.tasks) ? mDraft.tasks : [];
      for (let tIdx = 0; tIdx < tasksDraft.length; tIdx++) {
        const tDraft = tasksDraft[tIdx];

        // Determine scheduled date based on dayOffset or spaced distribution
        const dayOffset = typeof tDraft.dayOffset === 'number' ? tDraft.dayOffset : (mIdx * 30) + (tIdx * 2) + 1;
        const taskScheduledDate = new Date(start);
        taskScheduledDate.setDate(taskScheduledDate.getDate() + dayOffset - 1);

        const taskDeadline = new Date(taskScheduledDate);
        taskDeadline.setHours(23, 59, 59, 999);

        const task = new GoalTask({
          goal: goal._id,
          roadmap: roadmap._id,
          milestone: milestone._id,
          user: userId,
          title: tDraft.title,
          description: tDraft.description || '',
          estimatedMinutes: tDraft.estimatedMinutes || dailyMinutes,
          priority: tDraft.priority || 'medium',
          scheduledDate: taskScheduledDate,
          deadline: taskDeadline,
          status: 'pending',
          resources: tDraft.resources || [],
          order: tIdx + 1,
        });
        await task.save();
        createdTasks.push(task);
        totalTasksCount++;

        // Create Task Reminder for the morning of scheduled date (9:00 AM)
        const reminderTime = new Date(taskScheduledDate);
        reminderTime.setHours(9, 0, 0, 0);
        if (reminderTime > new Date()) {
          createdReminders.push({
            user: userId,
            goal: goal._id,
            task: task._id,
            type: 'daily_task',
            reminderTime,
            title: `Today's Goal Task: ${task.title}`,
            message: `Estimated: ${task.estimatedMinutes} mins for "${goal.title}". Let's take action!`,
          });
        }
      }
    }

    // Bulk insert reminders and calendar events
    if (createdReminders.length > 0) {
      await GoalReminder.insertMany(createdReminders).catch((e) =>
        console.warn('Error inserting reminders:', e)
      );
    }
    if (createdCalendarEvents.length > 0) {
      await CalendarEvent.insertMany(createdCalendarEvents).catch((e) =>
        console.warn('Error inserting calendar events:', e)
      );
    }

    // Update goal counters
    goal.totalTasks = totalTasksCount;
    goal.pendingTasks = totalTasksCount;
    await goal.save();

    roadmap.tasksCount = totalTasksCount;
    await roadmap.save();

    // Dispatch welcome notification
    await dispatchNotification({
      userId,
      title: 'Roadmap Activated! 🚀',
      message: `Your roadmap for "${goal.title}" with ${totalTasksCount} tasks is now active. Check your daily planner!`,
      type: 'goal',
      url: `/goals/${goal._id}`,
    }).catch((e: any) => console.warn('Notification dispatch error:', e));

    res.status(201).json({
      success: true,
      message: 'Roadmap activated successfully! Tasks and calendar events have been scheduled.',
      data: {
        goalId: goal._id,
        roadmapId: roadmap._id,
        totalTasks: totalTasksCount,
        targetDate: goal.targetDate,
      },
    });
  } catch (err: any) {
    console.error('Activate roadmap error:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to activate roadmap.' });
  } finally {
    AIGoalService.clearUserRequestInFlight(lockKey);
  }
};

/**
 * 6. Goal Execution Dashboard
 */
export const getGoalsDashboard = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user._id;

    // Fetch user goals
    const goals = await Goal.find({ user: userId, status: { $ne: 'archived' } })
      .populate('currentMilestone', 'title targetDate status progressPercentage')
      .sort({ updatedAt: -1 });

    const activeGoals = goals.filter((g) => g.status === 'active');
    const completedGoals = goals.filter((g) => g.status === 'completed');

    // Today's date range (start of day to end of day)
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    // Today's tasks across all active goals
    const todayTasks = await GoalTask.find({
      user: userId,
      scheduledDate: { $gte: todayStart, $lte: todayEnd },
    })
      .populate('goal', 'title category')
      .populate('milestone', 'title')
      .sort({ priority: -1, order: 1 });

    // Upcoming tasks (next 7 days, excluding today)
    const next7DaysEnd = new Date(todayEnd);
    next7DaysEnd.setDate(next7DaysEnd.getDate() + 7);

    const upcomingTasks = await GoalTask.find({
      user: userId,
      scheduledDate: { $gt: todayEnd, $lte: next7DaysEnd },
      status: 'pending',
    })
      .populate('goal', 'title category')
      .sort({ scheduledDate: 1 })
      .limit(15);

    // Missed tasks (deadline past, status pending)
    const missedTasks = await GoalTask.find({
      user: userId,
      deadline: { $lt: todayStart },
      status: 'pending',
    })
      .populate('goal', 'title category')
      .sort({ deadline: -1 })
      .limit(20);

    // Recent completed tasks
    const recentCompletedTasks = await GoalTask.find({
      user: userId,
      status: 'completed',
    })
      .populate('goal', 'title')
      .sort({ completedAt: -1 })
      .limit(10);

    const totalTasksCount = goals.reduce((acc, g) => acc + g.totalTasks, 0);
    const completedTasksCount = goals.reduce((acc, g) => acc + g.completedTasks, 0);
    const overallProgress = totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

    res.json({
      success: true,
      data: {
        goals,
        activeGoalsCount: activeGoals.length,
        completedGoalsCount: completedGoals.length,
        totalTasksCount,
        completedTasksCount,
        overallProgress,
        todayTasks,
        upcomingTasks,
        missedTasks,
        recentCompletedTasks,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * 7. Goal Details & Complete Roadmap Tree
 */
export const getGoalDetails = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user._id;
    const goalId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

    if (!mongoose.Types.ObjectId.isValid(goalId)) {
      res.status(400).json({ success: false, message: 'Invalid goal ID.' });
      return;
    }

    const goal = await Goal.findOne({ _id: goalId, user: userId });
    if (!goal) {
      res.status(404).json({ success: false, message: 'Goal not found.' });
      return;
    }

    const roadmap = await GoalRoadmap.findOne({ goal: goal._id, status: 'active' });
    const milestones = await GoalMilestone.find({ goal: goal._id }).sort({ order: 1 });
    const tasks = await GoalTask.find({ goal: goal._id }).sort({ scheduledDate: 1, order: 1 });

    res.json({
      success: true,
      data: {
        goal,
        roadmap,
        milestones,
        tasks,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * 8. Task Management: Status update (complete, skip, postpone)
 */
export const updateTaskStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user._id;
    const taskId = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
    const { status, skippedReason, postponedTo, notes } = req.body;

    if (!['pending', 'completed', 'skipped', 'postponed'].includes(status)) {
      res.status(400).json({ success: false, message: 'Invalid task status.' });
      return;
    }

    const task = await GoalTask.findOne({ _id: taskId, user: userId });
    if (!task) {
      res.status(404).json({ success: false, message: 'Task not found.' });
      return;
    }

    task.status = status;
    if (status === 'completed') {
      task.completedAt = new Date();
    } else {
      task.completedAt = undefined;
    }

    if (status === 'skipped' && skippedReason) {
      task.skippedReason = skippedReason.trim();
    }

    if (status === 'postponed' && postponedTo) {
      const nextDate = new Date(postponedTo);
      task.postponedTo = nextDate;
      task.scheduledDate = nextDate;
      task.deadline = new Date(nextDate.getTime() + 24 * 60 * 60 * 1000 - 1);
    }

    if (typeof notes === 'string') {
      task.notes = notes.trim();
    }

    await task.save();

    // Recalculate goal & milestone progress
    await recalculateGoalProgress(task.goal, userId);

    const updatedGoal = await Goal.findById(task.goal);

    res.json({
      success: true,
      message: `Task marked as ${status}.`,
      data: {
        task,
        goalProgress: updatedGoal?.progressPercentage || 0,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * 9. Reschedule Task
 */
export const rescheduleTask = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user._id;
    const taskId = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
    const { newDate } = req.body;

    if (!newDate) {
      res.status(400).json({ success: false, message: 'newDate is required.' });
      return;
    }

    const task = await GoalTask.findOne({ _id: taskId, user: userId });
    if (!task) {
      res.status(404).json({ success: false, message: 'Task not found.' });
      return;
    }

    const targetDate = new Date(newDate);
    task.scheduledDate = targetDate;
    task.deadline = new Date(targetDate.getTime() + 24 * 60 * 60 * 1000 - 1);
    task.status = 'pending';
    await task.save();

    await recalculateGoalProgress(task.goal, userId);

    res.json({
      success: true,
      message: 'Task rescheduled successfully.',
      data: { task },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * 10. Update Task Personal Notes
 */
export const updateTaskNotes = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user._id;
    const taskId = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
    const { notes } = req.body;

    const task = await GoalTask.findOne({ _id: taskId, user: userId });
    if (!task) {
      res.status(404).json({ success: false, message: 'Task not found.' });
      return;
    }

    task.notes = notes || '';
    await task.save();

    res.json({
      success: true,
      message: 'Task notes updated.',
      data: { task },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * 11. In-Context Goal Assistant
 */
export const queryGoalAssistant = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user._id;
    const goalId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { question, history } = req.body;

    if (!question || typeof question !== 'string') {
      res.status(400).json({ success: false, message: 'Question string is required.' });
      return;
    }

    if (!AIGoalService.isConfigured()) {
      res.status(400).json({
        success: false,
        error: 'AI_PROVIDER_NOT_CONFIGURED',
        message: 'No AI provider API key found. Please set GEMINI_API_KEY or OPENAI_API_KEY in backend/.env',
      });
      return;
    }

    const goal = await Goal.findOne({ _id: goalId, user: userId }).populate('currentMilestone');
    if (!goal) {
      res.status(404).json({ success: false, message: 'Goal not found.' });
      return;
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const todayTasks = await GoalTask.find({
      goal: goal._id,
      scheduledDate: { $gte: todayStart, $lte: todayEnd },
    });

    const missedTasks = await GoalTask.find({
      goal: goal._id,
      deadline: { $lt: todayStart },
      status: 'pending',
    });

    const upcomingTasks = await GoalTask.find({
      goal: goal._id,
      scheduledDate: { $gt: todayEnd },
      status: 'pending',
    }).limit(10);

    const aiResult = await AIGoalService.queryGoalAssistant(
      {
        title: goal.title,
        category: goal.category,
        targetDate: goal.targetDate.toISOString().split('T')[0],
        progressPercentage: goal.progressPercentage,
        activeMilestoneTitle: (goal.currentMilestone as any)?.title,
        todayTasks: todayTasks.map((t) => ({
          title: t.title,
          status: t.status,
          estimatedMinutes: t.estimatedMinutes,
        })),
        upcomingTasks: upcomingTasks.map((t) => ({
          title: t.title,
          scheduledDate: t.scheduledDate.toISOString().split('T')[0],
        })),
        missedTasks: missedTasks.map((t) => ({
          title: t.title,
          scheduledDate: t.scheduledDate.toISOString().split('T')[0],
        })),
        completedTasksCount: goal.completedTasks,
        totalTasksCount: goal.totalTasks,
      },
      question.trim(),
      Array.isArray(history) ? history : []
    );

    res.json({
      success: true,
      data: {
        answer: aiResult.message,
        proposedModification: aiResult.proposedModification || null,
        providerUsed: aiResult.providerUsed,
        retriesAttempted: aiResult.retriesAttempted,
      },
    });
  } catch (err: any) {
    console.error('Goal assistant query error:', err);
    const rawMsg = err.message || '';
    let friendlyMsg = 'Reflexa Assistant is temporarily busy. Please try again shortly.';
    let statusCode = 500;

    if (rawMsg.includes('AI_TEMPORARILY_UNAVAILABLE') || rawMsg.includes('503') || rawMsg.includes('429')) {
      friendlyMsg = 'The AI service is temporarily experiencing high load (503/429). Please try again in a few moments.';
      statusCode = 503;
    }

    res.status(statusCode).json({ success: false, message: friendlyMsg });
  }
};

/**
 * 12. Apply Proposed Modification (e.g. bulk reschedule missed tasks)
 */
export const applyProposedModification = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user._id;
    const goalId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { action, postponeDays } = req.body;

    const goal = await Goal.findOne({ _id: goalId, user: userId });
    if (!goal) {
      res.status(404).json({ success: false, message: 'Goal not found.' });
      return;
    }

    if (action === 'reschedule_missed') {
      const shiftDays = typeof postponeDays === 'number' ? postponeDays : 1;
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);

      const missedTasks = await GoalTask.find({
        goal: goal._id,
        deadline: { $lt: todayStart },
        status: 'pending',
      });

      for (const t of missedTasks) {
        const next = new Date(todayStart);
        next.setDate(next.getDate() + shiftDays);
        t.scheduledDate = next;
        t.deadline = new Date(next.getTime() + 24 * 60 * 60 * 1000 - 1);
        await t.save();
      }

      await recalculateGoalProgress(goal._id, userId);

      res.json({
        success: true,
        message: `Rescheduled ${missedTasks.length} missed tasks forward by ${shiftDays} day(s).`,
      });
      return;
    }

    res.status(400).json({ success: false, message: 'Unsupported modification action.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
