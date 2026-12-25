import mongoose, { Document, Schema, Model } from 'mongoose';
import bcrypt from 'bcryptjs';

export interface IEducation {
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

export interface IAboutMe {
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

export interface IProfessional {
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

export interface IPersonalInterests {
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

export interface IGoalsPersonality {
  shortTermGoals?: string;
  longTermGoals?: string;
  biggestDream?: string;
  personalityType?: string;
  motivation?: string;
  dailyRoutine?: string;
  habitsBuilding?: string;
}

export interface IPrivacySettings {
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
  blockedUsers?: mongoose.Types.ObjectId[];
}

export interface INotificationSettings {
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
  mutedConversations: mongoose.Types.ObjectId[];
  audioCallRingtone?: string;
  videoCallRingtone?: string;
  ringtoneVolume?: number;
  ringtoneVibrate?: boolean;
  alarmSound?: string;
  alarmVolume?: number;
  alarmVibrate?: boolean;
}

export interface ISecuritySettings {
  twoFactorEnabled?: boolean;
  lastPasswordChangedAt?: Date | null;
}

export interface IAppearanceSettings {
  theme?: 'light' | 'dark' | 'system';
  accentColor?: string;
  appIcon?: string;
  fontSize?: 'small' | 'medium' | 'large';
  animationsEnabled?: boolean;
  reduceMotion?: boolean;
}

export interface IAppPreferences {
  language?: string;
  mediaQuality?: 'high' | 'standard' | 'data_saver';
  autoPlayVideos?: boolean;
  downloadOverWifiOnly?: boolean;
  openLinksInApp?: boolean;
  hapticsEnabled?: boolean;
  focusModeEnabled?: boolean;
  streaksEnabled?: boolean;
  mediaAutoDeleteDays?: number;
}

export interface IUser extends Document {
  name: string;
  username: string;
  email: string;
  password?: string;
  role: 'user' | 'admin' | 'developer' | 'super_admin';
  avatar?: string;
  coverImage?: string;
  headline?: string;
  location?: string;
  dob?: Date | null;
  gender?: string;
  avatarPreference?: 'girl' | 'boy' | '';
  companionSettings?: {
    enabled?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
  };
  bio?: string;
  phone?: string;
  recoveryEmail?: string;
  website?: string;
  aboutMe?: IAboutMe;
  education?: IEducation[];
  professional?: IProfessional;
  personalInterests?: IPersonalInterests;
  goalsPersonality?: IGoalsPersonality;
  privacySettings?: IPrivacySettings;
  notificationSettings?: INotificationSettings;
  securitySettings?: ISecuritySettings;
  appearanceSettings?: IAppearanceSettings;
  appPreferences?: IAppPreferences;
  xp: number;
  level: number;
  honorPoints: number;
  hpPoints: number;
  currentDayStreak?: number;
  longestDayStreak?: number;
  lastCompletedStreakDate?: string;
  lastStreakBreakDate?: string;
  displayId?: string;
  timezone?: string;
  isActive: boolean;
  lastActiveAt?: Date;
  subscriptionStatus: 'unpaid' | 'active' | 'expired';
  subscriptionProvider?: 'razorpay' | 'google_play' | null;
  subscriptionPlan: string;
  subscriptionPrice: number;
  subscriptionCurrency: string;
  subscriptionStartDate?: Date | null;
  subscriptionEndDate?: Date | null;
  subscriptionOrderId?: string | null;
  googlePlayPurchaseToken?: string | null;
  googlePlayProductId?: string | null;
  introductoryOfferUsed?: boolean;
  introductoryEndDate?: Date | null;
  nextBillingAmount?: number;
  nextBillingDate?: Date | null;
  autoRenewalConsent?: boolean;
  renewalMethod?: 'manual' | 'auto';
  resetPasswordOtp?: string;
  resetPasswordOtpExpires?: Date;
  resetPasswordToken?: string;
  resetOtpVerified?: boolean;
  resetOtpVerifiedUntil?: Date;
  isEmailVerified?: boolean;
  emailVerificationOtp?: string;
  emailVerificationOtpExpires?: Date;
  otpResendCount?: number;
  otpLastSentAt?: Date;
  otpFailedAttempts?: number;
  otpLockedUntil?: Date;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  consentTimestamp?: Date | null;
  tokenVersion?: number;
  comparePassword(candidatePassword: string): Promise<boolean>;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, 'Please provide a name'],
      trim: true,
      maxlength: 60,
    },
    username: {
      type: String,
      required: [true, 'Please provide a username'],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 30,
    },
    email: {
      type: String,
      required: [true, 'Please provide an email address'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/, 'Please provide a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Please provide a password'],
      minlength: 6,
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'admin', 'developer', 'super_admin'],
      default: 'user',
    },
    avatar: {
      type: String,
      default: '',
    },
    coverImage: {
      type: String,
      default: '',
    },
    headline: {
      type: String,
      default: '',
      maxlength: 120,
    },
    location: {
      type: String,
      default: '',
      maxlength: 100,
    },
    dob: {
      type: Date,
      default: null,
    },
    gender: {
      type: String,
      default: '',
    },
    avatarPreference: {
      type: String,
      enum: ['girl', 'boy', ''],
      default: '',
    },
    companionSettings: {
      enabled: { type: Boolean, default: true },
      quietHoursStart: { type: String, default: '' },
      quietHoursEnd: { type: String, default: '' },
    },
    bio: {
      type: String,
      default: '',
      maxlength: 500,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
      maxlength: 30,
    },
    recoveryEmail: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
      maxlength: 120,
    },
    website: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200,
    },
    aboutMe: {
      whoIAm: { type: String, default: '' },
      personality: { type: String, default: '' },
      strengths: { type: String, default: '' },
      goals: { type: String, default: '' },
      dreams: { type: String, default: '' },
      values: { type: String, default: '' },
      interests: { type: String, default: '' },
      languages: { type: [String], default: [] },
    },
    education: [
      {
        institutionName: { type: String, default: '' },
        institutionType: { type: String, default: '' },
        school: { type: String, default: '' },
        college: { type: String, default: '' },
        degree: { type: String, default: '' },
        major: { type: String, default: '' },
        department: { type: String, default: '' },
        startYear: { type: Number },
        graduationYear: { type: Number },
        endYear: { type: Number },
        description: { type: String, default: '' },
        isCurrentlyStudying: { type: Boolean, default: false },
      },
    ],
    professional: {
      jobTitle: { type: String, default: '' },
      company: { type: String, default: '' },
      industry: { type: String, default: '' },
      experienceYears: { type: Number, default: 0 },
      skills: { type: [String], default: [] },
      careerInterests: { type: String, default: '' },
      achievements: { type: String, default: '' },
      portfolioUrl: { type: String, default: '' },
      linkedinUrl: { type: String, default: '' },
    },
    personalInterests: {
      food: { type: String, default: '' },
      colour: { type: String, default: '' },
      music: { type: String, default: '' },
      movie: { type: String, default: '' },
      book: { type: String, default: '' },
      sport: { type: String, default: '' },
      destination: { type: String, default: '' },
      travel: { type: String, default: '' },
      hobby: { type: String, default: '' },
      game: { type: String, default: '' },
      inspiration: { type: String, default: '' },
      quote: { type: String, default: '' },
      weekendActivities: { type: String, default: '' },
      thingsILove: { type: String, default: '' },
      thingsToLearn: { type: String, default: '' },
      customInterests: { type: [String], default: [] },
    },
    goalsPersonality: {
      shortTermGoals: { type: String, default: '' },
      longTermGoals: { type: String, default: '' },
      biggestDream: { type: String, default: '' },
      personalityType: { type: String, default: '' },
      motivation: { type: String, default: '' },
      dailyRoutine: { type: String, default: '' },
      habitsBuilding: { type: String, default: '' },
    },
    privacySettings: {
      isPrivateProfile: { type: Boolean, default: true },
      isPublicProfile: { type: Boolean, default: false },
      profileVisibility: {
        type: String,
        enum: ['everyone', 'friends', 'private'],
        default: 'friends',
      },
      activityVisibility: {
        type: String,
        enum: ['everyone', 'friends', 'private'],
        default: 'friends',
      },
      showOnlineStatus: { type: Boolean, default: true },
      readReceipts: { type: Boolean, default: true },
      dataUsageConsent: {
        analytics: { type: Boolean, default: true },
        personalizedSuggestions: { type: Boolean, default: true },
        crashDiagnostics: { type: Boolean, default: true },
      },
      visibleSections: {
        about: { type: Boolean, default: true },
        education: { type: Boolean, default: true },
        interests: { type: Boolean, default: true },
        achievements: { type: Boolean, default: true },
        habits: { type: Boolean, default: true },
        squad: { type: Boolean, default: true },
      },
      whoCanMessage: { type: String, enum: ['everyone', 'friends', 'squad'], default: 'friends' },
      whoCanSendFriendRequests: { type: String, enum: ['everyone', 'squad', 'none'], default: 'everyone' },
      blockedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    },
    notificationSettings: {
      pushEnabled: { type: Boolean, default: true },
      habitReminders: { type: Boolean, default: true },
      taskAlerts: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      activityMentions: { type: Boolean, default: true },
      productUpdates: { type: Boolean, default: true },
      habitReminderLeadMinutes: { type: Number, default: 10 },
      voiceCalls: { type: Boolean, default: true },
      videoCalls: { type: Boolean, default: true },
      sound: { type: Boolean, default: true },
      messagePreview: { type: Boolean, default: true },
      mutedConversations: [{ type: Schema.Types.ObjectId, ref: 'Conversation' }],
      audioCallRingtone: { type: String, default: 'reflexa_pulse' },
      videoCallRingtone: { type: String, default: 'cherry_bloom' },
      ringtoneVolume: { type: Number, default: 0.85, min: 0, max: 1 },
      ringtoneVibrate: { type: Boolean, default: true },
      alarmSound: { type: String, default: 'morning_horizon' },
      alarmVolume: { type: Number, default: 1.0, min: 0.1, max: 1 },
      alarmVibrate: { type: Boolean, default: true },
    },
    securitySettings: {
      twoFactorEnabled: { type: Boolean, default: false },
      lastPasswordChangedAt: { type: Date, default: null },
    },
    appearanceSettings: {
      theme: { type: String, enum: ['light', 'dark', 'system'], default: 'light' },
      accentColor: { type: String, default: '#174F4B' },
      appIcon: { type: String, default: 'classic' },
      fontSize: { type: String, enum: ['small', 'medium', 'large'], default: 'medium' },
      animationsEnabled: { type: Boolean, default: true },
      reduceMotion: { type: Boolean, default: false },
    },
    appPreferences: {
      language: { type: String, default: 'English' },
      mediaQuality: { type: String, enum: ['high', 'standard', 'data_saver'], default: 'high' },
      autoPlayVideos: { type: Boolean, default: true },
      downloadOverWifiOnly: { type: Boolean, default: false },
      openLinksInApp: { type: Boolean, default: true },
      hapticsEnabled: { type: Boolean, default: true },
      focusModeEnabled: { type: Boolean, default: false },
      streaksEnabled: { type: Boolean, default: true },
      mediaAutoDeleteDays: { type: Number, default: 30 },
    },
    xp: {
      type: Number,
      default: 0,
      min: 0,
    },
    level: {
      type: Number,
      default: 1,
      min: 1,
    },
    honorPoints: {
      type: Number,
      default: 0,
      min: 0,
    },
    hpPoints: {
      type: Number,
      default: 0,
      min: 0,
    },
    currentDayStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
    longestDayStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastCompletedStreakDate: {
      type: String,
      default: '',
    },
    lastStreakBreakDate: {
      type: String,
      default: '',
    },
    displayId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      index: true,
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    subscriptionStatus: {
      type: String,
      enum: ['unpaid', 'active', 'expired'],
      default: 'unpaid',
      index: true,
    },
    subscriptionPlan: {
      type: String,
      default: 'Basic Plan',
    },
    subscriptionPrice: {
      type: Number,
      default: 99,
    },
    subscriptionCurrency: {
      type: String,
      default: 'INR',
    },
    subscriptionStartDate: {
      type: Date,
      default: null,
    },
    subscriptionEndDate: {
      type: Date,
      default: null,
      index: true,
    },
    subscriptionOrderId: {
      type: String,
      default: null,
    },
    subscriptionProvider: {
      type: String,
      enum: ['razorpay', 'google_play', null],
      default: null,
    },
    googlePlayPurchaseToken: {
      type: String,
      default: null,
      index: true,
    },
    googlePlayProductId: {
      type: String,
      default: null,
    },
    introductoryOfferUsed: {
      type: Boolean,
      default: false,
    },
    introductoryEndDate: {
      type: Date,
      default: null,
    },
    nextBillingAmount: {
      type: Number,
      default: 199,
    },
    nextBillingDate: {
      type: Date,
      default: null,
    },
    autoRenewalConsent: {
      type: Boolean,
      default: false,
    },
    renewalMethod: {
      type: String,
      enum: ['manual', 'auto'],
      default: 'manual',
    },
    resetPasswordOtp: {
      type: String,
      select: false,
    },
    resetPasswordOtpExpires: {
      type: Date,
      select: false,
    },
    resetPasswordToken: {
      type: String,
      select: false,
    },
    resetOtpVerified: {
      type: Boolean,
      default: false,
      select: false,
    },
    resetOtpVerifiedUntil: {
      type: Date,
      select: false,
    },
    isEmailVerified: {
      type: Boolean,
      default: true, // Preserves existing accounts; new registrations explicitly set false until OTP verified
    },
    emailVerificationOtp: {
      type: String,
      select: false,
    },
    emailVerificationOtpExpires: {
      type: Date,
      select: false,
    },
    otpResendCount: {
      type: Number,
      default: 0,
      select: false,
    },
    otpLastSentAt: {
      type: Date,
      select: false,
    },
    otpFailedAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    otpLockedUntil: {
      type: Date,
      select: false,
    },
    termsAccepted: {
      type: Boolean,
      default: false,
    },
    privacyAccepted: {
      type: Boolean,
      default: false,
    },
    consentTimestamp: {
      type: Date,
      default: null,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

UserSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) {
    return next();
  }
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err: any) {
    next(err);
  }
});

UserSchema.methods.comparePassword = async function (candidatePassword: string): Promise<boolean> {
  if (!this.password || !candidatePassword) {
    return false;
  }
  return bcrypt.compare(candidatePassword, this.password);
};

UserSchema.index({ 'privacySettings.blockedUsers': 1 });
UserSchema.index({ isActive: 1, lastActiveAt: -1 });

export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
