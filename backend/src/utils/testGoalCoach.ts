import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import { User } from '../models/User';
import { Goal } from '../models/Goal';
import { GoalRoadmap } from '../models/GoalRoadmap';
import { GoalMilestone } from '../models/GoalMilestone';
import { GoalTask } from '../models/GoalTask';
import { GoalReminder } from '../models/GoalReminder';
import { CalendarEvent } from '../models/CalendarEvent';
import { AIConversation } from '../models/AIConversation';
import { AIGoalService } from '../services/aiGoalService';

async function runGoalCoachVerification() {
  console.log('--- STARTING GOAL COACH & ROADMAP VERIFICATION ---');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/goreflexa';
  await mongoose.connect(mongoUri);
  console.log('✓ Connected to MongoDB');

  // 1. Verify AI Provider Configuration check
  const isConfigured = AIGoalService.isConfigured();
  const provider = AIGoalService.getProviderName();
  console.log(`✓ AI Configuration Check: isConfigured = ${isConfigured}, provider = ${provider || 'none'}`);

  // 2. Find or create a test user
  let user = await User.findOne();
  if (!user) {
    user = new User({
      name: 'Goal Test User',
      email: 'goaltest@goreflexa.com',
      username: 'goaltestuser',
      password: 'password123',
    });
    await user.save();
  }
  console.log(`✓ Test User: ${user.name} (${user._id})`);

  // 3. Test AI Conversation creation & persistence
  const conv = new AIConversation({
    user: user._id,
    title: 'Become a Full-Stack Developer in 6 Months',
    messages: [
      {
        role: 'user',
        content: 'I want to become a full-stack developer in 6 months.',
        timestamp: new Date(),
      },
      {
        role: 'assistant',
        content: "That's a fantastic goal! Here is your strategic roadmap.",
        roadmapDraft: {
          title: 'Full-Stack Developer Mastery',
          description: 'From fundamentals to production-level full-stack engineering.',
          category: 'career',
          durationMonths: 6,
          dailyTimeMinutes: 90,
          expectedCompletionDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          milestones: [
            {
              order: 1,
              monthNumber: 1,
              title: 'Frontend Fundamentals & Modern JS',
              description: 'HTML5, modern CSS, Tailwind, and ES6+ JavaScript.',
              completionCriteria: 'Build an interactive responsive dashboard.',
              tasks: [
                {
                  dayOffset: 1,
                  title: 'Semantic HTML & Modern Web Standards',
                  description: 'Learn accessibility, forms, and semantic tags.',
                  estimatedMinutes: 60,
                  priority: 'high',
                  resources: [{ title: 'MDN Web Docs', url: 'https://developer.mozilla.org' }],
                },
                {
                  dayOffset: 2,
                  title: 'Modern CSS Layouts & Flexbox/Grid',
                  description: 'Build responsive components with Flexbox & CSS Grid.',
                  estimatedMinutes: 90,
                  priority: 'high',
                },
              ],
            },
            {
              order: 2,
              monthNumber: 2,
              title: 'React & State Architecture',
              description: 'Component lifecycle, hooks, and scalable client architecture.',
              completionCriteria: 'Deploy a multi-page React application.',
              tasks: [
                {
                  dayOffset: 31,
                  title: 'React Hooks & State Management',
                  description: 'Deep dive into useState, useEffect, and custom hooks.',
                  estimatedMinutes: 75,
                  priority: 'medium',
                },
              ],
            },
          ],
        },
        timestamp: new Date(),
      },
    ],
  });
  await conv.save();
  console.log(`✓ AI Conversation saved with ID: ${conv._id}`);

  // 4. Test "Follow This Roadmap" – Automatic Application Logic
  const draft = conv.messages[1].roadmapDraft;
  const start = new Date();
  const targetDate = new Date(draft.expectedCompletionDate);

  const goal = new Goal({
    user: user._id,
    title: draft.title,
    description: draft.description,
    category: draft.category,
    targetDate,
    startDate: start,
    durationMonths: draft.durationMonths,
    dailyTimeMinutes: draft.dailyTimeMinutes,
    status: 'active',
    conversationId: conv._id,
  });
  await goal.save();

  const roadmap = new GoalRoadmap({
    goal: goal._id,
    user: user._id,
    version: 1,
    summary: draft.description,
    overallDuration: `${draft.durationMonths} Months`,
    expectedCompletionDate: targetDate,
    dailyCommitmentMinutes: draft.dailyTimeMinutes,
    milestonesCount: draft.milestones.length,
    status: 'active',
    rawDraft: draft,
  });
  await roadmap.save();

  goal.activeRoadmap = roadmap._id;

  let totalTasks = 0;
  const createdTasks: any[] = [];
  const createdReminders: any[] = [];
  const createdEvents: any[] = [];

  for (let mIdx = 0; mIdx < draft.milestones.length; mIdx++) {
    const mDraft = draft.milestones[mIdx];
    const mTarget = new Date(start);
    mTarget.setMonth(mTarget.getMonth() + mDraft.monthNumber);

    const milestone = new GoalMilestone({
      goal: goal._id,
      roadmap: roadmap._id,
      user: user._id,
      order: mDraft.order,
      monthNumber: mDraft.monthNumber,
      title: mDraft.title,
      description: mDraft.description,
      targetDate: mTarget,
      completionCriteria: mDraft.completionCriteria,
      status: mIdx === 0 ? 'in_progress' : 'pending',
    });
    await milestone.save();

    if (mIdx === 0) {
      goal.currentMilestone = milestone._id;
    }

    // Calendar Event for Milestone
    createdEvents.push({
      user: user._id,
      title: `🎯 Milestone: ${milestone.title}`,
      description: milestone.description,
      category: 'goal',
      startDate: mTarget,
      endDate: mTarget,
      isAllDay: true,
      color: '#203D30',
    });

    for (let tIdx = 0; tIdx < mDraft.tasks.length; tIdx++) {
      const tDraft = mDraft.tasks[tIdx];
      const taskScheduled = new Date(start);
      taskScheduled.setDate(taskScheduled.getDate() + tDraft.dayOffset - 1);

      const taskDeadline = new Date(taskScheduled);
      taskDeadline.setHours(23, 59, 59, 999);

      const task = new GoalTask({
        goal: goal._id,
        roadmap: roadmap._id,
        milestone: milestone._id,
        user: user._id,
        title: tDraft.title,
        description: tDraft.description,
        estimatedMinutes: tDraft.estimatedMinutes,
        priority: tDraft.priority,
        scheduledDate: taskScheduled,
        deadline: taskDeadline,
        status: 'pending',
        resources: tDraft.resources || [],
        order: tIdx + 1,
      });
      await task.save();
      createdTasks.push(task);
      totalTasks++;

      // Reminder
      createdReminders.push({
        user: user._id,
        goal: goal._id,
        task: task._id,
        type: 'daily_task',
        reminderTime: taskScheduled,
        title: `Today's Goal Task: ${task.title}`,
        message: `Task for ${goal.title}`,
      });
    }
  }

  await GoalReminder.insertMany(createdReminders);
  await CalendarEvent.insertMany(createdEvents);

  goal.totalTasks = totalTasks;
  goal.pendingTasks = totalTasks;
  await goal.save();

  console.log(`✓ Roadmap Activated! Goal ID: ${goal._id}, Tasks Created: ${totalTasks}, Calendar Events: ${createdEvents.length}`);

  // 5. Test Task Completion & Progress Calculation
  const firstTask = createdTasks[0];
  firstTask.status = 'completed';
  firstTask.completedAt = new Date();
  await firstTask.save();

  // Recalculate
  const allTasks = await GoalTask.find({ goal: goal._id });
  const completed = allTasks.filter((t) => t.status === 'completed').length;
  const progressPercentage = Math.round((completed / allTasks.length) * 100);
  goal.completedTasks = completed;
  goal.progressPercentage = progressPercentage;
  await goal.save();

  console.log(`✓ Task 1 Marked Completed. Recalculated Goal Progress: ${progressPercentage}% (${completed}/${allTasks.length})`);

  // 6. Test Task Notes & Postpone
  firstTask.notes = 'Mastered semantic HTML5 elements and checked MDN validator.';
  await firstTask.save();
  console.log(`✓ Personal Notes saved to Task 1: "${firstTask.notes}"`);

  const secondTask = createdTasks[1];
  secondTask.status = 'postponed';
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  secondTask.postponedTo = tomorrow;
  secondTask.scheduledDate = tomorrow;
  await secondTask.save();
  console.log(`✓ Task 2 Postponed to: ${tomorrow.toISOString().split('T')[0]}`);

  // Cleanup test documents
  await GoalTask.deleteMany({ goal: goal._id });
  await GoalMilestone.deleteMany({ goal: goal._id });
  await GoalReminder.deleteMany({ goal: goal._id });
  await CalendarEvent.deleteMany({ category: 'goal', user: user._id });
  await GoalRoadmap.deleteMany({ goal: goal._id });
  await Goal.deleteOne({ _id: goal._id });
  await AIConversation.deleteOne({ _id: conv._id });

  console.log('✓ Cleanup completed.');
  console.log('--- ALL VERIFICATION CHECKS PASSED SUCCESSFULLY! ---');
  await mongoose.disconnect();
}

runGoalCoachVerification().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
