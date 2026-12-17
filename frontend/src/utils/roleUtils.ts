import { User } from '../types';

/**
 * Frontend activation helpers rely strictly on backend-verified status fields
 * returned by /api/auth/me, /api/profile/me, and /api/payment/status.
 *
 * No developer IDs, emails, or bypass secrets are stored or evaluated in client JS.
 */

export const isAccountActivatedUser = (user?: Partial<User> | null): boolean => {
  if (!user) return false;
  if (user.accountStatus === 'activated') return true;
  if (user.accountStatus === 'deactivated') return false;
  if (typeof user.isActivated === 'boolean') return user.isActivated;
  if (typeof user.isSubscriptionActive === 'boolean') return user.isSubscriptionActive;
  if (user.subscriptionStatus === 'active') {
    if (!user.subscriptionEndDate) return true;
    const endMs = new Date(user.subscriptionEndDate).getTime();
    return !Number.isNaN(endMs) && endMs > Date.now();
  }
  return false;
};

export const isSuperAdminUser = (user?: Partial<User> | null): boolean => {
  if (!user) return false;
  return user.role === 'super_admin';
};

export const hasAdminAccess = (user?: Partial<User> | null): boolean => {
  if (!user) return false;
  return user.role === 'super_admin' || user.role === 'admin';
};

/**
 * Legacy compatibility export: reflects strictly backend-verified active access.
 */
export const isSubscriptionBypassedUser = (user?: Partial<User> | null): boolean => {
  return isAccountActivatedUser(user);
};
