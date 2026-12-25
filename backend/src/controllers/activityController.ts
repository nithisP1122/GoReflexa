import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { ActivityLog, ActivityCategory } from '../models/ActivityLog';
import { syncAuthenticActivityHistoryIfNeeded } from '../services/activityService';
import { sendSuccess, sendError } from '../utils/responseHandler';

const FILTER_MAP: Record<string, ActivityCategory | null> = {
  all: null,
  habits: 'habit',
  habit: 'habit',
  streaks: 'streak',
  streak: 'streak',
  honor: 'honor_score',
  honor_score: 'honor_score',
  social: 'social',
  account: 'account',
  platform: 'platform',
};

/**
 * GET /api/activity
 * Returns strictly the authenticated user's personal chronological activity timeline.
 * Never exposes another user's private activity.
 */
export const getMyActivityTimeline = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user!._id;
    const timezone = req.user?.timezone || 'Asia/Kolkata';
    const rawFilter = String(req.query.filter || 'all').trim().toLowerCase();
    const category = FILTER_MAP[rawFilter] ?? null;

    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));

    // Populate authentic historical records once if user has no ActivityLog entries yet
    await syncAuthenticActivityHistoryIfNeeded(userId, timezone);

    const query: Record<string, any> = { user: userId };
    if (category) {
      query.category = category;
    }

    const [rawItems, totalCount] = await Promise.all([
      ActivityLog.find(query)
        .sort({ occurredAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit + 1)
        .lean(),
      ActivityLog.countDocuments(query),
    ]);

    const hasMore = rawItems.length > limit;
    const slice = hasMore ? rawItems.slice(0, limit) : rawItems;

    // Defensive deduplication preserving order
    const seen = new Set<string>();
    const activities = slice.filter((item: any) => {
      const key = String(item.dedupeKey || item._id);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    sendSuccess(res, 'Activity timeline retrieved', {
      activities,
      filter: rawFilter,
      page,
      limit,
      totalCount,
      hasMore,
      nextPage: hasMore ? page + 1 : null,
      timezone,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve activity timeline', 500);
  }
};
