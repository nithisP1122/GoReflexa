import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { User } from '../models/User';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { ProofSubmission } from '../models/ProofSubmission';
import { Achievement } from '../models/Achievement';
import { Reward } from '../models/Reward';
import { Notification } from '../models/Notification';
import { AdminAction } from '../models/AdminAction';
import { Payment } from '../models/Payment';
import { UserAchievement } from '../models/UserAchievement';
import { ContentReport } from '../models/ContentReport';
import { Post } from '../models/Post';
import { Story } from '../models/Story';
import { Community } from '../models/Community';
import { awardHabitCompletionXp } from '../services/xpService';
import { updateHabitStreak } from '../services/streakService';
import { logUserActivity } from '../services/activityService';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { dispatchNotification } from '../utils/notificationDispatcher';
import { uploadBufferToStorage } from '../utils/cloudStorage';
import { markHabitRemindersSkipped } from '../utils/habitReminderService';
import {
  isSubscriptionBypassed,
  isDeveloper,
  isSuperAdmin,
  hasAdminPrivileges,
} from '../utils/roleUtils';

/**
 * ADMIN DASHBOARD OVERVIEW:
 * Progress overview and summary statistics ONLY.
 * Includes:
 * - Total registered users
 * - Number of currently logged-in users (tracked via active-session lastActiveAt)
 * - Total habits
 * - Completed habits (today and total)
 * - Pending habits (today)
 * - Overall progress charts
 * (Submissions list is NOT displayed here)
 */
export const getAdminDashboardStats = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const now = new Date();
    const activeSessionThreshold = new Date(now.getTime() - 30 * 60 * 1000);
    const todayStr = now.toISOString().split('T')[0];
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // Build the last 7 UTC dates for a single batched MongoDB aggregation
    const last7Dates: Array<{ dateStr: string; label: string }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      last7Dates.push({
        dateStr: d.toISOString().split('T')[0],
        label: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      });
    }
    const sevenDayStartStr = last7Dates[0].dateStr;

    // Collapse 18 sequential DB queries into 1 parallel batch (5 indexed queries/aggregations)
    const [userFacets, totalHabits, completionFacets, paymentFacets, recentPayments] = await Promise.all([
      User.aggregate([
        { $match: { role: 'user' } },
        {
          $facet: {
            totalUsers: [{ $count: 'count' }],
            loggedInUsers: [
              { $match: { isActive: true, lastActiveAt: { $gte: activeSessionThreshold } } },
              { $count: 'count' },
            ],
            paidUsers: [{ $match: { subscriptionStatus: 'active' } }, { $count: 'count' }],
            unpaidUsers: [{ $match: { subscriptionStatus: { $ne: 'active' } } }, { $count: 'count' }],
            activeSubscriptions: [
              { $match: { subscriptionStatus: 'active', subscriptionEndDate: { $gt: now } } },
              { $count: 'count' },
            ],
            expiredSubscriptions: [{ $match: { subscriptionStatus: 'expired' } }, { $count: 'count' }],
          },
        },
      ]),
      Habit.countDocuments({ isArchived: false }),
      HabitCompletion.aggregate([
        {
          $facet: {
            totalCompletions: [{ $count: 'count' }],
            last7Days: [
              { $match: { date: { $gte: sevenDayStartStr, $lte: todayStr } } },
              { $group: { _id: '$date', count: { $sum: 1 } } },
            ],
          },
        },
      ]),
      Payment.aggregate([
        { $match: { status: 'paid' } },
        {
          $facet: {
            monthlyRevenue: [
              { $match: { createdAt: { $gte: startOfMonth } } },
              { $group: { _id: null, total: { $sum: '$amount' } } },
            ],
            totalRevenue: [{ $group: { _id: null, total: { $sum: '$amount' } } }],
          },
        },
      ]),
      Payment.find()
        .populate('user', 'name email avatar')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

    const uf = userFacets[0] || {};
    const totalUsers = uf.totalUsers?.[0]?.count || 0;
    const loggedInUsersCount = uf.loggedInUsers?.[0]?.count || 0;
    const finalLoggedInCount = Math.max(1, loggedInUsersCount);
    const paidUsers = uf.paidUsers?.[0]?.count || 0;
    const unpaidUsers = uf.unpaidUsers?.[0]?.count || 0;
    const activeSubscriptions = uf.activeSubscriptions?.[0]?.count || 0;
    const expiredSubscriptions = uf.expiredSubscriptions?.[0]?.count || 0;

    const cf = completionFacets[0] || {};
    const totalCompletions = cf.totalCompletions?.[0]?.count || 0;
    const dailyCountMap = new Map<string, number>();
    for (const entry of cf.last7Days || []) {
      dailyCountMap.set(entry._id, entry.count);
    }

    const todayCompletions = dailyCountMap.get(todayStr) || 0;
    const pendingHabitsToday = Math.max(0, totalHabits - todayCompletions);
    const overallProgressPercent = totalHabits > 0 ? Math.round((todayCompletions / totalHabits) * 100) : 0;

    const last7DaysTrend = last7Dates.map(({ dateStr, label }) => {
      const compCount = dailyCountMap.get(dateStr) || 0;
      const dayProgress = totalHabits > 0 ? Math.round((compCount / totalHabits) * 100) : 0;
      return {
        date: label,
        completions: compCount,
        progressPercent: dayProgress,
      };
    });

    const pf = paymentFacets[0] || {};
    const monthlyRevenue = pf.monthlyRevenue?.[0]?.total || 0;
    const totalRevenue = pf.totalRevenue?.[0]?.total || 0;

    sendSuccess(res, 'Admin overview metrics fetched', {
      stats: {
        totalUsers,
        loggedInUsers: finalLoggedInCount,
        activeUsers: totalUsers,
        paidUsers,
        unpaidUsers,
        activeSubscriptions,
        expiredSubscriptions,
        monthlyRevenue,
        totalRevenue,
        totalHabits,
        completedHabits: todayCompletions,
        totalLifetimeCompletions: totalCompletions,
        pendingHabits: pendingHabitsToday,
        overallProgressPercent,
      },
      recentPayments,
      chartTrend: last7DaysTrend,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch admin dashboard stats', 500);
  }
};

/**
 * SUBMISSIONS MANAGEMENT:
 * View all submitted habit proofs with status (Pending, Approved, Rejected).
 * Support search, status filters, and approve/reject actions with rejection reasons stored in MongoDB.
 */
export const getSubmissions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { status = 'all', search, page = 1, limit = 15 } = req.query;
    const query: any = {};

    if (status && status !== 'all') {
      query.status = status.toString().toLowerCase();
    }

    const skip = (Number(page) - 1) * Number(limit);
    const submissions = await ProofSubmission.find(query)
      .populate('user', 'name email username avatar')
      .populate('habit', 'name category schedule')
      .populate('reviewedBy', 'name email avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    // Optional client search filter on populated fields
    let filtered = submissions;
    if (search) {
      const q = search.toString().toLowerCase();
      filtered = submissions.filter((s: any) => {
        const uName = s.user?.name?.toLowerCase() || '';
        const uEmail = s.user?.email?.toLowerCase() || '';
        const hName = s.habit?.name?.toLowerCase() || '';
        const sId = s._id.toString();
        return uName.includes(q) || uEmail.includes(q) || hName.includes(q) || sId.includes(q);
      });
    }

    const total = await ProofSubmission.countDocuments(query);
    const pendingCount = await ProofSubmission.countDocuments({ status: 'pending' });
    const approvedCount = await ProofSubmission.countDocuments({ status: 'approved' });
    const rejectedCount = await ProofSubmission.countDocuments({ status: 'rejected' });

    sendSuccess(res, 'Submissions retrieved', {
      submissions: filtered,
      counts: {
        all: total,
        pending: pendingCount,
        approved: approvedCount,
        rejected: rejectedCount,
      },
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch submissions', 500);
  }
};

/**
 * REVIEW SUBMISSION:
 * Approve or Reject a submission with recorded reason.
 * Logs action into AdminAction audit history and notifies the user.
 */
export const reviewSubmission = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, rejectionReason } = req.body;

    if (!['approved', 'rejected'].includes(status?.toLowerCase())) {
      sendError(res, 'Status must be either approved or rejected', 400);
      return;
    }

    if (status.toLowerCase() === 'rejected' && (!rejectionReason || !rejectionReason.trim())) {
      sendError(res, 'Rejection reason is required when rejecting a submission', 400);
      return;
    }

    const submission = await ProofSubmission.findById(id)
      .populate('user', 'name email')
      .populate('habit', 'name');

    if (!submission) {
      sendError(res, 'Submission not found', 404);
      return;
    }

    const reviewStatusFormatted = status.toLowerCase() === 'approved' ? 'Approved' : 'Rejected';
    const reasonClean = rejectionReason ? rejectionReason.trim() : '';

    const wasAlreadyApproved = submission.status === 'approved';
    submission.status = status.toLowerCase() as any;
    submission.reviewedBy = req.user!._id;
    submission.reviewedAt = new Date();
    submission.rejectionReason = reasonClean;

    let completionRecord = null;
    let hpAwarded = 0;

    if (status.toLowerCase() === 'approved') {
      const occurrenceDate = submission.occurrenceDate || new Date(submission.createdAt).toISOString().split('T')[0];
      const habitId = (submission.habit as any)?._id || submission.habit;
      const submissionUserId = (submission.user as any)?._id || submission.user;

      completionRecord = await HabitCompletion.findOne({
        habit: habitId,
        date: occurrenceDate,
      });

      // Strictly award 10 HP points ONLY on fresh approval and ONLY once per occurrence!
      if (!completionRecord && !wasAlreadyApproved) {
        hpAwarded = 10;
        await User.findByIdAndUpdate(submissionUserId, {
          $inc: {
            hpPoints: hpAwarded,
            honorPoints: hpAwarded,
          },
        });

        // Create completion record
        completionRecord = await HabitCompletion.create({
          habit: habitId,
          user: submissionUserId,
          date: occurrenceDate,
          completedAt: new Date(),
          xpAwarded: hpAwarded,
          proof: submission._id,
        });

        // Recalculate streak after completion
        await updateHabitStreak(habitId.toString(), submissionUserId.toString());

        // Increment habit total completions
        await Habit.findByIdAndUpdate(habitId, { $inc: { totalCompletions: 1 } });

        // Skip any remaining pending reminders for today since habit is completed
        await markHabitRemindersSkipped(habitId, occurrenceDate);

        // Log Habit completion & Honor Score earnings in personal Activity Timeline
        const habitLabel = (submission.habit as any)?.name || 'Habit';
        await Promise.all([
          logUserActivity({
            userId: submissionUserId,
            category: 'habit',
            actionType: 'habit_completed',
            title: 'Habit task completed',
            description: `Completed verified proof for "${habitLabel}".`,
            badgeText: occurrenceDate,
            url: '/habits',
            dedupeKey: `act-habit-done-${habitId}-${occurrenceDate}`,
            metadata: { habitId, submissionId: submission._id, occurrenceDate },
          }),
          logUserActivity({
            userId: submissionUserId,
            category: 'honor_score',
            actionType: 'honor_points_earned',
            title: 'Honor Score updated',
            description: `You earned ${hpAwarded} Honor Points for task completion.`,
            badgeText: `+${hpAwarded} Points`,
            url: '/profile',
            dedupeKey: `act-honor-${habitId}-${occurrenceDate}`,
            metadata: { points: hpAwarded, habitId, submissionId: submission._id },
          }),
        ]);
      }

      if (completionRecord) {
        submission.completion = completionRecord._id;
      }
    }

    await submission.save();

    // Store admin audit action in MongoDB
    await AdminAction.create({
      admin: req.user!._id,
      adminName: req.user!.name,
      adminEmail: req.user!.email,
      adminAvatar: req.user!.avatar || '',
      actionType: `${reviewStatusFormatted} Habit Submission`,
      actionDate: new Date(),
      relatedUser: (submission.user as any)?._id,
      relatedUserName: (submission.user as any)?.name || 'User',
      relatedHabit: (submission.habit as any)?._id,
      relatedHabitName: (submission.habit as any)?.name || 'Habit',
      reviewStatus: reviewStatusFormatted,
      rejectionReason: reasonClean,
      submissionId: submission._id,
    });

    // Notify user via In-App Notification, Realtime, and Web Push
    const habitName = (submission.habit as any)?.name || 'habit';
    if (reviewStatusFormatted === 'Approved') {
      await dispatchNotification({
        userId: (submission.user as any)?._id,
        senderId: req.user!._id,
        title: 'Habit Proof Approved',
        message: `Your proof submission for "${habitName}" has been approved! You earned +10 HP Points.`,
        type: 'proof_approved',
        metadata: {
          submissionId: submission._id,
          habitId: (submission.habit as any)?._id,
          habitName,
          hpAwarded: 10,
        },
        url: '/habits',
        dedupeKey: `proof-approved-${submission._id}`,
      });
    } else {
      await dispatchNotification({
        userId: (submission.user as any)?._id,
        senderId: req.user!._id,
        title: 'Habit Proof Rejected',
        message: `Your proof for "${habitName}" was rejected by ${req.user!.name}. Reason: "${reasonClean}". You may submit revised proof.`,
        type: 'proof_rejected',
        metadata: {
          submissionId: submission._id,
          habitId: (submission.habit as any)?._id,
          habitName,
          rejectionReason: reasonClean,
        },
        url: '/habits',
        dedupeKey: `proof-rejected-${submission._id}-${Date.now()}`,
      });
    }

    sendSuccess(res, `Submission successfully ${reviewStatusFormatted.toLowerCase()}!`, {
      submission,
      completion: completionRecord,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to review submission', 500);
  }
};

/**
 * DELETE SUBMISSION / PROOF
 */
export const deleteSubmission = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const submission = await ProofSubmission.findByIdAndDelete(id);
    if (!submission) {
      sendError(res, 'Submission record not found', 404);
      return;
    }
    sendSuccess(res, 'Submission record successfully deleted');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete submission', 500);
  }
};

/**
 * ADMIN MEMBERS & AUDIT HISTORY:
 * Displays admin name, email, profile image, admin actions, action date,
 * related user, related habit, review status, and rejection reason from actual database records.
 */
export const getAdminMembersAndActions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { status, search, page = 1, limit = 20 } = req.query;
    const query: any = {};

    if (status && status !== 'all' && status !== 'All') {
      query.reviewStatus = status.toString();
    }

    if (search) {
      const q = search.toString();
      query.$or = [
        { adminName: { $regex: q, $options: 'i' } },
        { adminEmail: { $regex: q, $options: 'i' } },
        { relatedUserName: { $regex: q, $options: 'i' } },
        { relatedHabitName: { $regex: q, $options: 'i' } },
        { rejectionReason: { $regex: q, $options: 'i' } },
      ];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const actions = await AdminAction.find(query)
      .populate('admin', 'name email avatar')
      .populate('relatedUser', 'name email avatar')
      .populate('relatedHabit', 'name category')
      .sort({ actionDate: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await AdminAction.countDocuments(query);
    const adminMembers = await User.find({ role: 'admin' }).select('name email avatar role createdAt lastActiveAt');

    sendSuccess(res, 'Admin members and audit history retrieved', {
      actions,
      adminMembers,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve admin members and actions', 500);
  }
};

/**
 * ADMIN PROFILE:
 * Returns profile details and registered users section with picture, ID, name, and email.
 */
export const getAdminProfileData = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const admin = await User.findById(req.user!._id);
    if (!admin) {
      sendError(res, 'Admin account not found', 404);
      return;
    }

    const { search, page = 1, limit = 10 } = req.query;
    const userQuery: any = { role: 'user' };

    if (search) {
      const q = search.toString();
      userQuery.$or = [
        { name: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } },
        { username: { $regex: q, $options: 'i' } },
      ];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const registeredUsers = await User.find(userQuery)
      .select('name username email avatar level xp honorPoints isActive createdAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const totalUsersCount = await User.countDocuments(userQuery);

    sendSuccess(res, 'Admin profile and registered users retrieved', {
      admin: {
        id: admin._id,
        name: admin.name,
        username: admin.username,
        email: admin.email,
        role: admin.role,
        avatar: admin.avatar,
        bio: admin.bio,
        createdAt: admin.createdAt,
      },
      registeredUsers,
      pagination: {
        total: totalUsersCount,
        page: Number(page),
        pages: Math.ceil(totalUsersCount / Number(limit)),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve profile data', 500);
  }
};

/**
 * UPDATE ADMIN PROFILE:
 */
export const updateAdminProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { name, bio, avatar } = req.body;
    const admin = await User.findById(req.user!._id);

    if (!admin) {
      sendError(res, 'Admin not found', 404);
      return;
    }

    if (name) admin.name = name;
    if (bio !== undefined) admin.bio = bio;
    if (avatar !== undefined) admin.avatar = avatar;

    if (req.file) {
      const uploadRes = await uploadBufferToStorage(req.file.buffer, {
        folder: 'profiles',
        filename: req.file.originalname,
        mimetype: req.file.mimetype,
      });
      admin.avatar = uploadRes.url;
    }

    await admin.save();

    sendSuccess(res, 'Admin profile updated successfully', {
      admin: {
        id: admin._id,
        name: admin.name,
        username: admin.username,
        email: admin.email,
        role: admin.role,
        avatar: admin.avatar,
        bio: admin.bio,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update admin profile', 500);
  }
};

// USER MANAGEMENT
export const getUsers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { page = 1, limit = 10, search, status, role } = req.query;
    const query: any = {};

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { username: { $regex: search, $options: 'i' } },
      ];
    }

    if (status === 'active') query.isActive = true;
    if (status === 'inactive') query.isActive = false;
    if (role) query.role = role;

    const skip = (Number(page) - 1) * Number(limit);
    const users = await User.find(query).sort({ createdAt: -1 }).skip(skip).limit(Number(limit));
    const total = await User.countDocuments(query);

    sendSuccess(res, 'Users fetched', {
      users,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
        limit: Number(limit),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch users', 500);
  }
};

export const toggleUserStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (user.role === 'admin' && user._id.toString() === req.user!._id.toString()) {
      sendError(res, 'You cannot deactivate your own administrator account', 400);
      return;
    }

    user.isActive = !user.isActive;
    await user.save();

    sendSuccess(res, `User account ${user.isActive ? 'activated' : 'deactivated'} successfully`, user);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update user status', 500);
  }
};

/**
 * PATCH /api/admin/users/:id/role
 * Allows an authorized Administrator, Super Admin, or Developer to update a user's role.
 */
export const assignUserRole = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const caller = req.user!;
    const targetUserId = req.params.id;
    const { role } = req.body;

    const validRoles = ['user', 'admin', 'developer', 'super_admin'];
    if (!role || !validRoles.includes(role)) {
      sendError(res, `Invalid role specified. Must be one of: ${validRoles.join(', ')}`, 400);
      return;
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      sendError(res, 'Target user not found', 404);
      return;
    }

    const previousRole = targetUser.role;
    targetUser.role = role;
    await targetUser.save();

    await AdminAction.create({
      admin: caller._id,
      adminName: caller.name,
      adminEmail: caller.email,
      action: 'UPDATE_USER_ROLE',
      target: targetUser._id.toString(),
      targetType: 'User',
      details: `Role updated from "${previousRole}" to "${role}" for ${targetUser.email} (${targetUser.username})`,
      timestamp: new Date(),
    }).catch(() => {});

    sendSuccess(res, `User role successfully updated to ${role}`, {
      user: {
        id: targetUser._id,
        name: targetUser.name,
        email: targetUser.email,
        username: targetUser.username,
        role: targetUser.role,
        subscriptionStatus: targetUser.subscriptionStatus,
        isBypassed: isSubscriptionBypassed(targetUser),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update user role', 500);
  }
};

/**
 * POST /api/admin/assign-role
 * Allows an authorized Administrator, Super Admin, or Developer to update a user's role by email or userId.
 */
export const assignUserRoleByEmailOrId = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const caller = req.user!;
    const { email, userId, role } = req.body;

    const validRoles = ['user', 'admin', 'developer', 'super_admin'];
    if (!role || !validRoles.includes(role)) {
      sendError(res, `Invalid role specified. Must be one of: ${validRoles.join(', ')}`, 400);
      return;
    }

    const query: any = {};
    if (email) query.email = String(email).trim().toLowerCase();
    else if (userId) query._id = String(userId).trim();
    else {
      sendError(res, 'Please provide target user email or userId', 400);
      return;
    }

    const targetUser = await User.findOne(query);
    if (!targetUser) {
      sendError(res, 'Target user account not found', 404);
      return;
    }

    const previousRole = targetUser.role;
    targetUser.role = role;
    await targetUser.save();

    await AdminAction.create({
      admin: caller._id,
      adminName: caller.name,
      adminEmail: caller.email,
      action: 'UPDATE_USER_ROLE',
      target: targetUser._id.toString(),
      targetType: 'User',
      details: `Role updated from "${previousRole}" to "${role}" for ${targetUser.email} (${targetUser.username}) via email/id`,
      timestamp: new Date(),
    }).catch(() => {});

    sendSuccess(res, `Role for ${targetUser.email} successfully updated to ${role}`, {
      user: {
        id: targetUser._id,
        name: targetUser.name,
        email: targetUser.email,
        username: targetUser.username,
        role: targetUser.role,
        subscriptionStatus: targetUser.subscriptionStatus,
        isBypassed: isSubscriptionBypassed(targetUser),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update user role', 500);
  }
};

export const getUserDetails = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const habits = await Habit.find({ user: user._id, isArchived: false });
    const completionsCount = await HabitCompletion.countDocuments({ user: user._id });
    const proofs = await ProofSubmission.find({ user: user._id }).populate('habit', 'name').limit(10);

    sendSuccess(res, 'User details retrieved', {
      user,
      habits,
      completionsCount,
      proofs,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch user details', 500);
  }
};

// HABITS, ACHIEVEMENTS, REWARDS & REPORTS (PRESERVED)
export const getAllHabits = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { page = 1, limit = 15, search, category, frequency } = req.query;
    const query: any = { isArchived: false };

    if (search) query.name = { $regex: search, $options: 'i' };
    if (category && category !== 'All') query.category = category;
    if (frequency && frequency !== 'All') query['schedule.frequency'] = frequency;

    const skip = (Number(page) - 1) * Number(limit);
    const habits = await Habit.find(query)
      .populate('user', 'name email username avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));
    const total = await Habit.countDocuments(query);

    sendSuccess(res, 'Habits retrieved', {
      habits,
      pagination: { total, page: Number(page), pages: Math.ceil(total / Number(limit)) },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch habits', 500);
  }
};

export const createAchievement = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { key, title, description, icon, category, criteriaType, targetValue, xpReward } = req.body;
    const existing = await Achievement.findOne({ key });
    if (existing) {
      sendError(res, 'Achievement key already exists', 400);
      return;
    }
    const achievement = await Achievement.create({
      key,
      title,
      description,
      icon: icon || 'Trophy',
      category: category || 'habits',
      criteriaType,
      targetValue: Number(targetValue) || 1,
      xpReward: Number(xpReward) || 100,
    });
    sendSuccess(res, 'Achievement created successfully', achievement, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create achievement', 400);
  }
};

export const updateAchievement = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const achievement = await Achievement.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
    if (!achievement) {
      sendError(res, 'Achievement not found', 404);
      return;
    }
    sendSuccess(res, 'Achievement updated successfully', achievement);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update achievement', 400);
  }
};

export const deleteAchievement = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    await Achievement.findByIdAndDelete(req.params.id);
    sendSuccess(res, 'Achievement deleted successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete achievement', 500);
  }
};

export const createReward = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { title, description, costXP, icon, tier, category } = req.body;
    const reward = await Reward.create({
      title,
      description,
      costXP: Number(costXP) || 100,
      icon: icon || 'Gift',
      tier: tier || 'bronze',
      category: category || 'badge',
    });
    sendSuccess(res, 'Reward created successfully', reward, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create reward', 400);
  }
};

export const updateReward = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const reward = await Reward.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
    if (!reward) {
      sendError(res, 'Reward not found', 404);
      return;
    }
    sendSuccess(res, 'Reward updated', reward);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update reward', 400);
  }
};

export const deleteReward = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    await Reward.findByIdAndDelete(req.params.id);
    sendSuccess(res, 'Reward deleted successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete reward', 500);
  }
};

export const broadcastNotification = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { title, message, targetUserId } = req.body;
    if (!title || !message) {
      sendError(res, 'Please provide both title and message', 400);
      return;
    }
    if (targetUserId) {
      await dispatchNotification({
        userId: targetUserId,
        senderId: req.user!._id,
        title,
        message,
        type: 'system',
        url: '/notifications',
      });
      sendSuccess(res, 'Notification sent to specified user');
      return;
    }
    const users = await User.find({ role: 'user', isActive: true }).select('_id');
    await Promise.all(
      users.map((u) =>
        dispatchNotification({
          userId: u._id,
          senderId: req.user!._id,
          title,
          message,
          type: 'system',
          url: '/notifications',
        }).catch(() => {})
      )
    );
    sendSuccess(res, `Broadcast notification sent to ${users.length} users!`);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to broadcast notification', 500);
  }
};

export const getAnalyticsReports = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const categoryDistribution = await Habit.aggregate([
      { $match: { isArchived: false } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
    const proofTypeDistribution = await ProofSubmission.aggregate([
      { $group: { _id: '$proofType', count: { $sum: 1 } } },
    ]);
    const topUsers = await User.find({ role: 'user' })
      .sort({ xp: -1 })
      .limit(10)
      .select('name username email xp level honorPoints avatar');
    sendSuccess(res, 'Analytics reports generated', {
      categoryDistribution,
      proofTypeDistribution,
      topUsers,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to generate analytics report', 500);
  }
};

/**
 * GET /api/admin/payments
 * Retrieves payment analytics, revenue, active subscribers, plans, refund status,
 * and searchable/filterable transaction history.
 */
export const getPaymentHistory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const {
      status,
      refundStatus,
      platform,
      environment,
      plan,
      search,
      page = 1,
      limit = 25,
    } = req.query;
    const query: any = {};

    if (status && status !== 'all') {
      query.status = status;
    }
    if (refundStatus && refundStatus !== 'all') {
      query.refundStatus = refundStatus;
    }
    if (platform && platform !== 'all') {
      query.platform = platform;
    }
    if (environment && environment !== 'all') {
      query.environment = environment;
    }
    if (plan && plan !== 'all') {
      query.plan = plan;
    }

    if (search) {
      const q = search.toString().trim();
      if (q) {
        query.$or = [
          { userName: { $regex: q, $options: 'i' } },
          { userEmail: { $regex: q, $options: 'i' } },
          { orderId: { $regex: q, $options: 'i' } },
          { paymentId: { $regex: q, $options: 'i' } },
          { refundId: { $regex: q, $options: 'i' } },
          { plan: { $regex: q, $options: 'i' } },
        ];
      }
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (pageNum - 1) * limitNum;
    const now = new Date();

    const [
      payments,
      total,
      statusBuckets,
      planBuckets,
      refundBuckets,
      activeSubscribers,
      activeSubscribersCount,
    ] = await Promise.all([
      Payment.find(query)
        .populate('user', 'name email avatar username subscriptionStatus subscriptionEndDate _id')
        .select('-signature')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Payment.countDocuments(query),
      Payment.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            revenue: { $sum: '$amount' },
          },
        },
      ]),
      Payment.aggregate([
        {
          $group: {
            _id: { plan: '$plan', billingPeriod: '$billingPeriod' },
            totalCount: { $sum: 1 },
            paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
            revenue: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] } },
          },
        },
        { $sort: { revenue: -1, totalCount: -1 } },
      ]),
      Payment.aggregate([
        { $match: { refundStatus: { $in: ['initiated', 'processed', 'failed'] } } },
        {
          $group: {
            _id: '$refundStatus',
            count: { $sum: 1 },
            amount: { $sum: { $ifNull: ['$refundAmount', '$amount'] } },
          },
        },
      ]),
      User.find({
        subscriptionStatus: 'active',
        $or: [{ subscriptionEndDate: { $gt: now } }, { subscriptionEndDate: null }],
      })
        .select(
          'name email username avatar subscriptionStatus subscriptionPlan subscriptionProvider subscriptionPrice subscriptionStartDate subscriptionEndDate autoRenewalConsent renewalMethod'
        )
        .sort({ subscriptionStartDate: -1 })
        .limit(50)
        .lean(),
      User.countDocuments({
        subscriptionStatus: 'active',
        $or: [{ subscriptionEndDate: { $gt: now } }, { subscriptionEndDate: null }],
      }),
    ]);

    const bucketMap = new Map<string, { count: number; revenue: number }>();
    for (const b of statusBuckets) {
      bucketMap.set(String(b._id), { count: b.count || 0, revenue: b.revenue || 0 });
    }

    const totalTransactions = Array.from(bucketMap.values()).reduce((sum, b) => sum + b.count, 0);
    const successfulPaymentsCount = bucketMap.get('paid')?.count || 0;
    const failedPaymentsCount = bucketMap.get('failed')?.count || 0;
    const pendingPaymentsCount = (bucketMap.get('pending')?.count || 0) + (bucketMap.get('created')?.count || 0);
    const cancelledPaymentsCount = bucketMap.get('cancelled')?.count || 0;
    const refundedPaymentsCount = bucketMap.get('refunded')?.count || 0;
    const totalRevenue = bucketMap.get('paid')?.revenue || 0;

    const refundMap = new Map<string, { count: number; amount: number }>();
    for (const r of refundBuckets) {
      refundMap.set(String(r._id), { count: r.count || 0, amount: r.amount || 0 });
    }
    const totalRefundedAmount = refundMap.get('processed')?.amount || 0;

    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    const hasKeys = Boolean(keyId && keySecret && !keyId.includes('placeholder') && !keySecret.includes('placeholder'));
    const liveApproved = process.env.RAZORPAY_ALLOW_LIVE_PAYMENTS === 'true';
    const gatewayMode = !hasKeys
      ? 'unconfigured'
      : keyId.startsWith('rzp_live_')
      ? liveApproved
        ? 'live'
        : 'live_pending_approval'
      : 'sandbox';

    sendSuccess(res, 'Payment history retrieved', {
      payments,
      summary: {
        totalTransactions,
        successfulPaymentsCount,
        failedPaymentsCount,
        pendingPaymentsCount,
        cancelledPaymentsCount,
        refundedPaymentsCount,
        totalRevenue,
        totalRefundedAmount,
        activeSubscribersCount,
        currency: 'INR',
        gatewayMode,
        gatewayConfigured: hasKeys && gatewayMode !== 'live_pending_approval',
      },
      planBreakdown: planBuckets.map((p: any) => ({
        plan: p._id?.plan || 'GoReflexa Pro Membership',
        billingPeriod: p._id?.billingPeriod || 'Standard',
        totalCount: p.totalCount || 0,
        paidCount: p.paidCount || 0,
        revenue: p.revenue || 0,
      })),
      activeSubscribers,
      pagination: {
        total,
        page: pageNum,
        pages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch payment history', 500);
  }
};

/* =========================================================================
   SOCIAL & CONTENT MODERATION (STRICT PRIVACY: NEVER EXPOSES HEALTH/JOURNALS)
   ========================================================================= */

/**
 * GET /api/admin/moderation/reports
 * Paged list of reported content (posts, stories, comments, communities).
 */
export const getModerationReports = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { status = 'pending', page = 1, limit = 15 } = req.query;
    const query: any = {};
    if (status !== 'all') {
      query.status = status;
    }

    const skip = (Number(page) - 1) * Number(limit);
    const reports = await ContentReport.find(query)
      .populate('reporter', 'name email avatar username')
      .populate('resolvedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean();

    const total = await ContentReport.countDocuments(query);
    const pendingCount = await ContentReport.countDocuments({ status: 'pending' });

    sendSuccess(res, 'Moderation reports retrieved', {
      reports,
      pendingCount,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch moderation reports', 500);
  }
};

/**
 * PATCH /api/admin/moderation/reports/:id/resolve
 * Resolve or dismiss a content report.
 */
export const resolveContentReport = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const adminId = req.user!._id;
    const reportId = req.params.id;
    const { action, resolutionNotes = '' } = req.body; // action: 'dismiss' | 'delete_content' | 'warn'

    const report = await ContentReport.findById(reportId);
    if (!report) {
      sendError(res, 'Report not found', 404);
      return;
    }

    if (action === 'delete_content') {
      if (report.targetType === 'post') {
        await Post.findByIdAndDelete(report.targetId);
      } else if (report.targetType === 'story') {
        await Story.findByIdAndUpdate(report.targetId, { $set: { isDeleted: true } });
      }
      report.status = 'resolved';
    } else if (action === 'dismiss') {
      report.status = 'dismissed';
      if (report.targetType === 'post') {
        await Post.findByIdAndUpdate(report.targetId, { $set: { isReported: false } });
      }
    } else {
      report.status = 'resolved';
    }

    report.resolvedBy = adminId;
    report.resolutionNotes = resolutionNotes;
    await report.save();

    // Record admin audit action
    await AdminAction.create({
      admin: adminId,
      adminName: req.user!.name,
      adminEmail: req.user!.email,
      actionType: `Moderated ${report.targetType} (${action})`,
      reviewStatus: 'Approved',
      rejectionReason: resolutionNotes,
    });

    sendSuccess(res, 'Report resolved successfully', { report });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to resolve report', 500);
  }
};

/**
 * GET /api/admin/moderation/posts
 * Overview of social posts with filter for reported items.
 */
export const getModerationPosts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { reportedOnly = 'false', page = 1, limit = 15 } = req.query;
    const query: any = { isArchived: false };
    if (reportedOnly === 'true') {
      query.isReported = true;
    }

    const skip = (Number(page) - 1) * Number(limit);
    const posts = await Post.find(query)
      .populate('user', 'name username email avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean();

    const total = await Post.countDocuments(query);
    const reportedCount = await Post.countDocuments({ isReported: true, isArchived: false });

    sendSuccess(res, 'Moderation posts retrieved', {
      posts,
      reportedCount,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch posts for moderation', 500);
  }
};

/**
 * DELETE /api/admin/moderation/posts/:id
 * Admin removal of violating social post.
 */
export const deleteModeratedPost = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const adminId = req.user!._id;
    const postId = req.params.id;

    const post = await Post.findById(postId);
    if (!post) {
      sendError(res, 'Post not found', 404);
      return;
    }

    await Post.findByIdAndDelete(postId);

    await AdminAction.create({
      admin: adminId,
      adminName: req.user!.name,
      adminEmail: req.user!.email,
      actionType: 'Deleted Violating Social Post',
      reviewStatus: 'Approved',
      rejectionReason: `Post ${postId} deleted by admin moderation.`,
    });

    sendSuccess(res, 'Post deleted by administrator');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete moderated post', 500);
  }
};

/**
 * GET /api/admin/moderation/communities
 * Overview of communities for admin moderation.
 */
export const getModerationCommunities = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { page = 1, limit = 15, search } = req.query;
    const query: any = {};
    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    const skip = (Number(page) - 1) * Number(limit);
    const communities = await Community.find(query)
      .populate('creator', 'name email username avatar')
      .sort({ membersCount: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean();

    const total = await Community.countDocuments(query);

    sendSuccess(res, 'Communities retrieved for moderation', {
      communities,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch communities for moderation', 500);
  }
};
