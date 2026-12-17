import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authMiddleware';
import { User } from '../models/User';
import { sendError } from '../utils/responseHandler';
import { evaluateAccountActivation } from '../config/developerBypass';

/**
 * Enforces verified subscription or configured 2-developer bypass on protected API routes
 * (Add Habit, Friend Search/Discovery, Friend Requests).
 *
 * - Automatically detects and marks expired subscriptions in MongoDB.
 * - Preserves existing user data and relationships when expired or deactivated.
 * - Never trusts client-supplied roles or bypass flags.
 */
export const requireSubscription = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = req.user;

    if (!user) {
      sendError(res, 'Authentication required', 401);
      return;
    }

    // Allow explicit opt-out ONLY if ENFORCE_SUBSCRIPTION is explicitly set to 'false'
    if (process.env.ENFORCE_SUBSCRIPTION === 'false') {
      next();
      return;
    }

    const activation = evaluateAccountActivation(user);

    // Sync expired status cleanly in MongoDB without deleting any user data
    if (activation.isExpired && user.subscriptionStatus !== 'expired') {
      user.subscriptionStatus = 'expired';
      await User.findByIdAndUpdate(user._id, { $set: { subscriptionStatus: 'expired' } }).catch(() => {});
    }

    if (activation.isActivated) {
      next();
      return;
    }

    if (activation.isExpired) {
      res.status(403).json({
        success: false,
        code: 'SUBSCRIPTION_EXPIRED',
        isExpired: true,
        accountStatus: 'deactivated',
        message:
          'Your GoReflexa Pro subscription has expired. Renew your subscription (₹199/month) to reactivate this feature.',
        subscription: {
          plan: user.subscriptionPlan || 'GoReflexa Pro Membership',
          status: 'expired',
          endDate: user.subscriptionEndDate,
          renewalPrice: 199,
          currency: 'INR',
        },
      });
      return;
    }

    res.status(403).json({
      success: false,
      code: 'SUBSCRIPTION_REQUIRED',
      isUnpaid: true,
      accountStatus: 'deactivated',
      message:
        'Activate your GoReflexa account with a subscription (₹99 Introductory Offer for 2 months) to unlock this feature.',
      subscription: {
        plan: 'GoReflexa Pro Membership',
        status: user.subscriptionStatus || 'unpaid',
        introductoryPrice: 99,
        introductoryDurationMonths: 2,
        regularRenewalPrice: 199,
        currency: 'INR',
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Error checking subscription status', 500);
  }
};
