export interface User {
  id: string;
  displayId?: string;
  name: string;
  username: string;
  email: string;
  role: 'user' | 'admin' | 'developer' | 'super_admin';
  avatar?: string;
  gender?: string;
  avatarPreference?: 'girl' | 'boy' | '';
  companionSettings?: {
    enabled?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
  };
  bio?: string;
  xp: number;
  level: number;
  honorPoints: number;
  hpPoints?: number;
  accountStatus?: 'activated' | 'deactivated';
  isActivated?: boolean;
  isSubscriptionActive?: boolean;
  subscriptionStatus?: 'unpaid' | 'active' | 'expired';
  subscriptionPlan?: string;
  subscriptionPrice?: number;
  subscriptionCurrency?: string;
  subscriptionStartDate?: string | Date | null;
  subscriptionEndDate?: string | Date | null;
  introductoryOfferUsed?: boolean;
  introductoryEndDate?: string | Date | null;
  nextBillingAmount?: number;
  nextBillingDate?: string | Date | null;
  autoRenewalConsent?: boolean;
  renewalMethod?: 'manual' | 'auto';
  createdAt?: string;
}

export type FrequencyType = 'daily' | 'weekly' | 'monthly' | 'one_day';
export type HabitLifecycleStatus = 'active' | 'completed' | 'expired';
export type ProofType = 'photo' | 'note' | 'video';
export type ReviewStatus = 'pending' | 'approved' | 'rejected';
export type HabitOccurrenceStatus =
  | 'upcoming'
  | 'open'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'locked';

export interface HabitSchedule {
  frequency: FrequencyType;
  daysOfWeek: string[];
  monthlyDates: number[];
  startTime: string;
  endTime: string;
  startDate?: string | Date;
  endDate?: string | Date | null;
  scheduledDate?: string | null;
}

export interface ProofSubmission {
  _id: string;
  user: string | User;
  habit: string | Habit;
  occurrenceDate?: string;
  proofType: ProofType;
  mediaUrl?: string;
  note?: string;
  status?: ReviewStatus;
  rejectionReason?: string;
  createdAt: string;
}

export interface HabitCompletion {
  _id: string;
  habit: string | Habit;
  date: string;
  completedAt: string;
  xpAwarded: number;
  proof?: ProofSubmission;
}

export interface Habit {
  _id: string;
  name: string;
  description?: string;
  category: string;
  schedule: HabitSchedule;
  currentStreak: number;
  longestStreak: number;
  totalCompletions: number;
  lifecycleStatus?: HabitLifecycleStatus;
  expiredAt?: string | null;
  completedAt?: string | null;
  isActive?: boolean;
  status?: string;
  isCompletedToday?: boolean;
  todayCompletion?: HabitCompletion | null;
  todaySubmission?: ProofSubmission | null;
  occurrenceStatus?: HabitOccurrenceStatus;
  canSubmitProof?: boolean;
  proofWindowMessage?: string;
  badgeText?: string;
  badgeVariant?: 'slate' | 'emerald' | 'amber' | 'rose' | 'forest' | 'sage' | 'gray';
  windowHours?: string;
  isMonthly?: boolean;
  isWeekly?: boolean;
  isFocusDay?: boolean;
  focusDateLabel?: string;
  nextFocusDate?: string;
  nextFocusDayNum?: number;
  nextFocusMonth?: string;
  nextFocusDayName?: string;
  weeklyDays?: string[];
  createdAt: string;
}

export interface Achievement {
  _id: string;
  key: string;
  title: string;
  description: string;
  icon: string;
  category: 'streak' | 'habits' | 'proofs' | 'level' | 'special';
  criteriaType: string;
  targetValue: number;
  xpReward: number;
  isEarned?: boolean;
  earnedAt?: string | null;
  currentProgress?: number;
  progressPercentage?: number;
}

export interface Reward {
  _id: string;
  title: string;
  description: string;
  costXP: number;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  category: 'badge' | 'perk' | 'theme' | 'title';
  isActive: boolean;
}

export type NotificationType =
  | 'habit'
  | 'achievement'
  | 'level_up'
  | 'reward'
  | 'system'
  | 'social'
  | 'message'
  | 'incoming_call'
  | 'missed_call'
  | 'rejected_call'
  | 'voice_call'
  | 'video_call'
  | 'like'
  | 'comment'
  | 'follow'
  | 'follow_request'
  | 'friend_request'
  | 'friend_accepted'
  | 'huddle_invite'
  | 'proof_submitted'
  | 'proof_approved'
  | 'proof_rejected'
  | 'alarm'
  | 'story_reaction'
  | 'community'
  | 'goal';

export interface NotificationItem {
  _id: string;
  user?: string;
  sender?: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  } | null;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  metadata?: any;
  url?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface EducationItem {
  _id?: string;
  institutionName?: string;
  institutionType?: 'School' | 'College' | 'University' | string;
  school?: string;
  college?: string;
  degree?: string;
  major?: string;
  department?: string;
  startYear?: number;
  graduationYear?: number;
  endYear?: number;
  description?: string;
  isCurrentlyStudying?: boolean;
}

export interface AboutMe {
  whoIAm?: string;
  bio?: string;
  personality?: string;
  strengths?: string;
  goals?: string;
  dreams?: string;
  values?: string;
  interests?: string;
  languages?: string[];
}

export interface Professional {
  jobTitle?: string;
  company?: string;
  industry?: string;
  experienceYears?: number;
  skills?: string[];
  careerInterests?: string;
  achievements?: string;
  portfolioUrl?: string;
  linkedinUrl?: string;
}

export interface PersonalInterests {
  food?: string;
  colour?: string;
  music?: string;
  movie?: string;
  book?: string;
  sport?: string;
  destination?: string;
  travel?: string;
  hobby?: string;
  game?: string;
  inspiration?: string;
  quote?: string;
  weekendActivities?: string;
  thingsILove?: string;
  thingsToLearn?: string;
  customInterests?: string[];
}

export interface GoalsPersonality {
  shortTermGoals?: string;
  longTermGoals?: string;
  biggestDream?: string;
  personalityType?: string;
  motivation?: string;
  dailyRoutine?: string;
  habitsBuilding?: string;
}

export interface PrivacySettings {
  isPrivateProfile?: boolean;
  isPublicProfile?: boolean;
  profileVisibility?: 'everyone' | 'friends' | 'private';
  activityVisibility?: 'everyone' | 'friends' | 'private';
  showOnlineStatus?: boolean;
  readReceipts?: boolean;
  dataUsageConsent?: {
    analytics?: boolean;
    personalizedSuggestions?: boolean;
    crashDiagnostics?: boolean;
  };
  visibleSections?: {
    about: boolean;
    education: boolean;
    interests: boolean;
    achievements: boolean;
    habits: boolean;
    squad: boolean;
  };
  whoCanMessage?: 'everyone' | 'friends' | 'squad';
  whoCanSendFriendRequests?: 'everyone' | 'squad' | 'none';
  blockedUsers?: string[];
}

export interface SocialStats {
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
  squadCount: number;
  squadmatesCount: number;
  friendsCount: number;
  habitsCompletedCount: number;
  totalHabitsCount: number;
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  todayCompletedCount: number;
  todayScheduledCount: number;
  isTodayComplete: boolean;
  isTodayRestDay: boolean;
  weeklyCompletionPercent: number;
  weeklyCompletedCount: number;
  weeklyScheduledCount: number;
  nextMilestone: number;
  todayDateStr: string;
  yesterdayDateStr?: string;
  timezone: string;
  lastCompletedStreakDate: string;
  streakBrokenYesterday?: boolean;
}

export type ActivityCategory =
  | 'habit'
  | 'streak'
  | 'honor_score'
  | 'social'
  | 'account'
  | 'platform';

export interface ActivityTimelineItem {
  _id: string;
  category: ActivityCategory;
  actionType: string;
  title: string;
  description: string;
  badgeText?: string;
  url?: string;
  localDate?: string;
  occurredAt: string;
  metadata?: Record<string, any>;
}

export interface ProfileUser {
  _id: string;
  displayId?: string;
  name: string;
  username: string;
  email?: string;
  isEmailVerified?: boolean;
  timezone?: string;
  avatar?: string;
  coverImage?: string;
  headline?: string;
  location?: string;
  dob?: string | null;
  gender?: string;
  avatarPreference?: 'girl' | 'boy' | '';
  companionSettings?: {
    enabled?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
  };
  bio?: string;
  aboutMe?: AboutMe;
  education?: EducationItem[];
  professional?: Professional;
  personalInterests?: PersonalInterests;
  goalsPersonality?: GoalsPersonality;
  privacySettings?: PrivacySettings;
  xp: number;
  level: number;
  honorPoints: number;
  hpPoints?: number;
  currentDayStreak?: number;
  longestDayStreak?: number;
  accountStatus?: 'activated' | 'deactivated';
  isActivated?: boolean;
  isSubscriptionActive?: boolean;
  subscriptionStatus?: 'unpaid' | 'active' | 'expired';
  subscriptionEndDate?: string | Date | null;
  createdAt: string;
  isPrivateProfile?: boolean;
  isLocked?: boolean;
  relationship?: {
    isSelf: boolean;
    isFollowing: boolean;
    isFollower: boolean;
    friendshipStatus: 'none' | 'pending_sent' | 'pending_received' | 'friends';
    canMessage: boolean;
    canSendFriendRequest: boolean;
    isBlocked: boolean;
  };
  achievements?: any[];
  habits?: any[];
}

export interface SquadMember {
  _id: string;
  displayId?: string;
  name: string;
  username: string;
  avatar?: string;
  headline?: string;
  hpPoints?: number;
  xp?: number;
  level?: number;
  requestId?: string;
  friendshipId?: string;
  isFollowing?: boolean;
  isSelf?: boolean;
  isOnline?: boolean;
  followedAt?: string;
  createdAt?: string;
}

export interface ConversationItem {
  _id: string;
  otherUser: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
    headline?: string;
    isOnline: boolean;
  } | null;
  lastMessage?: {
    text: string;
    sender: { _id: string; name: string; username: string } | string;
    createdAt: string;
    isRead: boolean;
  };
  unreadCount: number;
  isBlocked: boolean;
  isMuted?: boolean;
  updatedAt: string;
}

export interface NotificationSettings {
  pushEnabled?: boolean;
  habitReminders?: boolean;
  taskAlerts?: boolean;
  messages: boolean;
  activityMentions?: boolean;
  productUpdates?: boolean;
  habitReminderLeadMinutes?: number;
  voiceCalls: boolean;
  videoCalls: boolean;
  sound: boolean;
  messagePreview: boolean;
  mutedConversations?: string[];
}

export interface MessageReaction {
  user: {
    _id: string;
    name: string;
    username?: string;
    avatar?: string;
  } | string;
  emoji: string;
  createdAt?: string;
}

export interface MessageItem {
  _id: string;
  conversation: string;
  sender: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  receiver: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'file' | 'none';
  clientMessageId?: string;
  deliveryStatus?: 'pending' | 'sent' | 'failed';
  localError?: string;
  localPreviewUrl?: string;
  uploadProgress?: number;
  uploadStage?: 'optimizing' | 'uploading' | 'sending';
  replyTo?: {
    _id: string;
    text: string;
    sender?: {
      _id: string;
      name: string;
      username?: string;
      avatar?: string;
    };
    mediaUrl?: string;
    mediaType?: string;
    isDeletedForEveryone?: boolean;
  } | null;
  reactions?: MessageReaction[];
  deletedFor?: string[];
  isDeletedForEveryone?: boolean;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface CallLogItem {
  _id: string;
  caller: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  receiver: {
    _id: string;
    name: string;
    username: string;
    avatar?: string;
  };
  callType: 'voice' | 'video';
  status: 'completed' | 'missed' | 'rejected' | 'busy' | 'cancelled';
  duration: number;
  startedAt?: string | null;
  endedAt?: string | null;
  createdAt: string;
}

export interface DashboardStats {
  user: User;
  stats: {
    totalHabits: number;
    completedTodayCount: number;
    pendingTodayCount: number;
    todayProgressPercent: number;
    weeklyCompletionsCount: number;
    monthlyCompletionsCount: number;
    totalProofs: number;
    earnedAchievementsCount: number;
  };
  chartData: Array<{ date: string; dayName: string; completed: number }>;
  recentActivity: HabitCompletion[];
}
