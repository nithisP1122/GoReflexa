import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { User, IUser } from '../models/User';
import { Follow } from '../models/Follow';
import { FriendRequest } from '../models/FriendRequest';
import { Post } from '../models/Post';
import { HabitCompletion } from '../models/HabitCompletion';
import { Habit } from '../models/Habit';
import { UserAchievement } from '../models/UserAchievement';
import { realtimeEngine } from '../utils/realtimeEngine';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { evaluateAccountActivation } from '../config/developerBypass';
import { uploadBufferToStorage } from '../utils/cloudStorage';
import { invalidateUserGraphCache } from '../utils/userGraphCache';
import { recalculateUserDayStreak } from '../services/streakService';
import { logUserActivity } from '../services/activityService';

// Helper to compute social stats (Instagram-style statistics: Posts, Followers, Following)
const getSocialStats = async (userId: mongoose.Types.ObjectId) => {
  const [
    followFollowers,
    followFollowing,
    friendFollowers,
    friendFollowing,
    postsCount,
    squadCount,
    squadmatesCount,
    habitsCompletedCount,
    totalHabitsCount,
  ] = await Promise.all([
    Follow.countDocuments({ following: userId }),
    Follow.countDocuments({ follower: userId }),
    FriendRequest.countDocuments({ receiver: userId, status: 'accepted' }),
    FriendRequest.countDocuments({ sender: userId, status: 'accepted' }),
    Post.countDocuments({ user: userId, isArchived: false, postType: { $ne: 'note' } }),
    FriendRequest.countDocuments({ receiver: userId, status: 'pending' }),
    FriendRequest.countDocuments({
      status: 'accepted',
      $or: [{ sender: userId }, { receiver: userId }],
    }),
    HabitCompletion.countDocuments({ user: userId }),
    Habit.countDocuments({ user: userId, isActive: true }),
  ]);

  const followersCount = Math.max(followFollowers, friendFollowers);
  const followingCount = Math.max(followFollowing, friendFollowing);

  return {
    followersCount,
    followingCount,
    postsCount,
    squadCount,
    squadmatesCount,
    friendsCount: squadmatesCount,
    habitsCompletedCount,
    totalHabitsCount,
  };
};

// GET /api/profile/me - Get full current user profile with social stats
export const getMyProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const user = await User.findById(userId);

    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const [stats, streakSummary] = await Promise.all([
      getSocialStats(userId),
      recalculateUserDayStreak(userId, { emitNotifications: false }),
    ]);
    const activation = evaluateAccountActivation(user);
    if (activation.isExpired && user.subscriptionStatus !== 'expired') {
      user.subscriptionStatus = 'expired';
      await User.findByIdAndUpdate(user._id, { $set: { subscriptionStatus: 'expired' } }).catch(() => {});
    }

    sendSuccess(res, 'Profile retrieved', {
      user: {
        _id: user._id,
        displayId: user.displayId,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        isEmailVerified: Boolean(user.isEmailVerified),
        timezone: user.timezone || 'Asia/Kolkata',
        avatar: user.avatar,
        coverImage: user.coverImage,
        headline: user.headline,
        location: user.location,
        dob: user.dob,
        gender: user.gender,
        avatarPreference: user.avatarPreference || '',
        companionSettings: user.companionSettings || { enabled: true },
        bio: user.bio,
        aboutMe: user.aboutMe || {},
        education: user.education || [],
        professional: user.professional || {},
        personalInterests: user.personalInterests || {},
        goalsPersonality: user.goalsPersonality || {},
        privacySettings: user.privacySettings || {},
        xp: user.xp,
        level: user.level,
        honorPoints: user.honorPoints,
        hpPoints: user.hpPoints ?? user.honorPoints ?? 0,
        currentDayStreak: streakSummary.currentStreak,
        longestDayStreak: streakSummary.longestStreak,
        accountStatus: activation.accountStatus,
        isActivated: activation.isActivated,
        subscriptionStatus: activation.effectiveSubscriptionStatus,
        subscriptionEndDate: user.subscriptionEndDate || null,
        isSubscriptionActive: activation.isActivated,
        createdAt: user.createdAt,
      },
      stats,
      streakSummary,
      isOnline: true,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching profile', 500);
  }
};

// GET /api/profile/:username - Get public/social profile of another user
export const getUserProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const identifier = req.params.username as string;
    const viewerId = req.user!._id;

    let targetUser: IUser | null = null;
    if (mongoose.Types.ObjectId.isValid(identifier)) {
      targetUser = await User.findById(identifier);
    }
    if (!targetUser) {
      targetUser = await User.findOne({ username: identifier.toLowerCase() });
    }

    if (!targetUser || !targetUser.isActive) {
      sendError(res, 'User profile not found or inactive', 404);
      return;
    }

    const targetUserId = targetUser._id;
    const isSelf = viewerId.toString() === targetUserId.toString();

    // Check if either blocked the other
    const isTargetBlockedByViewer = (req.user?.privacySettings?.blockedUsers || []).some(
      (id) => id.toString() === targetUserId.toString()
    );
    const isViewerBlockedByTarget = (targetUser.privacySettings?.blockedUsers || []).some(
      (id) => id.toString() === viewerId.toString()
    );

    if (isViewerBlockedByTarget) {
      sendError(res, 'You cannot view this profile', 403);
      return;
    }

    // Relationships
    let isFollowing = false;
    let isFollower = false;
    let friendshipStatus: 'none' | 'pending_sent' | 'pending_received' | 'friends' = 'none';
    let pendingRequestId: string | null = null;

    if (!isSelf) {
      const [followingDoc, followerDoc, friendReq] = await Promise.all([
        Follow.findOne({ follower: viewerId, following: targetUserId }),
        Follow.findOne({ follower: targetUserId, following: viewerId }),
        FriendRequest.findOne({
          $or: [
            { sender: viewerId, receiver: targetUserId },
            { sender: targetUserId, receiver: viewerId },
          ],
        }),
      ]);

      isFollowing = !!followingDoc;
      isFollower = !!followerDoc;

      if (friendReq) {
        if (friendReq.status === 'accepted') {
          friendshipStatus = 'friends';
        } else if (friendReq.status === 'pending') {
          pendingRequestId = friendReq._id.toString();
          friendshipStatus =
            friendReq.sender.toString() === viewerId.toString() ? 'pending_sent' : 'pending_received';
        }
      }
    }

    // Strict messaging permission: ONLY accepted friends can message (and neither blocked)
    const canMessage = !isSelf && !isTargetBlockedByViewer && friendshipStatus === 'friends';

    // Target account must have a backend-verified Activated status to accept new friend requests
    const targetActivation = evaluateAccountActivation(targetUser);
    const canSendFriendRequest =
      !isSelf &&
      friendshipStatus === 'none' &&
      !isTargetBlockedByViewer &&
      targetActivation.isActivated;

    // Visibility evaluation respects user privacy settings while keeping strangers friends-only by default
    const profVis = targetUser.privacySettings?.profileVisibility || 'friends';
    const actVis = targetUser.privacySettings?.activityVisibility || 'friends';
    const isRestricted =
      !isSelf &&
      (profVis === 'private' || (friendshipStatus !== 'friends' && profVis !== 'everyone'));

    if (isRestricted) {
      sendSuccess(res, 'Profile retrieved (restricted to friends)', {
        profile: {
          _id: targetUser._id,
          name: targetUser.name,
          username: targetUser.username,
          avatar: targetUser.avatar,
          isPublicProfile: false,
          isPrivateProfile: true,
          isLocked: true,
          bio: '',
          relationship: {
            isSelf: false,
            isFollowing,
            isFollower,
            friendshipStatus,
            pendingRequestId,
            canMessage: false,
            canSendFriendRequest,
            isBlocked: isTargetBlockedByViewer,
          },
          stats: {
            postsCount: 0,
            habitsCompletedCount: 0,
            totalHabitsCount: 0,
          },
          isOnline: false,
        },
      });
      return;
    }

    const rawStats = await getSocialStats(targetUserId);
    // Return stats: For own profile return full stats.
    // For accepted friends: hide followers/following counts.
    const stats = isSelf
      ? rawStats
      : {
          postsCount: rawStats.postsCount,
          habitsCompletedCount: rawStats.habitsCompletedCount,
          totalHabitsCount: rawStats.totalHabitsCount,
        };

    // Online status: check real-time connection or recent activity within 5 minutes (respects showOnlineStatus)
    const showOnlineAllowed = isSelf || targetUser.privacySettings?.showOnlineStatus !== false;
    const isConnectedNow = showOnlineAllowed && realtimeEngine.isUserOnline(targetUserId.toString());
    const isRecentlyActive =
      showOnlineAllowed &&
      targetUser.lastActiveAt &&
      new Date().getTime() - new Date(targetUser.lastActiveAt).getTime() < 5 * 60 * 1000;
    const isOnline = isConnectedNow || !!isRecentlyActive;

    const activityAllowed =
      isSelf || (actVis !== 'private' && (friendshipStatus === 'friends' || actVis === 'everyone'));

    const visibleSections = targetUser.privacySettings?.visibleSections || {
      about: true,
      education: true,
      interests: true,
      achievements: true,
      habits: true,
      squad: true,
    };

    const profileData: any = {
      _id: targetUser._id,
      ...(isSelf ? { displayId: targetUser.displayId } : {}),
      name: targetUser.name,
      username: targetUser.username,
      avatar: targetUser.avatar,
      coverImage: targetUser.coverImage,
      headline: targetUser.headline,
      location: targetUser.location,
      createdAt: targetUser.createdAt,
      xp: targetUser.xp,
      level: targetUser.level,
      honorPoints: targetUser.honorPoints,
      hpPoints: targetUser.hpPoints ?? targetUser.honorPoints ?? 0,
      isPublicProfile: profVis === 'everyone',
      isPrivateProfile: profVis !== 'everyone',
      isLocked: false,
      relationship: {
        isSelf,
        isFollowing,
        isFollower,
        friendshipStatus,
        pendingRequestId,
        canMessage,
        canSendFriendRequest,
        isBlocked: isTargetBlockedByViewer,
      },
      stats: activityAllowed
        ? stats
        : {
            ...stats,
            habitsCompletedCount: 0,
            totalHabitsCount: 0,
          },
      isOnline,
    };

    profileData.bio = targetUser.bio || '';
    profileData.gender = targetUser.gender || '';
    profileData.dob = targetUser.dob || null;

    if (isSelf || visibleSections.about) {
      profileData.aboutMe = targetUser.aboutMe || {};
    }
    if (isSelf || visibleSections.education) {
      profileData.education = targetUser.education || [];
    }
    if (isSelf || visibleSections.interests) {
      profileData.personalInterests = targetUser.personalInterests || {};
    }
    if (isSelf || visibleSections.about) {
      profileData.professional = targetUser.professional || {};
      profileData.goalsPersonality = targetUser.goalsPersonality || {};
    }
    // Achievements feature safely retired from active user profile
    if (isSelf || visibleSections.habits) {
      const habits = await Habit.find({ user: targetUserId, isActive: true })
        .select('title category frequency streak currentStreak longestStreak icon color')
        .limit(10);
      profileData.habits = habits;
    }

    sendSuccess(res, 'Profile retrieved', { profile: profileData });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching user profile', 500);
  }
};

// GET /api/profile/check-username?username=... - Check username format & availability
export const checkUsernameAvailability = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const raw = typeof req.query.username === 'string' ? req.query.username : '';
    const cleanUsername = raw.toLowerCase().trim();

    if (!cleanUsername) {
      sendSuccess(res, 'Username checked', {
        available: false,
        normalized: '',
        reason: 'Username is required',
      });
      return;
    }

    if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
      sendSuccess(res, 'Username checked', {
        available: false,
        normalized: cleanUsername,
        reason: 'Username must be 3-30 characters (letters, numbers, underscores)',
      });
      return;
    }

    const currentUser = await User.findById(userId).select('username');
    if (currentUser && currentUser.username.toLowerCase() === cleanUsername) {
      sendSuccess(res, 'Username checked', {
        available: true,
        isCurrent: true,
        normalized: cleanUsername,
      });
      return;
    }

    const existing = await User.findOne({ username: cleanUsername }).select('_id');
    sendSuccess(res, 'Username checked', {
      available: !existing,
      isCurrent: false,
      normalized: cleanUsername,
      reason: existing ? 'Username is already taken' : undefined,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error checking username', 500);
  }
};

// PUT /api/profile - Update current user profile
export const updateProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const {
      name,
      username,
      headline,
      location,
      dob,
      gender,
      avatarPreference,
      companionSettings,
      bio,
      aboutMe,
      education,
      professional,
      personalInterests,
      goalsPersonality,
    } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const prevUsername = user.username;
    const prevBio = user.bio || '';

    // If username is changing, ensure uniqueness
    if (username && username.toLowerCase() !== user.username.toLowerCase()) {
      const cleanUsername = username.toLowerCase().trim();
      if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
        sendError(res, 'Username must be 3-30 characters (letters, numbers, underscores)', 400);
        return;
      }
      const existing = await User.findOne({ username: cleanUsername });
      if (existing) {
        sendError(res, 'Username is already taken', 400);
        return;
      }
      user.username = cleanUsername;
    }

    if (name !== undefined) user.name = name.trim();
    if (headline !== undefined) user.headline = headline.trim();
    if (location !== undefined) user.location = location.trim();
    if (dob !== undefined) user.dob = dob ? new Date(dob) : null;
    if (gender !== undefined) user.gender = gender;
    if (avatarPreference !== undefined) {
      if (['girl', 'boy', ''].includes(avatarPreference)) {
        user.avatarPreference = avatarPreference;
      }
    }
    if (companionSettings !== undefined) {
      user.companionSettings = {
        enabled: companionSettings.enabled !== undefined ? !!companionSettings.enabled : (user.companionSettings?.enabled ?? true),
        quietHoursStart: companionSettings.quietHoursStart !== undefined ? companionSettings.quietHoursStart : (user.companionSettings?.quietHoursStart || ''),
        quietHoursEnd: companionSettings.quietHoursEnd !== undefined ? companionSettings.quietHoursEnd : (user.companionSettings?.quietHoursEnd || ''),
      };
    }
    if (bio !== undefined) user.bio = bio.trim();

    if (aboutMe !== undefined) {
      user.aboutMe = {
        whoIAm: aboutMe.whoIAm !== undefined ? aboutMe.whoIAm : (user.aboutMe?.whoIAm || ''),
        bio: aboutMe.bio !== undefined ? aboutMe.bio : (user.aboutMe?.bio || user.bio || ''),
        personality: aboutMe.personality !== undefined ? aboutMe.personality : (user.aboutMe?.personality || ''),
        strengths: aboutMe.strengths !== undefined ? aboutMe.strengths : (user.aboutMe?.strengths || ''),
        goals: aboutMe.goals !== undefined ? aboutMe.goals : (user.aboutMe?.goals || ''),
        dreams: aboutMe.dreams !== undefined ? aboutMe.dreams : (user.aboutMe?.dreams || ''),
        values: aboutMe.values !== undefined ? aboutMe.values : (user.aboutMe?.values || ''),
        interests: aboutMe.interests !== undefined ? aboutMe.interests : (user.aboutMe?.interests || ''),
        languages: Array.isArray(aboutMe.languages) ? aboutMe.languages : (user.aboutMe?.languages || []),
      };
      if (aboutMe.whoIAm && !user.bio) {
        user.bio = aboutMe.whoIAm;
      }
    }

    if (education !== undefined && Array.isArray(education)) {
      user.education = education.map((edu: any) => ({
        _id: edu._id || new mongoose.Types.ObjectId().toString(),
        institutionName: edu.institutionName || edu.college || edu.school || '',
        institutionType: edu.institutionType || '',
        school: edu.school || edu.institutionName || '',
        college: edu.college || edu.institutionName || '',
        degree: edu.degree || '',
        major: edu.major || edu.department || '',
        department: edu.department || edu.major || '',
        startYear: edu.startYear ? Number(edu.startYear) : undefined,
        graduationYear: edu.graduationYear || edu.endYear ? Number(edu.graduationYear || edu.endYear) : undefined,
        endYear: edu.endYear || edu.graduationYear ? Number(edu.endYear || edu.graduationYear) : undefined,
        description: edu.description || '',
        isCurrentlyStudying: !!edu.isCurrentlyStudying,
      }));
    }

    if (professional !== undefined) {
      user.professional = {
        jobTitle: professional.jobTitle || '',
        company: professional.company || '',
        industry: professional.industry || '',
        experienceYears: professional.experienceYears ? Number(professional.experienceYears) : undefined,
        skills: Array.isArray(professional.skills) ? professional.skills : [],
        careerInterests: professional.careerInterests || '',
        achievements: professional.achievements || '',
        portfolioUrl: professional.portfolioUrl || '',
        linkedinUrl: professional.linkedinUrl || '',
      };
    }

    if (personalInterests !== undefined) {
      user.personalInterests = {
        food: personalInterests.food !== undefined ? personalInterests.food : (user.personalInterests?.food || ''),
        colour: personalInterests.colour !== undefined ? personalInterests.colour : (user.personalInterests?.colour || ''),
        music: personalInterests.music !== undefined ? personalInterests.music : (user.personalInterests?.music || ''),
        movie: personalInterests.movie !== undefined ? personalInterests.movie : (user.personalInterests?.movie || ''),
        book: personalInterests.book !== undefined ? personalInterests.book : (user.personalInterests?.book || ''),
        sport: personalInterests.sport !== undefined ? personalInterests.sport : (user.personalInterests?.sport || ''),
        destination: personalInterests.destination || personalInterests.travel || user.personalInterests?.destination || '',
        travel: personalInterests.travel || personalInterests.destination || user.personalInterests?.travel || '',
        hobby: personalInterests.hobby !== undefined ? personalInterests.hobby : (user.personalInterests?.hobby || ''),
        game: personalInterests.game !== undefined ? personalInterests.game : (user.personalInterests?.game || ''),
        inspiration: personalInterests.inspiration !== undefined ? personalInterests.inspiration : (user.personalInterests?.inspiration || ''),
        quote: personalInterests.quote !== undefined ? personalInterests.quote : (user.personalInterests?.quote || ''),
        weekendActivities: personalInterests.weekendActivities !== undefined ? personalInterests.weekendActivities : (user.personalInterests?.weekendActivities || ''),
        thingsILove: personalInterests.thingsILove !== undefined ? personalInterests.thingsILove : (user.personalInterests?.thingsILove || ''),
        thingsToLearn: personalInterests.thingsToLearn !== undefined ? personalInterests.thingsToLearn : (user.personalInterests?.thingsToLearn || ''),
        customInterests: Array.isArray(personalInterests.customInterests)
          ? personalInterests.customInterests
          : (user.personalInterests?.customInterests || []),
      };
    }

    if (goalsPersonality !== undefined) {
      user.goalsPersonality = {
        shortTermGoals: goalsPersonality.shortTermGoals || '',
        longTermGoals: goalsPersonality.longTermGoals || '',
        biggestDream: goalsPersonality.biggestDream || '',
        personalityType: goalsPersonality.personalityType || '',
        motivation: goalsPersonality.motivation || '',
        dailyRoutine: goalsPersonality.dailyRoutine || '',
        habitsBuilding: goalsPersonality.habitsBuilding || '',
      };
    }

    // Enforce private/friends-only profile privacy (Public profiles are disabled)
    if (!user.privacySettings) {
      user.privacySettings = {
        isPublicProfile: false,
        isPrivateProfile: true,
        whoCanMessage: 'friends',
      };
    } else {
      user.privacySettings.isPublicProfile = false;
      user.privacySettings.isPrivateProfile = true;
      user.privacySettings.whoCanMessage = 'friends';
    }

    await user.save();

    const accountAction =
      username && username.toLowerCase().trim() !== prevUsername.toLowerCase()
        ? {
            actionType: 'username_updated',
            title: 'Username updated',
            description: `Changed username to @${user.username}.`,
          }
        : bio !== undefined && bio.trim() !== prevBio
        ? {
            actionType: 'bio_updated',
            title: 'Profile updated',
            description: 'You updated your bio.',
          }
        : {
            actionType: 'profile_updated',
            title: 'Profile updated',
            description: 'You updated your profile details.',
          };

    logUserActivity({
      userId,
      category: 'account',
      actionType: accountAction.actionType,
      title: accountAction.title,
      description: accountAction.description,
      url: '/profile',
      timezone: user.timezone || 'Asia/Kolkata',
    }).catch(() => {});

    sendSuccess(res, 'Profile updated successfully', {
      user: {
        _id: user._id,
        displayId: user.displayId,
        name: user.name,
        username: user.username,
        headline: user.headline,
        location: user.location,
        avatar: user.avatar,
        coverImage: user.coverImage,
        dob: user.dob,
        gender: user.gender,
        avatarPreference: user.avatarPreference || '',
        companionSettings: user.companionSettings || { enabled: true },
        bio: user.bio,
        aboutMe: user.aboutMe,
        education: user.education,
        professional: user.professional,
        personalInterests: user.personalInterests,
        goalsPersonality: user.goalsPersonality,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error updating profile', 500);
  }
};

// PUT /api/profile/about - Update about info directly
export const updateAbout = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { whoIAm, bio, personality, strengths, goals, dreams, values, interests, languages } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (!user.aboutMe) {
      user.aboutMe = {};
    }

    if (whoIAm !== undefined) user.aboutMe.whoIAm = whoIAm;
    if (bio !== undefined) {
      user.aboutMe.bio = bio;
      user.bio = bio;
    } else if (whoIAm !== undefined && !user.bio) {
      user.bio = whoIAm;
    }
    if (personality !== undefined) user.aboutMe.personality = personality;
    if (strengths !== undefined) user.aboutMe.strengths = strengths;
    if (goals !== undefined) user.aboutMe.goals = goals;
    if (dreams !== undefined) user.aboutMe.dreams = dreams;
    if (values !== undefined) user.aboutMe.values = values;
    if (interests !== undefined) user.aboutMe.interests = interests;
    if (languages !== undefined) user.aboutMe.languages = Array.isArray(languages) ? languages : [];

    await user.save();

    sendSuccess(res, 'About information updated successfully', {
      aboutMe: user.aboutMe,
      bio: user.bio,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update about info', 500);
  }
};

// POST /api/profile/education - Add a new education record
export const addEducation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const {
      institutionName,
      institutionType,
      degree,
      major,
      department,
      startYear,
      endYear,
      graduationYear,
      isCurrentlyStudying,
      description,
    } = req.body;

    if (!institutionName && !req.body.school && !req.body.college) {
      sendError(res, 'Institution name is required', 400);
      return;
    }

    const user = await User.findById(userId);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const cleanInst = (institutionName || req.body.college || req.body.school || '').trim();
    const cleanMajor = (major || department || '').trim();

    const newEdu: any = {
      _id: new mongoose.Types.ObjectId(),
      institutionName: cleanInst,
      institutionType: institutionType || 'College',
      school: cleanInst,
      college: cleanInst,
      degree: (degree || '').trim(),
      major: cleanMajor,
      department: cleanMajor,
      startYear: startYear ? Number(startYear) : undefined,
      endYear: endYear ? Number(endYear) : (graduationYear ? Number(graduationYear) : undefined),
      graduationYear: endYear ? Number(endYear) : (graduationYear ? Number(graduationYear) : undefined),
      isCurrentlyStudying: !!isCurrentlyStudying,
      description: (description || '').trim(),
    };

    if (!user.education) user.education = [];
    user.education.push(newEdu);
    await user.save();

    sendSuccess(res, 'Education record added successfully', {
      education: user.education,
      newRecord: newEdu,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to add education record', 500);
  }
};

// PUT /api/profile/education/:eduId - Update an education record
export const updateEducation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { eduId } = req.params;
    const updateData = req.body;

    const user = await User.findById(userId);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (!user.education) user.education = [];

    const itemIndex = user.education.findIndex(
      (e: any) => e._id?.toString() === eduId || e.id?.toString() === eduId
    );

    if (itemIndex === -1) {
      sendError(res, 'Education record not found', 404);
      return;
    }

    const item = user.education[itemIndex];
    if (updateData.institutionName !== undefined || updateData.college !== undefined || updateData.school !== undefined) {
      const name = updateData.institutionName || updateData.college || updateData.school || '';
      item.institutionName = name;
      item.college = name;
      item.school = name;
    }
    if (updateData.institutionType !== undefined) item.institutionType = updateData.institutionType;
    if (updateData.degree !== undefined) item.degree = updateData.degree;
    if (updateData.major !== undefined || updateData.department !== undefined) {
      const maj = updateData.major || updateData.department || '';
      item.major = maj;
      item.department = maj;
    }
    if (updateData.startYear !== undefined) item.startYear = updateData.startYear ? Number(updateData.startYear) : undefined;
    if (updateData.endYear !== undefined || updateData.graduationYear !== undefined) {
      const yr = updateData.endYear || updateData.graduationYear;
      item.endYear = yr ? Number(yr) : undefined;
      item.graduationYear = yr ? Number(yr) : undefined;
    }
    if (updateData.isCurrentlyStudying !== undefined) item.isCurrentlyStudying = !!updateData.isCurrentlyStudying;
    if (updateData.description !== undefined) item.description = updateData.description;

    user.education[itemIndex] = item;
    await user.save();

    sendSuccess(res, 'Education record updated successfully', {
      education: user.education,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update education record', 500);
  }
};

// DELETE /api/profile/education/:eduId - Delete an education record
export const deleteEducation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const { eduId } = req.params;

    const user = await User.findById(userId);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (!user.education) user.education = [];

    const initialLength = user.education.length;
    user.education = user.education.filter(
      (e: any) => e._id?.toString() !== eduId && e.id?.toString() !== eduId
    );

    if (user.education.length === initialLength) {
      sendError(res, 'Education record not found', 404);
      return;
    }

    await user.save();

    sendSuccess(res, 'Education record deleted successfully', {
      education: user.education,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete education record', 500);
  }
};

// PUT /api/profile/interests - Update personal interests
export const updateInterests = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const incoming = req.body;

    const user = await User.findById(userId);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (!user.personalInterests) {
      user.personalInterests = {};
    }

    if (incoming.food !== undefined) user.personalInterests.food = incoming.food;
    if (incoming.colour !== undefined) user.personalInterests.colour = incoming.colour;
    if (incoming.music !== undefined) user.personalInterests.music = incoming.music;
    if (incoming.movie !== undefined) user.personalInterests.movie = incoming.movie;
    if (incoming.book !== undefined) user.personalInterests.book = incoming.book;
    if (incoming.sport !== undefined) user.personalInterests.sport = incoming.sport;
    if (incoming.destination !== undefined || incoming.travel !== undefined) {
      const dest = incoming.destination || incoming.travel || '';
      user.personalInterests.destination = dest;
      user.personalInterests.travel = dest;
    }
    if (incoming.hobby !== undefined) user.personalInterests.hobby = incoming.hobby;
    if (incoming.game !== undefined) user.personalInterests.game = incoming.game;
    if (incoming.inspiration !== undefined) user.personalInterests.inspiration = incoming.inspiration;
    if (incoming.quote !== undefined) user.personalInterests.quote = incoming.quote;
    if (incoming.weekendActivities !== undefined) user.personalInterests.weekendActivities = incoming.weekendActivities;
    if (incoming.thingsILove !== undefined) user.personalInterests.thingsILove = incoming.thingsILove;
    if (incoming.thingsToLearn !== undefined) user.personalInterests.thingsToLearn = incoming.thingsToLearn;
    if (incoming.customInterests !== undefined) {
      user.personalInterests.customInterests = Array.isArray(incoming.customInterests)
        ? incoming.customInterests
        : [];
    }

    await user.save();

    sendSuccess(res, 'Interests updated successfully', {
      personalInterests: user.personalInterests,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update interests', 500);
  }
};

// PUT /api/profile/privacy - Update privacy settings
export const updatePrivacySettings = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user!._id;
    const {
      isPrivateProfile,
      profileVisibility,
      activityVisibility,
      showOnlineStatus,
      readReceipts,
      dataUsageConsent,
      visibleSections,
      whoCanMessage,
      whoCanSendFriendRequests,
    } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (!user.privacySettings) {
      user.privacySettings = {
        isPublicProfile: false,
        isPrivateProfile: true,
        profileVisibility: 'friends',
        activityVisibility: 'friends',
        showOnlineStatus: true,
        readReceipts: true,
        dataUsageConsent: {
          analytics: true,
          personalizedSuggestions: true,
          crashDiagnostics: true,
        },
        visibleSections: {
          about: true,
          education: true,
          interests: true,
          achievements: true,
          habits: true,
          squad: true,
        },
        whoCanMessage: 'friends',
        whoCanSendFriendRequests: 'everyone',
        blockedUsers: [],
      };
    }

    if (profileVisibility === 'everyone' || profileVisibility === 'friends' || profileVisibility === 'private') {
      user.privacySettings.profileVisibility = profileVisibility;
      user.privacySettings.isPrivateProfile = profileVisibility !== 'everyone';
      user.privacySettings.isPublicProfile = profileVisibility === 'everyone';
    } else if (typeof isPrivateProfile === 'boolean') {
      user.privacySettings.isPrivateProfile = true;
      user.privacySettings.isPublicProfile = false;
    }

    if (activityVisibility === 'everyone' || activityVisibility === 'friends' || activityVisibility === 'private') {
      user.privacySettings.activityVisibility = activityVisibility;
    }
    if (typeof showOnlineStatus === 'boolean') {
      user.privacySettings.showOnlineStatus = showOnlineStatus;
    }
    if (typeof readReceipts === 'boolean') {
      user.privacySettings.readReceipts = readReceipts;
    }
    if (dataUsageConsent && typeof dataUsageConsent === 'object') {
      user.privacySettings.dataUsageConsent = {
        ...(user.privacySettings.dataUsageConsent || {}),
        ...(typeof dataUsageConsent.analytics === 'boolean' ? { analytics: dataUsageConsent.analytics } : {}),
        ...(typeof dataUsageConsent.personalizedSuggestions === 'boolean'
          ? { personalizedSuggestions: dataUsageConsent.personalizedSuggestions }
          : {}),
        ...(typeof dataUsageConsent.crashDiagnostics === 'boolean'
          ? { crashDiagnostics: dataUsageConsent.crashDiagnostics }
          : {}),
      };
    }

    user.privacySettings.whoCanMessage = 'friends';

    if (visibleSections) {
      user.privacySettings.visibleSections = {
        ...user.privacySettings.visibleSections,
        ...visibleSections,
      };
    }
    if (whoCanSendFriendRequests) {
      user.privacySettings.whoCanSendFriendRequests = whoCanSendFriendRequests;
    }

    await user.save();

    sendSuccess(res, 'Privacy settings updated successfully', {
      privacySettings: user.privacySettings,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error updating privacy settings', 500);
  }
};

// GET /api/profile/blocked-users - Retrieve user's blocked users list
export const getBlockedUsers = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const me = await User.findById(req.user!._id)
      .select('privacySettings.blockedUsers')
      .populate('privacySettings.blockedUsers', '_id name username avatar')
      .lean();
    const blockedUsers = (me?.privacySettings?.blockedUsers || []).filter(Boolean);
    sendSuccess(res, 'Blocked users retrieved', { blockedUsers });
  } catch (error: any) {
    sendError(res, error.message || 'Error fetching blocked users', 500);
  }
};

// POST /api/profile/upload-avatar - Upload avatar picture
export const uploadAvatar = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      sendError(res, 'Please provide an image file', 400);
      return;
    }

    const uploadRes = await uploadBufferToStorage(req.file.buffer, {
      folder: 'profiles',
      filename: req.file.originalname,
      mimetype: req.file.mimetype,
    });
    const avatarUrl = uploadRes.url;

    await User.findByIdAndUpdate(
      req.user!._id,
      { $set: { avatar: avatarUrl } },
      { new: true }
    );

    logUserActivity({
      userId: req.user!._id,
      category: 'account',
      actionType: 'avatar_updated',
      title: 'Profile picture changed',
      description: 'You updated your profile photo.',
      url: '/profile',
      timezone: req.user?.timezone || 'Asia/Kolkata',
    }).catch(() => {});

    sendSuccess(res, 'Profile picture updated successfully', {
      avatar: avatarUrl,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error uploading profile picture', 500);
  }
};

// POST /api/profile/upload-cover - Upload cover/banner image
export const uploadCoverImage = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      sendError(res, 'Please provide an image file', 400);
      return;
    }

    const uploadRes = await uploadBufferToStorage(req.file.buffer, {
      folder: 'covers',
      filename: req.file.originalname,
      mimetype: req.file.mimetype,
    });
    const coverUrl = uploadRes.url;

    await User.findByIdAndUpdate(
      req.user!._id,
      { $set: { coverImage: coverUrl } },
      { new: true }
    );

    logUserActivity({
      userId: req.user!._id,
      category: 'account',
      actionType: 'cover_updated',
      title: 'Cover photo updated',
      description: 'You updated your profile cover banner.',
      url: '/profile',
      timezone: req.user?.timezone || 'Asia/Kolkata',
    }).catch(() => {});

    sendSuccess(res, 'Cover banner updated successfully', {
      coverImage: coverUrl,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error uploading cover banner', 500);
  }
};

// POST /api/profile/block/:userId - Block a user
export const blockUser = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const targetUserId = req.params.userId as string;
    const currentUserId = req.user!._id;

    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      sendError(res, 'Invalid user ID', 400);
      return;
    }

    if (currentUserId.toString() === targetUserId) {
      sendError(res, 'You cannot block yourself', 400);
      return;
    }

    // Add to blockedUsers list
    await User.findByIdAndUpdate(currentUserId, {
      $addToSet: { 'privacySettings.blockedUsers': new mongoose.Types.ObjectId(targetUserId) },
    });

    // Remove any follow relationships in both directions
    await Follow.deleteMany({
      $or: [
        { follower: currentUserId, following: targetUserId },
        { follower: targetUserId, following: currentUserId },
      ],
    });

    // Remove any friend requests
    await FriendRequest.deleteMany({
      $or: [
        { sender: currentUserId, receiver: targetUserId },
        { sender: targetUserId, receiver: currentUserId },
      ],
    });

    invalidateUserGraphCache([currentUserId, targetUserId]);

    sendSuccess(res, 'User blocked successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Error blocking user', 500);
  }
};

// DELETE /api/profile/block/:userId - Unblock a user
export const unblockUser = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const targetUserId = req.params.userId as string;
    const currentUserId = req.user!._id;

    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      sendError(res, 'Invalid user ID', 400);
      return;
    }

    await User.findByIdAndUpdate(currentUserId, {
      $pull: { 'privacySettings.blockedUsers': new mongoose.Types.ObjectId(targetUserId) },
    });

    invalidateUserGraphCache([currentUserId, targetUserId]);

    sendSuccess(res, 'User unblocked successfully');
  } catch (error: any) {
    sendError(res, error.message || 'Error unblocking user', 500);
  }
};
