/**
 * Role and Permission Utilities for GoReflexa
 *
 * Subscription bypass is strictly limited to the two explicitly configured developer
 * user IDs in backend/src/config/developerBypass.ts (via backend environment variables).
 * No developer IDs, emails, or bypass secrets are hardcoded in source code.
 */

import {
  getConfiguredDeveloperBypassIds,
  isDeveloperBypassUser,
  evaluateAccountActivation,
  ActivationCheckableUser,
} from '../config/developerBypass';

export type UserRole = 'user' | 'admin' | 'developer' | 'super_admin';

export interface UserRoleCheckable extends ActivationCheckableUser {
  email?: string;
  username?: string;
  isBypassed?: boolean;
}

export const getDeveloperUserIds = (): string[] => {
  return getConfiguredDeveloperBypassIds();
};

export const getSuperAdminEmails = (): string[] => {
  return (process.env.SUPER_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
};

/**
 * Checks whether a user is one of the two explicitly configured developer bypass accounts.
 */
export const isDeveloper = (user?: UserRoleCheckable | null): boolean => {
  return isDeveloperBypassUser(user);
};

/**
 * Checks if a user has Super Admin privileges.
 */
export const isSuperAdmin = (user?: UserRoleCheckable | null): boolean => {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  if (user.email && getSuperAdminEmails().includes(user.email.toLowerCase())) {
    return true;
  }
  return false;
};

/**
 * Checks if a user has administrative dashboard privileges.
 */
export const hasAdminPrivileges = (user?: UserRoleCheckable | null): boolean => {
  if (!user) return false;
  if (user.role && ['super_admin', 'admin'].includes(user.role)) {
    return true;
  }
  return isDeveloper(user) || isSuperAdmin(user);
};

/**
 * Strictly checks whether a user bypasses the subscription paywall.
 * ONLY the two explicitly configured developer user IDs bypass subscription checks.
 */
export const isSubscriptionBypassed = (user?: UserRoleCheckable | null): boolean => {
  return isDeveloperBypassUser(user);
};

export { evaluateAccountActivation, isDeveloperBypassUser };
