/**
 * Secure Backend-Only Developer Subscription Bypass Configuration
 *
 * Exactly TWO explicitly configured developer user IDs receive subscription-free
 * full ("Activated") access across all backend-protected routes.
 *
 * Configure via backend environment variables (never exposed to frontend JS):
 *   DEVELOPER_BYPASS_USER_ID_1=<exact_mongodb_user_id_or_8_digit_display_id>
 *   DEVELOPER_BYPASS_USER_ID_2=<exact_mongodb_user_id_or_8_digit_display_id>
 *
 * Alternative comma-separated variable (strictly capped at 2 unique IDs):
 *   DEVELOPER_BYPASS_USER_IDS=<id1>,<id2>
 *
 * IMPORTANT: No developer IDs are guessed or hardcoded here.
 */

export const MAX_DEVELOPER_BYPASS_IDS = 2;

export interface ActivationCheckableUser {
  _id?: any;
  id?: any;
  displayId?: string | null;
  role?: string;
  isActive?: boolean;
  subscriptionStatus?: string;
  subscriptionEndDate?: Date | string | null;
}

export interface AccountActivationState {
  accountStatus: 'activated' | 'deactivated';
  isActivated: boolean;
  isDeveloperBypass: boolean;
  hasActiveSubscription: boolean;
  isExpired: boolean;
  effectiveSubscriptionStatus: 'active' | 'expired' | 'unpaid';
}

const sanitizeId = (raw?: string): string => {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  // Reject placeholder/template values
  if (
    !trimmed ||
    trimmed.startsWith('<') ||
    trimmed.toLowerCase().startsWith('your_') ||
    trimmed.toLowerCase().includes('placeholder')
  ) {
    return '';
  }
  return trimmed;
};

/**
 * Returns up to exactly TWO configured developer user IDs from backend environment variables.
 * Optionally accepts an explicit override list for isolated unit tests.
 */
export const getConfiguredDeveloperBypassIds = (envOverride?: {
  DEVELOPER_BYPASS_USER_ID_1?: string;
  DEVELOPER_BYPASS_USER_ID_2?: string;
  DEVELOPER_BYPASS_USER_IDS?: string;
}): string[] => {
  const src = envOverride || process.env;
  const ids: string[] = [];

  const pushUnique = (val?: string) => {
    const clean = sanitizeId(val);
    if (clean && !ids.includes(clean) && ids.length < MAX_DEVELOPER_BYPASS_IDS) {
      ids.push(clean);
    }
  };

  pushUnique(src.DEVELOPER_BYPASS_USER_ID_1);
  pushUnique(src.DEVELOPER_BYPASS_USER_ID_2);

  if (ids.length < MAX_DEVELOPER_BYPASS_IDS && src.DEVELOPER_BYPASS_USER_IDS) {
    for (const part of src.DEVELOPER_BYPASS_USER_IDS.split(',')) {
      pushUnique(part);
      if (ids.length >= MAX_DEVELOPER_BYPASS_IDS) break;
    }
  }

  return ids;
};

/**
 * Checks whether the given user matches one of the two explicitly configured developer IDs.
 * Matches strictly against MongoDB _id or 8-digit displayId.
 */
export const isDeveloperBypassUser = (
  user?: ActivationCheckableUser | null,
  configuredIdsOverride?: string[]
): boolean => {
  if (!user) return false;
  const allowedIds = (configuredIdsOverride || getConfiguredDeveloperBypassIds())
    .map(sanitizeId)
    .filter(Boolean)
    .slice(0, MAX_DEVELOPER_BYPASS_IDS);

  if (allowedIds.length === 0) return false;

  const mongoId = user._id ? String(user._id).trim() : user.id ? String(user.id).trim() : '';
  const displayId = user.displayId ? String(user.displayId).trim() : '';

  return Boolean(
    (mongoId && allowedIds.includes(mongoId)) ||
      (displayId && allowedIds.includes(displayId))
  );
};

/**
 * Canonical backend source of truth for Account Activation ("Activated" vs "Deactivated").
 * - Administratively suspended users (isActive === false) are always Deactivated.
 * - Explicitly configured Developer Bypass IDs (max 2) are always Activated.
 * - Normal users are Activated ONLY with a verified, non-expired active subscription.
 */
export const evaluateAccountActivation = (
  user?: ActivationCheckableUser | null,
  options?: { now?: Date; configuredDeveloperIds?: string[] }
): AccountActivationState => {
  if (!user || user.isActive === false) {
    return {
      accountStatus: 'deactivated',
      isActivated: false,
      isDeveloperBypass: false,
      hasActiveSubscription: false,
      isExpired: false,
      effectiveSubscriptionStatus: 'unpaid',
    };
  }

  const devBypass = isDeveloperBypassUser(user, options?.configuredDeveloperIds);
  if (devBypass) {
    return {
      accountStatus: 'activated',
      isActivated: true,
      isDeveloperBypass: true,
      hasActiveSubscription: true,
      isExpired: false,
      effectiveSubscriptionStatus: 'active',
    };
  }

  const now = options?.now || new Date();
  const hasEndDate = Boolean(user.subscriptionEndDate);
  const endDateMs = hasEndDate ? new Date(user.subscriptionEndDate as any).getTime() : NaN;
  const endDateExpired = hasEndDate && !Number.isNaN(endDateMs) && endDateMs <= now.getTime();

  const isExpired =
    user.subscriptionStatus === 'expired' ||
    (user.subscriptionStatus === 'active' && endDateExpired);

  const hasActiveSubscription =
    user.subscriptionStatus === 'active' &&
    !endDateExpired &&
    hasEndDate &&
    !Number.isNaN(endDateMs);

  const effectiveSubscriptionStatus: 'active' | 'expired' | 'unpaid' = hasActiveSubscription
    ? 'active'
    : isExpired
    ? 'expired'
    : 'unpaid';

  return {
    accountStatus: hasActiveSubscription ? 'activated' : 'deactivated',
    isActivated: hasActiveSubscription,
    isDeveloperBypass: false,
    hasActiveSubscription,
    isExpired,
    effectiveSubscriptionStatus,
  };
};
