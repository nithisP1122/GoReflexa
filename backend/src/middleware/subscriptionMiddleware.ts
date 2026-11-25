import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authMiddleware';
import { User } from '../models/User';
import { sendError } from '../utils/responseHandler';
import { isSubscriptionBypassed } from '../utils/roleUtils';

/**
 * Checks subscription status on protected API routes.
 * Automatically detects and marks expired subscriptions for normal customers.
 * Developer, Super Admin, and Admin accounts permanently bypass all subscription paywalls.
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

    // Developer, Super Admin, and Admin permanently bypass subscription paywall
    if (isSubscriptionBypassed(user)) {
      next();
      return;
    }

    // GoReflexa operates without subscriptions/payments when disabled.
    // Controlled safely by ENFORCE_SUBSCRIPTION=true for possible future reactivation.
    const enforcePayment = process.env.ENFORCE_SUBSCRIPTION === 'true';

    if (!enforcePayment) {
      // Subscriptions completely disabled: all authenticated users have full open access
      // Preserve stored subscription data without mutating or restricting access.
      next();
      return;
    }

    const now = new Date();

    // Check if subscription has an expiry date and has passed
    if (user.subscriptionEndDate && new Date(user.subscriptionEndDate) < now) {
      if (user.subscriptionStatus !== 'expired') {
        user.subscriptionStatus = 'expired';
        await User.findByIdAndUpdate(user._id, { $set: { subscriptionStatus: 'expired' } });
      }
    }

    if (enforcePayment) {
      if (user.subscriptionEndDate && new Date(user.subscriptionEndDate) < now) {
        res.status(403).json({
          success: false,
          code: 'SUBSCRIPTION_EXPIRED',
          isExpired: true,
          message: 'Your GoReflexa Pro subscription has expired. Please renew your subscription (₹199/month) to continue using GoReflexa.',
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

      // Check if user is unpaid
      if (user.subscriptionStatus !== 'active') {
        res.status(403).json({
          success: false,
          code: 'SUBSCRIPTION_REQUIRED',
          isUnpaid: true,
          message: 'Active GoReflexa subscription required. Please activate your account with the ₹99 Introductory Offer (valid for 2 months) to access this feature.',
          subscription: {
            plan: 'GoReflexa Pro Membership',
            status: user.subscriptionStatus || 'unpaid',
            introductoryPrice: 99,
            introductoryDurationMonths: 2,
            regularRenewalPrice: 199,
            currency: 'INR',
          },
        });
        return;
      }
    }

    // User has active valid subscription
    next();
  } catch (error: any) {
    sendError(res, error.message || 'Error checking subscription status', 500);
  }
};
