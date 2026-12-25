import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User, IUser } from '../models/User';
import { sendError } from '../utils/responseHandler';
import { isDeveloper, isSuperAdmin } from '../utils/roleUtils';
import { getJwtSecret, JwtConfigurationError } from '../config/jwtConfig';

export interface AuthenticatedRequest extends Request {
  user?: IUser;
}

// Throttle lastActiveAt writes to at most once every 2 minutes per user.
// Preserves the 5-minute online window (profileController) and 30-minute active-session metric (adminController)
// while eliminating per-request MongoDB write amplification.
export const LAST_ACTIVE_THROTTLE_MS = 2 * 60 * 1000;
const MAX_LOCAL_ACTIVITY_CACHE_SIZE = 10000;
const localLastActiveTouch = new Map<string, number>();

const shouldTouchLastActive = (userIdStr: string, dbLastActiveAt?: Date | string | null): boolean => {
  const now = Date.now();
  const lastDbMs = dbLastActiveAt ? new Date(dbLastActiveAt).getTime() : 0;
  if (lastDbMs > 0 && now - lastDbMs < LAST_ACTIVE_THROTTLE_MS) {
    return false;
  }

  const lastLocalMs = localLastActiveTouch.get(userIdStr) || 0;
  if (lastLocalMs > 0 && now - lastLocalMs < LAST_ACTIVE_THROTTLE_MS) {
    return false;
  }

  // Keep local burst-guard cache bounded
  if (localLastActiveTouch.size >= MAX_LOCAL_ACTIVITY_CACHE_SIZE) {
    for (const [key, ts] of localLastActiveTouch.entries()) {
      if (now - ts >= LAST_ACTIVE_THROTTLE_MS) {
        localLastActiveTouch.delete(key);
      }
    }
    if (localLastActiveTouch.size >= MAX_LOCAL_ACTIVITY_CACHE_SIZE) {
      localLastActiveTouch.clear();
    }
  }
  localLastActiveTouch.set(userIdStr, now);
  return true;
};

export const authenticate = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    let token: string | undefined;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.query && typeof req.query.token === 'string') {
      token = req.query.token;
    }

    if (!token) {
      sendError(res, 'Authentication token missing or malformed', 401);
      return;
    }

    const secret = getJwtSecret();
    const decoded = jwt.verify(token, secret) as { id: string; role: string; tv?: number };

    const user = await User.findById(decoded.id).select('+role');

    if (!user) {
      sendError(res, 'User session invalid. Account may have been removed.', 401);
      return;
    }

    // Invalidate tokens minted prior to password reset, password change, or logout-all
    const currentTv = typeof user.tokenVersion === 'number' ? user.tokenVersion : 0;
    if (currentTv > 0 && decoded.tv !== currentTv) {
      sendError(res, 'Session has been invalidated. Please sign in again.', 401);
      return;
    }

    if (!user.isActive) {
      sendError(res, 'Your account has been deactivated. Please contact support.', 403);
      return;
    }

    // Automatically elevate role if account email is configured as developer or super admin
    if (isDeveloper(user) && user.role !== 'developer') {
      user.role = 'developer';
      User.findByIdAndUpdate(user._id, { $set: { role: 'developer' } }).exec();
    } else if (isSuperAdmin(user) && user.role !== 'super_admin' && user.role !== 'developer') {
      user.role = 'super_admin';
      User.findByIdAndUpdate(user._id, { $set: { role: 'super_admin' } }).exec();
    }

    req.user = user;

    // Throttled & race-safe lastActiveAt update (cross-instance safe via conditional DB filter)
    const userIdStr = user._id.toString();
    if (shouldTouchLastActive(userIdStr, user.lastActiveAt)) {
      const now = new Date();
      const staleBefore = new Date(now.getTime() - LAST_ACTIVE_THROTTLE_MS);
      User.updateOne(
        {
          _id: user._id,
          $or: [{ lastActiveAt: null }, { lastActiveAt: { $exists: false } }, { lastActiveAt: { $lt: staleBefore } }],
        },
        { $set: { lastActiveAt: now } }
      )
        .exec()
        .catch(() => {});
    }

    next();
  } catch (error: any) {
    if (error instanceof JwtConfigurationError) {
      res.status(error.statusCode).json({
        success: false,
        code: error.code,
        message: error.message,
      });
      return;
    }
    if (error.name === 'TokenExpiredError') {
      sendError(res, 'Token has expired. Please sign in again.', 401);
      return;
    }
    sendError(res, 'Invalid authentication token', 401);
  }
};
