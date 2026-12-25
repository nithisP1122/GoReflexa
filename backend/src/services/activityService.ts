import mongoose from 'mongoose';
import { ActivityLog, ActivityCategory, IActivityLog } from '../models/ActivityLog';
import { HabitCompletion } from '../models/HabitCompletion';
import { Post } from '../models/Post';
import { User } from '../models/User';
import { formatLocalDateStr } from '../utils/streakCalculator';

export interface LogActivityParams {
  userId: string | mongoose.Types.ObjectId;
  category: ActivityCategory;
  actionType: string;
  title: string;
  description: string;
  badgeText?: string;
  url?: string;
  dedupeKey?: string;
  metadata?: Record<string, any>;
  occurredAt?: Date;
  timezone?: string;
}

export async function logUserActivity(params: LogActivityParams): Promise<IActivityLog | null> {
  try {
    const userObjectId =
      typeof params.userId === 'string'
        ? new mongoose.Types.ObjectId(params.userId)
        : params.userId;
    const occurredAt = params.occurredAt || new Date();
    const tz = params.timezone || 'Asia/Kolkata';
    const localDate = formatLocalDateStr(occurredAt, tz);

    if (params.dedupeKey) {
      const existing = await ActivityLog.findOne({
        user: userObjectId,
        dedupeKey: params.dedupeKey,
      }).lean();
      if (existing) {
        return existing as unknown as IActivityLog;
      }
    }

    const doc = await ActivityLog.create({
      user: userObjectId,
      category: params.category,
      actionType: params.actionType,
      title: params.title,
      description: params.description,
      badgeText: params.badgeText || '',
      url: params.url || '',
      ...(params.dedupeKey ? { dedupeKey: params.dedupeKey } : {}),
      localDate,
      metadata: params.metadata || {},
      occurredAt,
    });

    return doc;
  } catch (err: any) {
    // Ignore duplicate key races cleanly so dedupeKey guarantees single delivery
    if (err?.code === 11000) {
      return null;
    }
    console.warn('[ActivityService] Non-fatal log error:', err?.message || err);
    return null;
  }
}

/**
 * Safely populates initial timeline records ONLY from genuine existing MongoDB documents
 * belonging strictly to this user when their ActivityLog collection is empty.
 * Never fabricates sample activities or fake entries.
 */
export async function syncAuthenticActivityHistoryIfNeeded(
  userId: string | mongoose.Types.ObjectId,
  timezone: string = 'Asia/Kolkata'
): Promise<void> {
  const userObjectId =
    typeof userId === 'string' ? new mongoose.Types.ObjectId(userId) : userId;

  const existingCount = await ActivityLog.countDocuments({ user: userObjectId });
  if (existingCount > 0) return;

  const [completions, posts, user] = await Promise.all([
    HabitCompletion.find({ user: userObjectId })
      .populate('habit', 'name category')
      .sort({ completedAt: -1 })
      .limit(25)
      .lean(),
    Post.find({ user: userObjectId, isArchived: false, postType: { $ne: 'note' } })
      .select('_id caption createdAt')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    User.findById(userObjectId)
      .select('honorPoints hpPoints currentDayStreak longestDayStreak')
      .lean(),
  ]);

  const ops: Array<Promise<any>> = [];

  for (const c of completions as any[]) {
    const habitName = c.habit?.name || 'Habit';
    const completedAt = c.completedAt ? new Date(c.completedAt) : new Date();
    ops.push(
      logUserActivity({
        userId: userObjectId,
        category: 'habit',
        actionType: 'habit_completed',
        title: `Completed "${habitName}"`,
        description: `Verified habit completion for ${c.date || formatLocalDateStr(completedAt, timezone)}.`,
        badgeText: c.date || '',
        url: '/habits',
        dedupeKey: `backfill-completion-${c._id}`,
        occurredAt: completedAt,
        timezone,
        metadata: { habitId: c.habit?._id || c.habit, completionId: c._id },
      })
    );
    if (Number(c.xpAwarded) > 0) {
      ops.push(
        logUserActivity({
          userId: userObjectId,
          category: 'honor_score',
          actionType: 'honor_points_earned',
          title: 'Honor Score updated',
          description: `You earned ${c.xpAwarded} Honor Points for verified "${habitName}" completion.`,
          badgeText: `+${c.xpAwarded} Points`,
          url: '/profile',
          dedupeKey: `backfill-honor-${c._id}`,
          occurredAt: completedAt,
          timezone,
          metadata: { points: c.xpAwarded, completionId: c._id },
        })
      );
    }
  }

  for (const p of posts as any[]) {
    const createdAt = p.createdAt ? new Date(p.createdAt) : new Date();
    ops.push(
      logUserActivity({
        userId: userObjectId,
        category: 'social',
        actionType: 'post_published',
        title: 'Post published',
        description: p.caption?.trim()
          ? `Shared: "${String(p.caption).trim().slice(0, 90)}"`
          : 'You shared a new post on your feed.',
        url: `/profile?tab=posts&postId=${p._id}`,
        dedupeKey: `backfill-post-${p._id}`,
        occurredAt: createdAt,
        timezone,
        metadata: { postId: p._id },
      })
    );
  }

  if (ops.length > 0) {
    await Promise.all(ops);
  }

  void user;
}
