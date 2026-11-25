/**
 * Role and Permission Utilities for GoReflexa
 * Enforces secure role checks for Developer Testing Mode, Super Admin, Admin, and Regular Users.
 */

export const BYPASS_ROLES = ['developer', 'super_admin', 'admin'] as const;
export type UserRole = 'user' | 'admin' | 'developer' | 'super_admin';

export interface UserRoleCheckable {
  _id?: any;
  id?: any;
  role?: string;
  email?: string;
  username?: string;
  isBypassed?: boolean;
}

/**
 * Checks if the environment has enabled Developer Testing Mode.
 * Defaults to true. Setting DEVELOPMENT_TEST_MODE=false turns off the testing bypass.
 */
export const isDevelopmentTestMode = (): boolean => {
  return process.env.DEVELOPMENT_TEST_MODE !== 'false';
};

/**
 * Returns list of verified developer emails.
 */
export const getDeveloperEmails = (): string[] => {
  const envEmails = (process.env.DEVELOPER_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(['kumaranjani2003@gmail.com', 'admin@goreflexa.com', ...envEmails]));
};

/**
 * Returns list of verified developer user IDs.
 */
export const getDeveloperUserIds = (): string[] => {
  const envIds = (process.env.DEVELOPER_USER_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  return Array.from(new Set(['6afd7bdbe51dc01aa59112d2', ...envIds]));
};

/**
 * Returns list of super admin emails.
 */
export const getSuperAdminEmails = (): string[] => {
  const envEmails = (process.env.SUPER_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(['admin@goreflexa.com', ...envEmails]));
};

/**
 * Checks if a user is the verified developer account.
 * Identifies by:
 * 1. Verified email (kumaranjani2003@gmail.com or DEVELOPER_EMAILS)
 * 2. Verified user ID (6afd7bdbe51dc01aa59112d2 or DEVELOPER_USER_IDS)
 * 3. Verified username (ranju_1)
 * 4. Explicit role 'developer'
 */
export const isDeveloper = (user?: UserRoleCheckable | null): boolean => {
  if (!user) return false;
  if (user.role === 'developer') return true;
  if (user.email && getDeveloperEmails().includes(user.email.toLowerCase())) {
    return true;
  }
  const idStr = user._id ? user._id.toString() : user.id ? user.id.toString() : '';
  if (idStr && getDeveloperUserIds().includes(idStr)) {
    return true;
  }
  if (user.username && user.username.toLowerCase() === 'ranju_1') {
    return true;
  }
  return false;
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
 * Checks if a user has administrative privileges (Admin, Super Admin, or Developer).
 */
export const hasAdminPrivileges = (user?: UserRoleCheckable | null): boolean => {
  if (!user) return false;
  if (user.role && ['developer', 'super_admin', 'admin'].includes(user.role)) {
    return true;
  }
  return isDeveloper(user) || isSuperAdmin(user);
};

/**
 * Checks if a user is exempt from the subscription paywall.
 * - When DEVELOPMENT_TEST_MODE is active (default), the developer account has full testing access
 *   without payment, regardless of whether a subscription record exists.
 * - When DEVELOPMENT_TEST_MODE is turned off (DEVELOPMENT_TEST_MODE=false), the developer testing
 *   bypass is deactivated.
 * - Super admin and admin accounts remain permanently bypassed.
 * - Regular customers (role: 'user' not matching developer ID/email) are NEVER bypassed.
 */
export const isSubscriptionBypassed = (user?: UserRoleCheckable | null): boolean => {
  if (!user) return false;

  if (isDevelopmentTestMode()) {
    if (isDeveloper(user) || isSuperAdmin(user) || user.role === 'admin') {
      return true;
    }
  } else {
    // When test mode is turned off, only super_admin and admin bypass
    if (user.role === 'super_admin' || user.role === 'admin') {
      return true;
    }
  }

  // Normal users are never bypassed
  return false;
};
