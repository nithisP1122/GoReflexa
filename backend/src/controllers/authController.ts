import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { User, IUser } from '../models/User';
import { sendOtpEmail, sendPasswordChangedEmail, EmailDeliveryError, isMailerConfigured } from '../config/mailer';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generate8DigitId } from '../utils/idGenerator';
import { uploadBufferToStorage } from '../utils/cloudStorage';
import {
  recordFailedInvitationAttempt,
  resetInvitationAttempts,
} from '../middleware/invitationRateLimiter';
import { isSuperAdmin } from '../utils/roleUtils';
import { evaluateAccountActivation } from '../config/developerBypass';
import { getJwtSecret } from '../config/jwtConfig';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_REGEX = /^[a-z0-9_]{3,30}$/;
const OTP_EXPIRY_MINUTES = 5;
const OTP_EXPIRY_MS = OTP_EXPIRY_MINUTES * 60 * 1000; // 5 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_RESENDS_PER_HOUR = 5;
const OTP_MAX_FAILED_ATTEMPTS = 5;
const OTP_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

// In-memory IP abuse protection for OTP requests (sliding 15-min window, max 25 requests/IP)
const ipOtpTracker = new Map<string, { count: number; resetAt: number }>();
// In-memory brute-force protection for failed logins (sliding 15-min window, max 15 failures per IP+identifier)
const loginFailTracker = new Map<string, { count: number; resetAt: number }>();

const getClientIp = (req: Request): string =>
  (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
  req.socket?.remoteAddress ||
  'unknown';

const checkLoginRateLimit = (
  req: Request,
  identifier: string
): { allowed: boolean; retryAfterSeconds?: number } => {
  const key = `${getClientIp(req)}:${identifier}`;
  const now = Date.now();
  const entry = loginFailTracker.get(key);
  if (!entry || now > entry.resetAt) {
    if (entry) loginFailTracker.delete(key);
    return { allowed: true };
  }
  if (entry.count >= 15) {
    return { allowed: false, retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
};

const recordFailedLogin = (req: Request, identifier: string): void => {
  const key = `${getClientIp(req)}:${identifier}`;
  const now = Date.now();
  const entry = loginFailTracker.get(key);
  if (!entry || now > entry.resetAt) {
    loginFailTracker.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
};

const clearFailedLogin = (req: Request, identifier: string): void => {
  loginFailTracker.delete(`${getClientIp(req)}:${identifier}`);
};

const checkIpOtpRateLimit = (req: Request): { allowed: boolean; retryAfterSeconds?: number } => {
  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  const now = Date.now();
  const entry = ipOtpTracker.get(ip);
  if (!entry || now > entry.resetAt) {
    ipOtpTracker.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return { allowed: true };
  }
  if (entry.count >= 25) {
    return { allowed: false, retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true };
};

export const validateNewPassword = (rawPassword: unknown): { valid: boolean; message?: string } => {
  const pwd = typeof rawPassword === 'string' ? rawPassword : '';
  if (pwd.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (pwd.length > 128) {
    return { valid: false, message: 'Password must be 128 characters or fewer.' };
  }
  if (!/[A-Za-z]/.test(pwd) || !/\d/.test(pwd)) {
    return { valid: false, message: 'Password must include at least one letter and one number.' };
  }
  return { valid: true };
};

export const generateOtpCode = (): string => {
  return crypto.randomInt(100000, 1000000).toString();
};

export const hashOtp = (otp: string): string => {
  return crypto.createHash('sha256').update(otp.trim()).digest('hex');
};

export const timingSafeHashEqual = (a?: string, b?: string): boolean => {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const generateToken = (user: IUser): string => {
  const secret = getJwtSecret();
  return jwt.sign(
    { id: user._id, role: user.role, tv: typeof user.tokenVersion === 'number' ? user.tokenVersion : 0 },
    secret,
    { expiresIn: '7d' }
  );
};

const checkUserOtpResendAllowed = (
  user: any
): { allowed: boolean; message?: string; retryAfterSeconds?: number } => {
  const now = Date.now();
  if (user.otpLockedUntil && new Date(user.otpLockedUntil).getTime() > now) {
    const secs = Math.ceil((new Date(user.otpLockedUntil).getTime() - now) / 1000);
    return {
      allowed: false,
      message: `Too many OTP attempts. Please try again in ${Math.ceil(secs / 60)} minute(s).`,
      retryAfterSeconds: secs,
    };
  }
  if (user.otpLastSentAt) {
    const elapsed = now - new Date(user.otpLastSentAt).getTime();
    if (elapsed < OTP_RESEND_COOLDOWN_MS) {
      const wait = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
      return {
        allowed: false,
        message: `Please wait ${wait} seconds before requesting another OTP.`,
        retryAfterSeconds: wait,
      };
    }
    // Reset hourly counter if more than 1 hour has passed
    if (elapsed > 60 * 60 * 1000) {
      user.otpResendCount = 0;
    }
  }
  if ((user.otpResendCount || 0) >= OTP_MAX_RESENDS_PER_HOUR) {
    return {
      allowed: false,
      message: 'Maximum OTP resend limit reached for this hour. Please try again later.',
      retryAfterSeconds: 3600,
    };
  }
  return { allowed: true };
};

const formatUserPayload = (user: IUser) => {
  const activation = evaluateAccountActivation(user);
  return {
    id: user._id,
    displayId: user.displayId,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    avatar: user.avatar,
    gender: user.gender,
    avatarPreference: user.avatarPreference || '',
    companionSettings: user.companionSettings || { enabled: true },
    bio: user.bio,
    phone: user.phone || '',
    recoveryEmail: user.recoveryEmail || '',
    timezone: user.timezone || 'Asia/Kolkata',
    securitySettings: user.securitySettings || { twoFactorEnabled: false, lastPasswordChangedAt: null },
    appearanceSettings: user.appearanceSettings || {
      theme: 'light',
      accentColor: '#174F4B',
      appIcon: 'classic',
      fontSize: 'medium',
      animationsEnabled: true,
      reduceMotion: false,
    },
    appPreferences: user.appPreferences || {
      language: 'English',
      mediaQuality: 'high',
      autoPlayVideos: true,
      downloadOverWifiOnly: false,
      openLinksInApp: true,
      hapticsEnabled: true,
      focusModeEnabled: false,
      streaksEnabled: true,
      mediaAutoDeleteDays: 30,
    },
    privacySettings: user.privacySettings || {},
    notificationSettings: user.notificationSettings || {},
    xp: user.xp,
    level: user.level,
    honorPoints: user.honorPoints,
    hpPoints: user.hpPoints || user.honorPoints || 0,
    isEmailVerified: user.isEmailVerified !== false,
    accountStatus: activation.accountStatus,
    isActivated: activation.isActivated,
    isSubscriptionActive: activation.isActivated,
    subscriptionStatus: activation.effectiveSubscriptionStatus,
    subscriptionPlan: activation.isActivated
      ? user.subscriptionPlan || 'GoReflexa Pro Membership'
      : user.subscriptionPlan,
    subscriptionPrice: user.subscriptionPrice,
    subscriptionCurrency: user.subscriptionCurrency,
    subscriptionStartDate: user.subscriptionStartDate,
    subscriptionEndDate: user.subscriptionEndDate,
    createdAt: user.createdAt,
  };
};

// POST /api/auth/register - Register new account and dispatch email verification OTP
export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const ipCheck = checkIpOtpRateLimit(req);
    if (!ipCheck.allowed) {
      res.status(429).json({
        success: false,
        message: 'Too many registration requests from this network. Please try again later.',
        retryAfterSeconds: ipCheck.retryAfterSeconds,
      });
      return;
    }

    const { name, username, email, password, termsAccepted, privacyAccepted } = req.body;

    if (!name || !username || !email || !password) {
      sendError(res, 'Please provide name, username, email, and password', 400);
      return;
    }

    const cleanName = String(name).trim();
    const cleanUsername = String(username).toLowerCase().trim();
    const cleanEmail = String(email).toLowerCase().trim();

    if (cleanName.length < 2 || cleanName.length > 60) {
      sendError(res, 'Full name must be between 2 and 60 characters', 400);
      return;
    }

    if (!USERNAME_REGEX.test(cleanUsername)) {
      sendError(res, 'Username must be 3-30 characters using lowercase letters, numbers, or underscores', 400);
      return;
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      sendError(res, 'Please provide a valid email address', 400);
      return;
    }

    if (String(password).length < 6) {
      sendError(res, 'Password must be at least 6 characters long', 400);
      return;
    }

    const existingEmail = await User.findOne({ email: cleanEmail }).select(
      '+otpLastSentAt +otpResendCount +otpLockedUntil +isEmailVerified'
    );

    if (existingEmail) {
      // If account already verified, reject duplicate email
      if (existingEmail.isEmailVerified !== false) {
        sendError(res, 'An account with this email address already exists', 409);
        return;
      }

      // Unverified pending account: allow re-sending OTP with cooldown protection
      const resendCheck = checkUserOtpResendAllowed(existingEmail);
      if (!resendCheck.allowed) {
        res.status(429).json({
          success: false,
          message: resendCheck.message,
          retryAfterSeconds: resendCheck.retryAfterSeconds,
        });
        return;
      }

      const sentAt = new Date();
      const prevLastSentAt = existingEmail.otpLastSentAt;
      const prevResendCount = existingEmail.otpResendCount || 0;
      const otp = generateOtpCode();
      existingEmail.name = cleanName;
      existingEmail.password = password;
      existingEmail.emailVerificationOtp = hashOtp(otp);
      existingEmail.emailVerificationOtpExpires = new Date(sentAt.getTime() + OTP_EXPIRY_MS);
      existingEmail.otpLastSentAt = sentAt;
      existingEmail.otpResendCount = prevResendCount + 1;
      existingEmail.otpFailedAttempts = 0;
      await existingEmail.save();

      try {
        await sendOtpEmail({
          to: existingEmail.email,
          otp,
          purpose: 'Account Verification',
          expiresMinutes: OTP_EXPIRY_MINUTES,
          recipientName: existingEmail.name,
          templateType: 'register_verification',
          idempotencyKey: `reg-resend:${existingEmail._id}:${sentAt.getTime()}:${hashOtp(otp).slice(0, 8)}`,
        });
      } catch (mailErr: any) {
        existingEmail.emailVerificationOtp = undefined;
        existingEmail.emailVerificationOtpExpires = undefined;
        existingEmail.otpLastSentAt = prevLastSentAt;
        existingEmail.otpResendCount = prevResendCount;
        await existingEmail.save().catch(() => {});

        const statusCode = mailErr instanceof EmailDeliveryError ? mailErr.statusCode : 502;
        const code = mailErr instanceof EmailDeliveryError ? mailErr.code : 'SMTP_DELIVERY_FAILED';
        res.status(statusCode).json({
          success: false,
          code,
          message: mailErr?.message || 'Failed to send verification OTP email.',
        });
        return;
      }

      sendSuccess(
        res,
        'Verification OTP sent to your email. Please enter the 6-digit code to activate your account.',
        {
          requiresVerification: true,
          email: existingEmail.email,
          otpExpiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
          resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
        },
        201
      );
      return;
    }

    const existingUsername = await User.findOne({ username: cleanUsername });
    if (existingUsername) {
      sendError(res, 'This username is already taken. Please choose another.', 409);
      return;
    }

    if (!isMailerConfigured()) {
      res.status(503).json({
        success: false,
        code: 'EMAIL_SERVICE_NOT_CONFIGURED',
        message:
          'Email service is not configured on the server. Configure RESEND_API_KEY or backup SMTP credentials and try again.',
      });
      return;
    }

    const hasAgreed = Boolean(termsAccepted && privacyAccepted);
    const displayId = await generate8DigitId();
    const otp = generateOtpCode();
    const sentAt = new Date();

    const newUser = await User.create({
      name: cleanName,
      username: cleanUsername,
      email: cleanEmail,
      password,
      role: 'user',
      displayId,
      isEmailVerified: false,
      emailVerificationOtp: hashOtp(otp),
      emailVerificationOtpExpires: new Date(sentAt.getTime() + OTP_EXPIRY_MS),
      otpLastSentAt: sentAt,
      otpResendCount: 1,
      otpFailedAttempts: 0,
      termsAccepted: Boolean(termsAccepted),
      privacyAccepted: Boolean(privacyAccepted),
      consentTimestamp: hasAgreed ? new Date() : null,
      subscriptionStatus: 'unpaid',
      subscriptionPlan: 'Free Preview',
      privacySettings: {
        isPrivateProfile: true,
        isPublicProfile: false,
        whoCanMessage: 'friends',
        whoCanSendFriendRequests: 'everyone',
      },
    });

    try {
      await sendOtpEmail({
        to: newUser.email,
        otp,
        purpose: 'Account Verification',
        expiresMinutes: OTP_EXPIRY_MINUTES,
        recipientName: newUser.name,
        templateType: 'register_verification',
        idempotencyKey: `reg-new:${newUser._id}:${sentAt.getTime()}:${hashOtp(otp).slice(0, 8)}`,
      });
    } catch (mailErr: any) {
      // Remove the brand-new unverified user so failed SMTP delivery does not lock their email/username
      await User.findByIdAndDelete(newUser._id).catch(() => {});
      const statusCode = mailErr instanceof EmailDeliveryError ? mailErr.statusCode : 502;
      const code = mailErr instanceof EmailDeliveryError ? mailErr.code : 'SMTP_DELIVERY_FAILED';
      res.status(statusCode).json({
        success: false,
        code,
        message: mailErr?.message || 'Failed to send verification OTP email.',
      });
      return;
    }

    sendSuccess(
      res,
      'Verification OTP sent to your email. Please verify your email address to activate your account.',
      {
        requiresVerification: true,
        email: newUser.email,
        otpExpiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
        resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
      },
      201
    );
  } catch (error: any) {
    sendError(res, error.message || 'Registration failed', 500);
  }
};

// POST /api/auth/verify-email - Verify registration OTP and activate account
export const verifyEmailOtp = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      sendError(res, 'Please provide both email and 6-digit OTP code', 400);
      return;
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const cleanOtp = String(otp).trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      sendError(res, 'OTP must be a valid 6-digit numeric code', 400);
      return;
    }

    const user = await User.findOne({ email: cleanEmail }).select(
      '+emailVerificationOtp +emailVerificationOtpExpires +otpFailedAttempts +otpLockedUntil +role'
    );

    if (!user) {
      sendError(res, 'Account not found for this email address', 404);
      return;
    }

    if (user.isEmailVerified !== false) {
      sendSuccess(res, 'Email is already verified. Please sign in to continue.', {
        verified: true,
        emailVerified: true,
        email: user.email,
      });
      return;
    }

    const now = Date.now();
    if (user.otpLockedUntil && new Date(user.otpLockedUntil).getTime() > now) {
      const waitMins = Math.ceil((new Date(user.otpLockedUntil).getTime() - now) / 60000);
      res.status(429).json({
        success: false,
        message: `Too many failed verification attempts. Please wait ${waitMins} minute(s) and request a new code.`,
      });
      return;
    }

    if (!user.emailVerificationOtpExpires || new Date(user.emailVerificationOtpExpires).getTime() < now) {
      sendError(res, 'Verification OTP has expired. Please request a new code.', 400);
      return;
    }

    const providedHash = hashOtp(cleanOtp);
    if (!timingSafeHashEqual(user.emailVerificationOtp, providedHash)) {
      const attempts = (user.otpFailedAttempts || 0) + 1;
      user.otpFailedAttempts = attempts;
      if (attempts >= OTP_MAX_FAILED_ATTEMPTS) {
        user.otpLockedUntil = new Date(now + OTP_LOCKOUT_MS);
        user.emailVerificationOtp = undefined;
        user.emailVerificationOtpExpires = undefined;
      }
      await user.save();

      if (attempts >= OTP_MAX_FAILED_ATTEMPTS) {
        res.status(429).json({
          success: false,
          message: 'Too many invalid OTP attempts. Verification locked for 15 minutes.',
        });
        return;
      }

      sendError(
        res,
        `Invalid OTP code. ${OTP_MAX_FAILED_ATTEMPTS - attempts} attempt(s) remaining.`,
        400
      );
      return;
    }

    // Activate account — ONLY verify email; do NOT issue a JWT or create an authenticated session
    user.isEmailVerified = true;
    user.emailVerificationOtp = undefined;
    user.emailVerificationOtpExpires = undefined;
    user.otpFailedAttempts = 0;
    user.otpLockedUntil = undefined;
    user.otpLastSentAt = undefined;
    user.otpResendCount = 0;
    await user.save();

    sendSuccess(res, 'Email verified successfully! Please sign in to continue.', {
      verified: true,
      emailVerified: true,
      email: user.email,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Email verification failed', 500);
  }
};

// POST /api/auth/resend-verification-otp - Resend registration OTP with cooldown & abuse limits
export const resendVerificationOtp = async (req: Request, res: Response): Promise<void> => {
  try {
    const ipCheck = checkIpOtpRateLimit(req);
    if (!ipCheck.allowed) {
      res.status(429).json({
        success: false,
        message: 'Too many OTP requests. Please try again later.',
        retryAfterSeconds: ipCheck.retryAfterSeconds,
      });
      return;
    }

    const { email } = req.body;
    if (!email || !EMAIL_REGEX.test(String(email).toLowerCase().trim())) {
      sendError(res, 'Please provide a valid email address', 400);
      return;
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: cleanEmail }).select(
      '+otpLastSentAt +otpResendCount +otpLockedUntil +isEmailVerified'
    );

    if (!user) {
      sendError(res, 'No pending registration found for this email', 404);
      return;
    }

    if (user.isEmailVerified !== false) {
      sendError(res, 'This email is already verified. You can sign in normally.', 400);
      return;
    }

    const resendCheck = checkUserOtpResendAllowed(user);
    if (!resendCheck.allowed) {
      res.status(429).json({
        success: false,
        message: resendCheck.message,
        retryAfterSeconds: resendCheck.retryAfterSeconds,
      });
      return;
    }

    const sentAt = new Date();
    const prevLastSentAt = user.otpLastSentAt;
    const prevResendCount = user.otpResendCount || 0;
    const otp = generateOtpCode();
    user.emailVerificationOtp = hashOtp(otp);
    user.emailVerificationOtpExpires = new Date(sentAt.getTime() + OTP_EXPIRY_MS);
    user.otpLastSentAt = sentAt;
    user.otpResendCount = prevResendCount + 1;
    user.otpFailedAttempts = 0;
    await user.save();

    try {
      await sendOtpEmail({
        to: user.email,
        otp,
        purpose: 'Account Verification',
        expiresMinutes: OTP_EXPIRY_MINUTES,
        recipientName: user.name,
        templateType: 'register_verification',
        idempotencyKey: `verify-resend:${user._id}:${sentAt.getTime()}:${hashOtp(otp).slice(0, 8)}`,
      });
    } catch (mailErr: any) {
      user.emailVerificationOtp = undefined;
      user.emailVerificationOtpExpires = undefined;
      user.otpLastSentAt = prevLastSentAt;
      user.otpResendCount = prevResendCount;
      await user.save().catch(() => {});

      const statusCode = mailErr instanceof EmailDeliveryError ? mailErr.statusCode : 502;
      const code = mailErr instanceof EmailDeliveryError ? mailErr.code : 'SMTP_DELIVERY_FAILED';
      res.status(statusCode).json({
        success: false,
        code,
        message: mailErr?.message || 'Failed to send verification OTP email.',
      });
      return;
    }

    sendSuccess(res, 'A new verification OTP has been sent to your email.', {
      email: cleanEmail,
      otpExpiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
      resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to resend verification OTP', 500);
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawIdentifier = req.body.emailOrUsername || req.body.email || req.body.username;
    const password = req.body.password;

    if (!rawIdentifier || !password) {
      sendError(res, 'Please enter your email or username and password', 400);
      return;
    }

    const identifier = String(rawIdentifier).toLowerCase().trim();
    const loginLimit = checkLoginRateLimit(req, identifier);
    if (!loginLimit.allowed) {
      res.status(429).json({
        success: false,
        message: 'Too many failed sign-in attempts. Please wait a few minutes and try again.',
        retryAfterSeconds: loginLimit.retryAfterSeconds,
      });
      return;
    }

    const user = await User.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    }).select('+password +role');

    if (!user) {
      recordFailedLogin(req, identifier);
      sendError(res, 'Invalid email or password. Please verify your credentials.', 401);
      return;
    }

    if (!user.isActive) {
      sendError(res, 'This account has been deactivated. Please contact support.', 403);
      return;
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      recordFailedLogin(req, identifier);
      sendError(res, 'Invalid email or password. Please verify your credentials.', 401);
      return;
    }

    clearFailedLogin(req, identifier);

    // Block unverified new registrations until email OTP verification completes
    if (user.isEmailVerified === false) {
      res.status(403).json({
        success: false,
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
        message: 'Please verify your email address with the 6-digit OTP before signing in.',
      });
      return;
    }

    // Automatically elevate role if account email is configured as developer or super admin
    if (isSuperAdmin(user) && user.role !== 'super_admin') {
      user.role = 'super_admin';
      await User.findByIdAndUpdate(user._id, { $set: { role: 'super_admin' } }).catch(() => {});
    }

    await User.findByIdAndUpdate(user._id, { lastActiveAt: new Date() }).catch(() => {});

    const token = generateToken(user);

    sendSuccess(res, 'Sign in successful!', {
      token,
      user: formatUserPayload(user),
    });
  } catch (error: any) {
    sendError(res, error.message || 'Sign in failed', 500);
  }
};

export const forgotPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const ipCheck = checkIpOtpRateLimit(req);
    if (!ipCheck.allowed) {
      res.status(429).json({
        success: false,
        message: 'Too many password reset requests. Please try again later.',
        retryAfterSeconds: ipCheck.retryAfterSeconds,
      });
      return;
    }

    const { email } = req.body;

    if (!email || !EMAIL_REGEX.test(String(email).toLowerCase().trim())) {
      sendError(res, 'Please provide a valid registered email address', 400);
      return;
    }

    const cleanEmail = String(email).toLowerCase().trim();
    if (!isMailerConfigured()) {
      res.status(503).json({
        success: false,
        code: 'EMAIL_SERVICE_NOT_CONFIGURED',
        message:
          'Email service is not configured on the server. Configure RESEND_API_KEY or backup SMTP credentials and try again.',
      });
      return;
    }

    const user = await User.findOne({ email: cleanEmail }).select(
      '+otpLastSentAt +otpResendCount +otpLockedUntil +resetPasswordOtp +resetPasswordToken'
    );

    if (!user) {
      // Do not reveal whether an email address is registered (prevents account enumeration)
      sendSuccess(res, 'If an account exists with this email address, a 6-digit password reset OTP has been sent.', {
        email: cleanEmail,
        otpExpiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
        resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
      });
      return;
    }

    if (!user.isActive) {
      sendError(res, 'This account is currently suspended. Please contact support for assistance.', 403);
      return;
    }

    const resendCheck = checkUserOtpResendAllowed(user);
    if (!resendCheck.allowed) {
      res.status(429).json({
        success: false,
        message: resendCheck.message,
        retryAfterSeconds: resendCheck.retryAfterSeconds,
      });
      return;
    }

    const sentAt = new Date();
    const prevLastSentAt = user.otpLastSentAt;
    const prevResendCount = user.otpResendCount || 0;
    const otp = generateOtpCode();
    user.resetPasswordOtp = hashOtp(otp);
    user.resetPasswordOtpExpires = new Date(sentAt.getTime() + OTP_EXPIRY_MS);
    user.resetPasswordToken = undefined;
    user.resetOtpVerified = false;
    user.resetOtpVerifiedUntil = undefined;
    user.otpLastSentAt = sentAt;
    user.otpResendCount = prevResendCount + 1;
    user.otpFailedAttempts = 0;
    await user.save();

    try {
      await sendOtpEmail({
        to: user.email,
        otp,
        purpose: 'Password Reset',
        expiresMinutes: OTP_EXPIRY_MINUTES,
        recipientName: user.name,
        templateType: 'password_reset',
        idempotencyKey: `pwd-reset:${user._id}:${sentAt.getTime()}:${hashOtp(otp).slice(0, 8)}`,
      });
    } catch (mailErr: any) {
      user.resetPasswordOtp = undefined;
      user.resetPasswordOtpExpires = undefined;
      user.otpLastSentAt = prevLastSentAt;
      user.otpResendCount = prevResendCount;
      await user.save().catch(() => {});

      const statusCode = mailErr instanceof EmailDeliveryError ? mailErr.statusCode : 502;
      const code = mailErr instanceof EmailDeliveryError ? mailErr.code : 'SMTP_DELIVERY_FAILED';
      res.status(statusCode).json({
        success: false,
        code,
        message: mailErr?.message || 'Failed to send password reset OTP email.',
      });
      return;
    }

    sendSuccess(res, 'OTP verification code has been dispatched to your email address.', {
      email: user.email,
      otpExpiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
      resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error processing forgot password request', 500);
  }
};

export const verifyOtp = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      sendError(res, 'Please provide both email and 6-digit OTP', 400);
      return;
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const cleanOtp = String(otp).trim();

    if (!EMAIL_REGEX.test(cleanEmail)) {
      sendError(res, 'Please provide a valid email address', 400);
      return;
    }

    if (!/^\d{6}$/.test(cleanOtp)) {
      sendError(res, 'OTP must be a valid 6-digit numeric code', 400);
      return;
    }

    const user = await User.findOne({ email: cleanEmail }).select(
      '+resetPasswordOtp +resetPasswordOtpExpires +resetPasswordToken +otpFailedAttempts +otpLockedUntil +resetOtpVerified +resetOtpVerifiedUntil'
    );

    if (!user) {
      sendError(res, 'Invalid or expired OTP code. Please request a new code.', 400);
      return;
    }

    const now = Date.now();
    if (user.otpLockedUntil && new Date(user.otpLockedUntil).getTime() > now) {
      const waitMins = Math.ceil((new Date(user.otpLockedUntil).getTime() - now) / 60000);
      res.status(429).json({
        success: false,
        message: `Too many invalid OTP attempts. Please try again in ${waitMins} minute(s).`,
      });
      return;
    }

    if (!user.resetPasswordOtp || !user.resetPasswordOtpExpires) {
      sendError(res, 'OTP has already been used or was not requested. Please request a new code.', 400);
      return;
    }

    if (new Date(user.resetPasswordOtpExpires).getTime() < now) {
      user.resetPasswordOtp = undefined;
      user.resetPasswordOtpExpires = undefined;
      await user.save().catch(() => {});
      sendError(res, 'OTP code has expired. Please request a new code.', 400);
      return;
    }

    if (!timingSafeHashEqual(user.resetPasswordOtp, hashOtp(cleanOtp))) {
      const attempts = (user.otpFailedAttempts || 0) + 1;
      user.otpFailedAttempts = attempts;
      if (attempts >= OTP_MAX_FAILED_ATTEMPTS) {
        user.otpLockedUntil = new Date(now + OTP_LOCKOUT_MS);
        user.resetPasswordOtp = undefined;
        user.resetPasswordOtpExpires = undefined;
        user.resetPasswordToken = undefined;
        user.resetOtpVerified = false;
      }
      await user.save();

      if (attempts >= OTP_MAX_FAILED_ATTEMPTS) {
        res.status(429).json({
          success: false,
          message: 'Too many failed OTP attempts. Password reset locked for 15 minutes.',
        });
        return;
      }

      sendError(
        res,
        `Invalid OTP code. ${OTP_MAX_FAILED_ATTEMPTS - attempts} attempt(s) remaining.`,
        400
      );
      return;
    }

    // Single-use OTP: invalidate OTP immediately and mint a short-lived cryptographic reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    user.resetPasswordOtp = undefined;
    user.resetPasswordOtpExpires = undefined;
    user.resetPasswordToken = hashOtp(resetToken);
    user.resetOtpVerified = true;
    user.resetOtpVerifiedUntil = new Date(now + OTP_EXPIRY_MS);
    user.otpFailedAttempts = 0;
    await user.save();

    sendSuccess(res, 'OTP code verified successfully!', {
      verified: true,
      email: user.email,
      resetToken,
      expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error validating OTP', 500);
  }
};

export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, resetToken, otp, newPassword } = req.body;
    const verificationSecret = typeof resetToken === 'string' && resetToken.trim()
      ? resetToken.trim()
      : typeof otp === 'string' && otp.trim()
      ? otp.trim()
      : '';

    if (!email || !verificationSecret || !newPassword) {
      sendError(res, 'Please provide your email, verified reset session, and new password', 400);
      return;
    }

    const pwdCheck = validateNewPassword(newPassword);
    if (!pwdCheck.valid) {
      sendError(res, pwdCheck.message || 'Invalid password format', 400);
      return;
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: cleanEmail }).select(
      '+resetPasswordOtp +resetPasswordOtpExpires +resetPasswordToken +resetOtpVerified +resetOtpVerifiedUntil +otpLockedUntil'
    );

    if (!user) {
      sendError(res, 'Invalid or expired password reset session. Please request a new OTP.', 400);
      return;
    }

    const now = Date.now();
    if (user.otpLockedUntil && new Date(user.otpLockedUntil).getTime() > now) {
      res.status(429).json({
        success: false,
        message: 'Too many failed attempts. Please try again later.',
      });
      return;
    }

    if (
      !user.resetOtpVerified ||
      !user.resetOtpVerifiedUntil ||
      new Date(user.resetOtpVerifiedUntil).getTime() < now
    ) {
      sendError(res, 'Your password reset session has expired. Please verify a new OTP code.', 403);
      return;
    }

    const tokenMatches = Boolean(
      user.resetPasswordToken && timingSafeHashEqual(user.resetPasswordToken, hashOtp(verificationSecret))
    );
    const legacyOtpMatches = Boolean(
      user.resetPasswordOtp &&
        user.resetPasswordOtpExpires &&
        new Date(user.resetPasswordOtpExpires).getTime() >= now &&
        timingSafeHashEqual(user.resetPasswordOtp, hashOtp(verificationSecret))
    );

    if (!tokenMatches && !legacyOtpMatches) {
      sendError(res, 'Invalid or already-used password reset session. Please request a new OTP.', 400);
      return;
    }

    user.password = String(newPassword);
    user.tokenVersion = (typeof user.tokenVersion === 'number' ? user.tokenVersion : 0) + 1;
    user.resetPasswordOtp = undefined;
    user.resetPasswordOtpExpires = undefined;
    user.resetPasswordToken = undefined;
    user.resetOtpVerified = false;
    user.resetOtpVerifiedUntil = undefined;
    user.otpFailedAttempts = 0;
    user.otpLockedUntil = undefined;
    user.otpResendCount = 0;
    await user.save();

    sendPasswordChangedEmail({ to: user.email, action: 'Password Reset' }).catch(() => {});

    sendSuccess(res, 'Password has been successfully reset! You can now log in with your new password.');
  } catch (error: any) {
    sendError(res, error.message || 'Error resetting password', 500);
  }
};

export const getMe = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = req.user || (await User.findById(req.user!._id));
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (isSuperAdmin(user) && user.role !== 'super_admin') {
      user.role = 'super_admin';
      await User.findByIdAndUpdate(user._id, { $set: { role: 'super_admin' } }).catch(() => {});
    }

    sendSuccess(res, 'Profile retrieved', {
      user: {
        ...formatUserPayload(user),
        introductoryOfferUsed: user.introductoryOfferUsed,
        introductoryEndDate: user.introductoryEndDate,
        nextBillingAmount: user.nextBillingAmount || 199,
        nextBillingDate: user.nextBillingDate || user.subscriptionEndDate,
        autoRenewalConsent: user.autoRenewalConsent,
        renewalMethod: user.renewalMethod,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve profile', 500);
  }
};

export const updateProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { name, bio, avatar } = req.body;
    const user = await User.findById(req.user!._id);

    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (name) user.name = name;
    if (bio !== undefined) user.bio = bio;
    if (avatar !== undefined) user.avatar = avatar;

    if (req.file) {
      const uploadRes = await uploadBufferToStorage(req.file.buffer, {
        folder: 'profiles',
        filename: req.file.originalname,
        mimetype: req.file.mimetype,
      });
      user.avatar = uploadRes.url;
    }

    await user.save();

    sendSuccess(res, 'Profile updated successfully', {
      user: formatUserPayload(user),
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update profile', 500);
  }
};

export const changePassword = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword) {
      sendError(res, 'Please provide both current and new passwords', 400);
      return;
    }

    if (confirmPassword !== undefined && confirmPassword !== newPassword) {
      sendError(res, 'New password and confirm password do not match', 400);
      return;
    }

    const pwdCheck = validateNewPassword(newPassword);
    if (!pwdCheck.valid) {
      sendError(res, pwdCheck.message || 'New password must be at least 8 characters with a letter and a number', 400);
      return;
    }

    const user = await User.findById(req.user!._id).select('+password +role');
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      sendError(res, 'Current password does not match', 400);
      return;
    }

    user.password = newPassword;
    user.securitySettings = {
      ...(user.securitySettings || {}),
      lastPasswordChangedAt: new Date(),
    };
    user.tokenVersion = (typeof user.tokenVersion === 'number' ? user.tokenVersion : 0) + 1;
    await user.save();

    sendPasswordChangedEmail({ to: user.email, action: 'Password Changed' }).catch(() => {});

    const freshToken = generateToken(user);
    sendSuccess(res, 'Password changed successfully. All other sessions have been signed out.', {
      token: freshToken,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to change password', 500);
  }
};

export const logoutAllSessions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.user!._id);
    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }
    user.tokenVersion = (typeof user.tokenVersion === 'number' ? user.tokenVersion : 0) + 1;
    await user.save();
    sendSuccess(res, 'Signed out from all active sessions successfully.');
  } catch (error: any) {
    sendError(res, error.message || 'Failed to sign out from all sessions', 500);
  }
};

export const adminRegister = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, confirmPassword, invitationCode } = req.body;

    if (!email || !password || !confirmPassword || !invitationCode) {
      sendError(res, 'Please provide email, password, confirm password, and invitation code', 400);
      return;
    }

    if (!EMAIL_REGEX.test(String(email).toLowerCase().trim())) {
      sendError(res, 'Please provide a valid email address', 400);
      return;
    }

    if (password.length < 6) {
      sendError(res, 'Password must be at least 6 characters long', 400);
      return;
    }

    if (password !== confirmPassword) {
      sendError(res, 'Passwords do not match. Please verify both password fields.', 400);
      return;
    }

    const configuredCode = (process.env.ADMIN_INVITATION_CODE || '').trim();
    if (!configuredCode) {
      sendError(
        res,
        'Administrator registration is not configured on this server. Set ADMIN_INVITATION_CODE in the backend environment.',
        503
      );
      return;
    }
    const providedCode = String(invitationCode).trim();

    const configuredBuf = Buffer.from(configuredCode);
    const providedBuf = Buffer.from(providedCode);
    const isCodeValid =
      configuredBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(configuredBuf, providedBuf);

    if (!isCodeValid) {
      recordFailedInvitationAttempt(req);
      sendError(res, 'Invalid administrator invitation code', 400);
      return;
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) {
      sendError(res, 'An account with this email address already exists', 400);
      return;
    }

    resetInvitationAttempts(req);

    const emailPrefix = cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') || 'admin';
    let candidateUsername = emailPrefix;
    let counter = 1;
    while (await User.findOne({ username: candidateUsername })) {
      candidateUsername = `${emailPrefix}${counter}`;
      counter++;
    }

    const displayName =
      cleanEmail
        .split('@')[0]
        .split(/[._-]/)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ') || 'GoReflexa Administrator';

    const displayId = await generate8DigitId();

    const newAdmin = await User.create({
      name: displayName,
      username: candidateUsername,
      email: cleanEmail,
      password,
      role: 'admin',
      displayId,
      isActive: true,
      isEmailVerified: true,
      termsAccepted: true,
      privacyAccepted: true,
      consentTimestamp: new Date(),
      subscriptionStatus: 'active',
      subscriptionPlan: 'pro',
    });

    const token = generateToken(newAdmin);

    sendSuccess(
      res,
      'Administrator account created successfully!',
      {
        token,
        user: formatUserPayload(newAdmin),
      },
      201
    );
  } catch (error: any) {
    sendError(res, error.message || 'Admin registration failed', 500);
  }
};
