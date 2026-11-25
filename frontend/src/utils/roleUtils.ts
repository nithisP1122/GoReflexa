import { User } from '../types';

/**
 * Checks if the environment has enabled Developer Testing Mode.
 * Defaults to true. Setting NEXT_PUBLIC_DEVELOPMENT_TEST_MODE=false turns off the testing bypass.
 */
export const isDevelopmentTestMode = (): boolean => {
  return process.env.NEXT_PUBLIC_DEVELOPMENT_TEST_MODE !== 'false';
};

/**
 * Returns list of verified developer emails.
 */
export const getDeveloperEmails = (): string[] => {
  const envEmails = (process.env.NEXT_PUBLIC_DEVELOPER_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(['kumaranjani2003@gmail.com', 'admin@goreflexa.com', ...envEmails]));
};

/**
 * Returns list of verified developer user IDs.
 */
export const getDeveloperUserIds = (): string[] => {
  const envIds = (process.env.NEXT_PUBLIC_DEVELOPER_USER_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  return Array.from(new Set(['6afd7bdbe51dc01aa59112d2', ...envIds]));
};

/**
 * Checks if a user is the verified developer account.
 * Identifies by:
 * 1. Verified email (kumaranjani2003@gmail.com or NEXT_PUBLIC_DEVELOPER_EMAILS)
 * 2. Verified user ID (6afd7bdbe51dc01aa59112d2 or NEXT_PUBLIC_DEVELOPER_USER_IDS)
 * 3. Verified username (ranju_1)
 * 4. Explicit role 'developer' or isDeveloper flag
 */
export const isDeveloperUser = (user?: Partial<User> | null): boolean => {
  if (!user) return false;
  if (user.role === 'developer') return true;
  if ((user as any).isDeveloper === true || (user as any).isBypassed === true) return true;
  if (user.email && getDeveloperEmails().includes(user.email.toLowerCase())) return true;
  const idStr = user.id || (user as any)._id;
  if (idStr && getDeveloperUserIds().includes(String(idStr))) return true;
  if (user.username && user.username.toLowerCase() === 'ranju_1') return true;
  return false;
};

/**
 * Checks if a user has Super Admin privileges.
 */
export const isSuperAdminUser = (user?: Partial<User> | null): boolean => {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  if ((user as any).isSuperAdmin === true) return true;
  if (user.email === 'admin@goreflexa.com' || user.username === 'admin') return true;
  return false;
};

/**
 * Checks if a user has administrative privileges.
 */
export const hasAdminAccess = (user?: Partial<User> | null): boolean => {
  if (!user) return false;
  const role = user.role;
  return role === 'developer' || role === 'super_admin' || role === 'admin' || isDeveloperUser(user) || isSuperAdminUser(user);
};

/**
 * Checks if a user is exempt from subscription paywalls.
 * - When DEVELOPMENT_TEST_MODE is active (default), the developer account has full testing access
 *   without payment, regardless of whether a subscription record exists.
 * - When DEVELOPMENT_TEST_MODE is turned off, the developer testing bypass is deactivated.
 * - Super admin and admin accounts remain permanently bypassed.
 * - Regular customers (role: 'user' not matching developer ID/email) are NEVER bypassed.
 */
export const isSubscriptionBypassedUser = (user?: Partial<User> | null): boolean => {
  if (!user) return false;

  if (isDevelopmentTestMode()) {
    if (isDeveloperUser(user) || isSuperAdminUser(user) || user.role === 'admin') {
      return true;
    }
  } else {
    // When testing mode is off, only super_admin and admin bypass
    if (user.role === 'super_admin' || user.role === 'admin') {
      return true;
    }
  }

  return false;
};
