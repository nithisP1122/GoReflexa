import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { User } from '../models/User';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { ProofSubmission } from '../models/ProofSubmission';
import { UserAchievement } from '../models/UserAchievement';
import { Message } from '../models/Message';
import { Notification } from '../models/Notification';
import { Story } from '../models/Story';
import { Alarm } from '../models/Alarm';
import { PushSubscription } from '../models/PushSubscription';
import { ActivityLog } from '../models/ActivityLog';
import { evaluateAccountActivation } from '../config/developerBypass';
import { invalidateUserGraphCache } from '../utils/userGraphCache';
import { HABIT_HISTORY_NOTIFICATION_TYPES } from '../utils/notificationDispatcher';
import { getTimeInfo } from '../utils/timeUtils';
import { shiftCalendarDate } from '../utils/streakCalculator';
import { reconcileExpiredHabitsForUser } from '../services/habitLifecycleService';
import { sendSuccess, sendError } from '../utils/responseHandler';

export const getUserDashboardStats = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const user = req.user || (await User.findById(userId));

    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const userTimezone = user.timezone || 'Asia/Kolkata';
    const timeInfo = getTimeInfo(userTimezone);
    const todayStr = timeInfo.dateStr;
    const sevenDaysAgoStr = shiftCalendarDate(todayStr, -6);
    const currentMonthPrefix = todayStr.substring(0, 7); // e.g. "2026-12"

    // Ensure overdue one-day habits transition before computing dashboard counts
    await reconcileExpiredHabitsForUser(userId, userTimezone, timeInfo);

    const currentMonthStart = `${currentMonthPrefix}-01`;
    const currentMonthEnd = `${currentMonthPrefix}-31`;

    // Execute all independent database queries in parallel with lean projections & index-backed ranges
    const [
      totalHabits,
      weeklyCompletions,
      monthlyCompletionsCount,
      recentCompletions,
      totalProofs,
      earnedAchievementsCount,
    ] = await Promise.all([
      Habit.countDocuments({
        user: userId,
        isArchived: false,
        $or: [{ lifecycleStatus: 'active' }, { lifecycleStatus: { $exists: false } }],
      }),
      HabitCompletion.find({
        user: userId,
        date: { $gte: sevenDaysAgoStr, $lte: todayStr },
      })
        .select('date')
        .lean(),
      HabitCompletion.countDocuments({
        user: userId,
        date: { $gte: currentMonthStart, $lte: currentMonthEnd },
      }),
      HabitCompletion.find({ user: userId })
        .populate('habit', 'name category')
        .populate('proof', 'proofType mediaUrl')
        .sort({ completedAt: -1 })
        .limit(6)
        .lean(),
      ProofSubmission.countDocuments({ user: userId }),
      UserAchievement.countDocuments({ user: userId }),
    ]);

    const weeklyDateCountMap = new Map<string, number>();
    for (const c of weeklyCompletions as Array<{ date: string }>) {
      weeklyDateCountMap.set(c.date, (weeklyDateCountMap.get(c.date) || 0) + 1);
    }

    const completedTodayCount = weeklyDateCountMap.get(todayStr) || 0;
    const pendingTodayCount = Math.max(0, totalHabits - completedTodayCount);
    const todayProgressPercent = totalHabits > 0 ? Math.round((completedTodayCount / totalHabits) * 100) : 0;

    // Past 7 days daily trend in user timezone (Asia/Kolkata default)
    const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const last7DaysData: Array<{ date: string; dayName: string; completed: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const dStr = shiftCalendarDate(todayStr, -i);
      const dayIdx = new Date(`${dStr}T12:00:00Z`).getUTCDay();
      last7DaysData.push({
        date: dStr,
        dayName: WEEKDAY_SHORT[dayIdx],
        completed: weeklyDateCountMap.get(dStr) || 0,
      });
    }

    sendSuccess(res, 'Dashboard statistics retrieved', {
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        xp: user.xp,
        level: user.level,
        honorPoints: user.honorPoints,
      },
      stats: {
        totalHabits,
        completedTodayCount,
        pendingTodayCount,
        todayProgressPercent,
        weeklyCompletionsCount: weeklyCompletions.length,
        monthlyCompletionsCount,
        totalProofs,
        earnedAchievementsCount,
      },
      chartData: last7DaysData,
      recentActivity: recentCompletions,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch dashboard stats', 500);
  }
};

/**
 * GET /api/users/shell-bootstrap
 * Consolidated single-RTT bootstrap payload for app shell providers, navbar, bottom nav, and alarms.
 */
export const getShellBootstrap = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = req.user;
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const userId = user._id;
    const now = new Date();
    const userTimezone = user.timezone || 'Asia/Kolkata';

    await reconcileExpiredHabitsForUser(userId, userTimezone).catch(() => {});

    const [unreadMessagesCount, unreadNotificationsCount, ownStoryDoc, alarms] = await Promise.all([
      Message.countDocuments({
        receiver: userId,
        isRead: false,
        deletedFor: { $ne: userId },
        isDeletedForEveryone: { $ne: true },
      }),
      Notification.countDocuments({
        user: userId,
        isRead: false,
        type: { $in: HABIT_HISTORY_NOTIFICATION_TYPES },
      }),
      Story.exists({
        user: userId,
        expiresAt: { $gt: now },
        isDeleted: { $ne: true },
      }),
      Alarm.find({ user: userId }).sort({ scheduledAt: 1 }).lean(),
    ]);

    const userObj = typeof (user as any).toObject === 'function' ? (user as any).toObject() : { ...user };
    delete userObj.password;

    sendSuccess(res, 'Shell bootstrap retrieved', {
      user: {
        ...userObj,
        id: user._id.toString(),
      },
      unreadMessagesCount,
      unreadNotificationsCount,
      hasOwnMoment: Boolean(ownStoryDoc),
      alarms,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch shell bootstrap', 500);
  }
};

/**
 * GET /api/users/settings-bundle
 * Consolidated settings state: user preferences, privacy, notifications, honor score summary,
 * active device sessions, and blocked user count.
 */
export const getSettingsBundle = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const [user, deviceSubs, honorLogs, totalHabits, completedCount] = await Promise.all([
      User.findById(userId)
        .select(
          'name username email phone recoveryEmail avatar honorPoints hpPoints xp level currentDayStreak longestDayStreak timezone accountStatus isActive isEmailVerified subscriptionStatus subscriptionEndDate lastActiveAt createdAt privacySettings notificationSettings securitySettings appearanceSettings appPreferences companionSettings'
        )
        .lean(),
      PushSubscription.find({ user: userId })
        .select('platform userAgent updatedAt createdAt')
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean(),
      ActivityLog.find({ user: userId, category: 'honor_score' })
        .select('title description badgeText occurredAt')
        .sort({ occurredAt: -1 })
        .limit(5)
        .lean(),
      Habit.countDocuments({ user: userId, isArchived: false }),
      HabitCompletion.countDocuments({ user: userId }),
    ]);

    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const activation = evaluateAccountActivation(user as any);
    const blockedCount = Array.isArray(user.privacySettings?.blockedUsers)
      ? user.privacySettings!.blockedUsers.length
      : 0;

    sendSuccess(res, 'Settings bundle retrieved', {
      account: {
        id: user._id.toString(),
        name: user.name,
        username: user.username,
        email: user.email,
        phone: user.phone || '',
        recoveryEmail: user.recoveryEmail || '',
        avatar: user.avatar || '',
        honorPoints: user.honorPoints ?? user.hpPoints ?? 0,
        xp: user.xp || 0,
        level: user.level || 1,
        currentDayStreak: user.currentDayStreak || 0,
        longestDayStreak: user.longestDayStreak || 0,
        timezone: user.timezone || 'Asia/Kolkata',
        isActive: user.isActive !== false,
        isEmailVerified: user.isEmailVerified !== false,
        accountStatus: activation.accountStatus,
        subscriptionStatus: activation.effectiveSubscriptionStatus,
        subscriptionEndDate: user.subscriptionEndDate || null,
        lastActiveAt: user.lastActiveAt || user.createdAt,
      },
      security: {
        twoFactorEnabled: Boolean(user.securitySettings?.twoFactorEnabled),
        lastPasswordChangedAt: user.securitySettings?.lastPasswordChangedAt || null,
        devices: deviceSubs.map((d: any) => ({
          id: d._id.toString(),
          platform: d.platform || 'web',
          userAgent: d.userAgent || 'Active Session',
          lastSeenAt: d.updatedAt || d.createdAt,
        })),
      },
      notifications: {
        pushEnabled: user.notificationSettings?.pushEnabled !== false,
        habitReminders: user.notificationSettings?.habitReminders !== false,
        taskAlerts: user.notificationSettings?.taskAlerts !== false,
        messages: user.notificationSettings?.messages !== false,
        activityMentions: user.notificationSettings?.activityMentions !== false,
        productUpdates: user.notificationSettings?.productUpdates !== false,
        habitReminderLeadMinutes: user.notificationSettings?.habitReminderLeadMinutes ?? 10,
        sound: user.notificationSettings?.sound !== false,
        alarmVibrate: user.notificationSettings?.alarmVibrate !== false,
      },
      privacy: {
        profileVisibility: user.privacySettings?.profileVisibility || 'friends',
        activityVisibility: user.privacySettings?.activityVisibility || 'friends',
        showOnlineStatus: user.privacySettings?.showOnlineStatus !== false,
        readReceipts: user.privacySettings?.readReceipts !== false,
        dataUsageConsent: {
          analytics: user.privacySettings?.dataUsageConsent?.analytics !== false,
          personalizedSuggestions:
            user.privacySettings?.dataUsageConsent?.personalizedSuggestions !== false,
          crashDiagnostics: user.privacySettings?.dataUsageConsent?.crashDiagnostics !== false,
        },
        blockedCount,
      },
      appearance: {
        theme: user.appearanceSettings?.theme || 'light',
        accentColor: user.appearanceSettings?.accentColor || '#174F4B',
        appIcon: user.appearanceSettings?.appIcon || 'classic',
        fontSize: user.appearanceSettings?.fontSize || 'medium',
        animationsEnabled: user.appearanceSettings?.animationsEnabled !== false,
        reduceMotion: Boolean(user.appearanceSettings?.reduceMotion),
      },
      preferences: {
        language: user.appPreferences?.language || 'English',
        mediaQuality: user.appPreferences?.mediaQuality || 'high',
        autoPlayVideos: user.appPreferences?.autoPlayVideos !== false,
        downloadOverWifiOnly: Boolean(user.appPreferences?.downloadOverWifiOnly),
        openLinksInApp: user.appPreferences?.openLinksInApp !== false,
        hapticsEnabled: user.appPreferences?.hapticsEnabled !== false,
        focusModeEnabled: Boolean(user.appPreferences?.focusModeEnabled),
        streaksEnabled: user.appPreferences?.streaksEnabled !== false,
        mediaAutoDeleteDays: user.appPreferences?.mediaAutoDeleteDays ?? 30,
      },
      companion: {
        enabled: user.companionSettings?.enabled !== false,
        quietHoursStart: user.companionSettings?.quietHoursStart || '',
        quietHoursEnd: user.companionSettings?.quietHoursEnd || '',
      },
      honorSummary: {
        score: user.honorPoints ?? user.hpPoints ?? 0,
        totalHabits,
        completedCount,
        recentEvents: honorLogs,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch settings bundle', 500);
  }
};

/**
 * PUT /api/users/preferences
 * Persists user appearance, app preferences, habit/focus settings, recovery contact details, and 2FA toggle.
 */
export const updateUserPreferences = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user!._id;
    const {
      phone,
      recoveryEmail,
      timezone,
      securitySettings,
      appearanceSettings,
      appPreferences,
      companionSettings,
    } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (typeof phone === 'string') {
      user.phone = phone.trim().slice(0, 30);
    }
    if (typeof recoveryEmail === 'string') {
      user.recoveryEmail = recoveryEmail.trim().toLowerCase().slice(0, 120);
    }
    if (typeof timezone === 'string' && timezone.trim()) {
      user.timezone = timezone.trim();
    }

    if (securitySettings && typeof securitySettings === 'object') {
      user.securitySettings = {
        ...(user.securitySettings || {}),
        ...(typeof securitySettings.twoFactorEnabled === 'boolean'
          ? { twoFactorEnabled: securitySettings.twoFactorEnabled }
          : {}),
      };
    }

    if (appearanceSettings && typeof appearanceSettings === 'object') {
      const current = user.appearanceSettings || {};
      user.appearanceSettings = {
        ...current,
        ...(['light', 'dark', 'system'].includes(appearanceSettings.theme)
          ? { theme: appearanceSettings.theme }
          : {}),
        ...(typeof appearanceSettings.accentColor === 'string' &&
        /^#[0-9A-Fa-f]{6}$/.test(appearanceSettings.accentColor.trim())
          ? { accentColor: appearanceSettings.accentColor.trim() }
          : {}),
        ...(typeof appearanceSettings.appIcon === 'string'
          ? { appIcon: appearanceSettings.appIcon.trim().slice(0, 40) }
          : {}),
        ...(['small', 'medium', 'large'].includes(appearanceSettings.fontSize)
          ? { fontSize: appearanceSettings.fontSize }
          : {}),
        ...(typeof appearanceSettings.animationsEnabled === 'boolean'
          ? { animationsEnabled: appearanceSettings.animationsEnabled }
          : {}),
        ...(typeof appearanceSettings.reduceMotion === 'boolean'
          ? { reduceMotion: appearanceSettings.reduceMotion }
          : {}),
      };
    }

    if (appPreferences && typeof appPreferences === 'object') {
      const current = user.appPreferences || {};
      user.appPreferences = {
        ...current,
        ...(typeof appPreferences.language === 'string'
          ? { language: appPreferences.language.trim().slice(0, 40) }
          : {}),
        ...(['high', 'standard', 'data_saver'].includes(appPreferences.mediaQuality)
          ? { mediaQuality: appPreferences.mediaQuality }
          : {}),
        ...(typeof appPreferences.autoPlayVideos === 'boolean'
          ? { autoPlayVideos: appPreferences.autoPlayVideos }
          : {}),
        ...(typeof appPreferences.downloadOverWifiOnly === 'boolean'
          ? { downloadOverWifiOnly: appPreferences.downloadOverWifiOnly }
          : {}),
        ...(typeof appPreferences.openLinksInApp === 'boolean'
          ? { openLinksInApp: appPreferences.openLinksInApp }
          : {}),
        ...(typeof appPreferences.hapticsEnabled === 'boolean'
          ? { hapticsEnabled: appPreferences.hapticsEnabled }
          : {}),
        ...(typeof appPreferences.focusModeEnabled === 'boolean'
          ? { focusModeEnabled: appPreferences.focusModeEnabled }
          : {}),
        ...(typeof appPreferences.streaksEnabled === 'boolean'
          ? { streaksEnabled: appPreferences.streaksEnabled }
          : {}),
        ...(typeof appPreferences.mediaAutoDeleteDays === 'number' &&
        !Number.isNaN(appPreferences.mediaAutoDeleteDays)
          ? { mediaAutoDeleteDays: Math.max(0, Math.min(365, Math.floor(appPreferences.mediaAutoDeleteDays))) }
          : {}),
      };
    }

    if (companionSettings && typeof companionSettings === 'object') {
      user.companionSettings = {
        ...(user.companionSettings || {}),
        ...(typeof companionSettings.enabled === 'boolean'
          ? { enabled: companionSettings.enabled }
          : {}),
        ...(typeof companionSettings.quietHoursStart === 'string'
          ? { quietHoursStart: companionSettings.quietHoursStart.trim().slice(0, 10) }
          : {}),
        ...(typeof companionSettings.quietHoursEnd === 'string'
          ? { quietHoursEnd: companionSettings.quietHoursEnd.trim().slice(0, 10) }
          : {}),
      };
    }

    await user.save();

    sendSuccess(res, 'Preferences updated successfully', {
      phone: user.phone || '',
      recoveryEmail: user.recoveryEmail || '',
      securitySettings: user.securitySettings,
      appearanceSettings: user.appearanceSettings,
      appPreferences: user.appPreferences,
      companionSettings: user.companionSettings,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update preferences', 500);
  }
};

/**
 * GET /api/users/export-data
 * Returns a sanitized JSON export of the authenticated user's profile, habits, completions,
 * activity history, and preferences.
 */
export const exportMyData = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const [user, habits, completions, proofsCount, activityLogs] = await Promise.all([
      User.findById(userId).lean(),
      Habit.find({ user: userId }).sort({ createdAt: -1 }).lean(),
      HabitCompletion.find({ user: userId }).sort({ date: -1 }).limit(500).lean(),
      ProofSubmission.countDocuments({ user: userId }),
      ActivityLog.find({ user: userId }).sort({ occurredAt: -1 }).limit(250).lean(),
    ]);

    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const safeUser: Record<string, any> = { ...user };
    delete safeUser.password;
    delete safeUser.resetPasswordOtp;
    delete safeUser.resetPasswordToken;
    delete safeUser.emailVerificationOtp;

    const payload = {
      exportedAt: new Date().toISOString(),
      service: 'GoReflexa',
      profile: safeUser,
      habits,
      completions,
      proofSubmissionsCount: proofsCount,
      recentActivity: activityLogs,
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="goreflexa-data-export.json"');
    res.status(200).send(JSON.stringify(payload, null, 2));
  } catch (error: any) {
    sendError(res, error.message || 'Failed to export user data', 500);
  }
};

/**
 * DELETE /api/users/account
 * Permanently deactivates & anonymizes the account after strict password verification.
 */
export const deleteMyAccount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { password, confirmationText } = req.body;

    if (!password || confirmationText !== 'DELETE') {
      sendError(res, 'Password and typing DELETE are required to delete your account.', 400);
      return;
    }

    const user = await User.findById(userId).select('+password');
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const passwordOk = await user.comparePassword(String(password));
    if (!passwordOk) {
      sendError(res, 'Incorrect password. Account deletion cancelled.', 400);
      return;
    }

    const suffix = `${user._id.toString().slice(-6)}_${Date.now()}`;
    user.isActive = false;
    user.name = 'Deleted User';
    user.username = `deleted_${suffix}`.slice(0, 30);
    user.email = `deleted.${suffix}@deleted.goreflexa.local`;
    user.phone = '';
    user.recoveryEmail = '';
    user.avatar = '';
    user.coverImage = '';
    user.bio = '';
    user.tokenVersion = (typeof user.tokenVersion === 'number' ? user.tokenVersion : 0) + 1;

    await Promise.all([
      user.save(),
      PushSubscription.deleteMany({ user: userId }),
      Alarm.updateMany({ user: userId }, { $set: { isEnabled: false } }),
    ]);

    invalidateUserGraphCache([userId]);
    sendSuccess(res, 'Your GoReflexa account has been permanently deleted.');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete account', 500);
  }
};
