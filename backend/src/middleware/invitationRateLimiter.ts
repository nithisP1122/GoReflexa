import { Request, Response, NextFunction } from 'express';

interface RateLimitRecord {
  failedAttempts: number;
  firstAttemptAt: number;
  lockedUntil?: number;
}

const ipAttempts = new Map<string, RateLimitRecord>();

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes lockout

export const invitationRateLimiter = (req: Request, res: Response, next: NextFunction): void => {
  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'unknown';

  const now = Date.now();
  const record = ipAttempts.get(ip);

  if (record) {
    // If currently locked out
    if (record.lockedUntil && record.lockedUntil > now) {
      const waitSeconds = Math.ceil((record.lockedUntil - now) / 1000);
      res.status(429).json({
        success: false,
        message: `Too many failed invitation verification attempts. Temporary security lockout active. Please retry in ${waitSeconds} seconds.`,
        retryAfter: waitSeconds,
      });
      return;
    }

    // Reset window if expired
    if (now - record.firstAttemptAt > WINDOW_MS) {
      ipAttempts.set(ip, {
        failedAttempts: 0,
        firstAttemptAt: now,
      });
    }
  }

  next();
};

export const recordFailedInvitationAttempt = (req: Request): void => {
  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'unknown';

  const now = Date.now();
  const record = ipAttempts.get(ip);

  if (!record || now - record.firstAttemptAt > WINDOW_MS) {
    ipAttempts.set(ip, {
      failedAttempts: 1,
      firstAttemptAt: now,
    });
  } else {
    record.failedAttempts += 1;
    if (record.failedAttempts >= MAX_FAILED_ATTEMPTS) {
      record.lockedUntil = now + LOCKOUT_MS;
    }
    ipAttempts.set(ip, record);
  }
};

export const resetInvitationAttempts = (req: Request): void => {
  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'unknown';

  ipAttempts.delete(ip);
};
