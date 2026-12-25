import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { ProofSubmission, ProofType } from '../models/ProofSubmission';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { User } from '../models/User';
import { dispatchNotification } from '../utils/notificationDispatcher';
import { getTimeInfo } from '../utils/timeUtils';
import { uploadBufferToStorage } from '../utils/cloudStorage';
import { markHabitRemindersSkipped } from '../utils/habitReminderService';
import {
  reconcileExpiredHabitsForUser,
  resolveDateOnlyStr,
} from '../services/habitLifecycleService';

export const submitProofAndComplete = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { habitId, proofType, note, date } = req.body;
    const userId = req.user!._id;

    if (!habitId) {
      sendError(res, 'Habit ID is required', 400);
      return;
    }

    const validProofTypes: ProofType[] = ['photo', 'note', 'video'];
    if (!validProofTypes.includes(proofType)) {
      sendError(res, 'Proof type must be photo, note, or video', 400);
      return;
    }

    // Server-side timing verification (6:00 PM – 11:59:59 PM window)
    const mockHourHeader = req.headers['x-mock-hour'] !== undefined ? Number(req.headers['x-mock-hour']) : undefined;
    const mockDateHeader = (req.headers['x-mock-date'] as string) || undefined;
    const mockMinuteHeader = req.headers['x-mock-minute'] !== undefined ? Number(req.headers['x-mock-minute']) : undefined;

    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const timeInfo = getTimeInfo(userTimezone, mockHourHeader, mockDateHeader, mockMinuteHeader);

    await reconcileExpiredHabitsForUser(userId, userTimezone, timeInfo);

    const habit = await Habit.findOne({ _id: habitId, user: userId, isArchived: false });
    if (!habit || habit.lifecycleStatus === 'expired') {
      sendError(res, 'Habit not found, expired, or is archived', 404);
      return;
    }

    // Enforce daily proof upload window: opens at 6:00 PM (18:00) and closes at 11:59:59 PM (23:59:59) IST
    if (!timeInfo.isProofWindowOpen) {
      sendError(
        res,
        'Proof submission opens at 6:00 PM. Come back then to complete your habit!',
        403
      );
      return;
    }

    // Target occurrence date (default today in Asia/Kolkata timezone)
    const targetDate = date || timeInfo.dateStr;

    // One-Day Habit Guard: proof submission only valid on its selected calendar date
    if (habit.schedule.frequency === 'one_day') {
      const schedDate = resolveDateOnlyStr(
        habit.schedule.scheduledDate || habit.schedule.endDate || habit.schedule.startDate || habit.createdAt,
        userTimezone
      );
      if (schedDate && targetDate !== schedDate) {
        sendError(
          res,
          targetDate > schedDate
            ? `This one-day habit expired after ${schedDate}.`
            : `This one-day habit is scheduled for ${schedDate}.`,
          400
        );
        return;
      }
    }

    // Monthly Habit Guard: Proof submission is only allowed on the scheduled Monthly Focus Day
    if (habit.schedule.frequency === 'monthly') {
      const targetDay = parseInt(targetDate.split('-')[2], 10);
      const monthlyDates = habit.schedule.monthlyDates && habit.schedule.monthlyDates.length > 0 ? habit.schedule.monthlyDates : [1];
      if (!monthlyDates.includes(targetDay)) {
        sendError(
          res,
          `Proof upload is locked. This habit only unlocks on its scheduled Monthly Focus Day (${monthlyDates.join(', ')}).`,
          400
        );
        return;
      }
    }

    // Weekly Habit Guard: Proof submission is only allowed on the scheduled Weekly Focus Days
    if (habit.schedule.frequency === 'weekly') {
      const selectedDays = (habit.schedule.daysOfWeek && habit.schedule.daysOfWeek.length > 0
        ? habit.schedule.daysOfWeek
        : ['Monday']).map((d) => d.trim().toLowerCase());

      const targetDateObj = new Date(`${targetDate}T12:00:00Z`);
      const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const targetWeekday = weekdays[targetDateObj.getUTCDay()].toLowerCase();

      const isMatch = selectedDays.some((d) => targetWeekday.startsWith(d.slice(0, 3)));
      if (!isMatch) {
        sendError(
          res,
          `Proof upload is locked. This habit only unlocks on its scheduled Weekly Focus Days (${habit.schedule.daysOfWeek.join(', ')}). Today is not a focus day.`,
          400
        );
        return;
      }
    }

    // Prevent duplicate completion if habit occurrence was already approved
    const existingCompletion = await HabitCompletion.findOne({
      habit: habit._id,
      date: targetDate,
    });

    if (existingCompletion) {
      sendError(res, 'This habit has already been completed and approved for today.', 409);
      return;
    }

    // Prevent duplicate pending submissions for the same habit and date
    const existingPending = await ProofSubmission.findOne({
      habit: habit._id,
      occurrenceDate: targetDate,
      status: 'pending',
    });

    if (existingPending) {
      sendError(res, 'A proof submission for this habit is already pending admin review.', 409);
      return;
    }

    let mediaUrl = '';
    let fileSize = 0;
    let mimeType = '';

    if (proofType === 'photo' || proofType === 'video') {
      if (!req.file) {
        sendError(res, `Please select a ${proofType} file to upload as proof`, 400);
        return;
      }
      const folder = proofType === 'video' ? 'proofs/videos' : 'proofs/photos';
      const uploadRes = await uploadBufferToStorage(req.file.buffer, {
        folder,
        filename: req.file.originalname,
        mimetype: req.file.mimetype,
      });
      mediaUrl = uploadRes.url;
      fileSize = req.file.size;
      mimeType = req.file.mimetype;
    } else if (proofType === 'note') {
      if (!note || note.trim().length === 0) {
        sendError(res, 'Please provide reflection notes for your proof', 400);
        return;
      }
    }

    // Create Proof record with pending status (Waiting for Admin Review)
    // Habit is NEVER auto-completed upon submission; completion strictly requires admin approval
    const proof = await ProofSubmission.create({
      user: userId,
      habit: habit._id,
      occurrenceDate: targetDate,
      proofType,
      mediaUrl,
      note: note ? note.trim() : '',
      fileSize,
      mimeType,
      status: 'pending',
      rejectionReason: '',
    });

    // Skip any remaining pending reminders for this habit today now that proof is submitted
    await markHabitRemindersSkipped(habit._id, targetDate);

    // Notify user of successful submission via unified realtime dispatcher
    await dispatchNotification({
      userId,
      title: 'Habit Proof Submitted',
      message: `Your proof for "${habit.name}" has been submitted and is waiting for admin review.`,
      type: 'proof_submitted',
      url: '/habits',
      metadata: {
        habitId: habit._id,
        habitName: habit.name,
        submissionId: proof._id,
        occurrenceDate: targetDate,
      },
      dedupeKey: `proof-sub-${proof._id}`,
    });

    // Notify admins so new habit submissions appear in the admin dashboard in real time
    User.find({ role: { $in: ['admin', 'super_admin'] }, isActive: true })
      .select('_id')
      .lean()
      .then((admins) => {
        for (const admin of admins) {
          dispatchNotification({
            userId: admin._id,
            senderId: userId,
            title: 'New Habit Submission',
            message: `${req.user!.name} submitted proof for "${habit.name}".`,
            type: 'proof_submitted',
            url: '/submissions',
            metadata: {
              habitId: habit._id,
              habitName: habit.name,
              submissionId: proof._id,
              occurrenceDate: targetDate,
            },
            dedupeKey: `admin-proof-${proof._id}-${admin._id}`,
          }).catch(() => {});
        }
      })
      .catch(() => {});

    sendSuccess(
      res,
      'Your proof has been submitted successfully. Waiting for admin review.',
      {
        proof,
        status: 'pending',
        occurrenceDate: targetDate,
        message: 'Your proof has been submitted successfully. Waiting for admin review.',
      },
      201
    );
  } catch (error: any) {
    sendError(res, error.message || 'Failed to submit proof', 500);
  }
};

export const getMyProofs = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const proofs = await ProofSubmission.find({ user: req.user!._id })
      .populate('habit', 'name category')
      .populate('completion', 'date completedAt xpAwarded')
      .sort({ createdAt: -1 });

    sendSuccess(res, 'User proofs retrieved', proofs);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve proofs', 500);
  }
};

export const getHabitProofs = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const proofs = await ProofSubmission.find({
      habit: req.params.habitId,
      user: req.user!._id,
    })
      .populate('completion')
      .sort({ createdAt: -1 });

    sendSuccess(res, 'Habit proofs retrieved', proofs);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve habit proofs', 500);
  }
};
