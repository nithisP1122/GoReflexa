import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User, IUser } from '../models/User';
import { sendError } from '../utils/responseHandler';
import { isDeveloper, isSuperAdmin } from '../utils/roleUtils';

export interface AuthenticatedRequest extends Request {
  user?: IUser;
}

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

    const secret = process.env.JWT_SECRET || 'goreflexa_super_secret_jwt_key_2026_xyz123!';
    const decoded = jwt.verify(token, secret) as { id: string; role: string };

    const user = await User.findById(decoded.id).select('+role');

    if (!user) {
      sendError(res, 'User session invalid. Account may have been removed.', 401);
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
    // Track active user session timestamp
    User.findByIdAndUpdate(user._id, { $set: { lastActiveAt: new Date() } }).exec();
    next();
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      sendError(res, 'Token has expired. Please sign in again.', 401);
      return;
    }
    sendError(res, 'Invalid authentication token', 401);
  }
};
