import mongoose from 'mongoose';
import { FriendRequest } from '../models/FriendRequest';
import { User } from '../models/User';

interface GraphCacheEntry {
  friendIds: mongoose.Types.ObjectId[];
  blockedIds: mongoose.Types.ObjectId[];
  expiresAt: number;
}

const CACHE_TTL_MS = 15_000; // Short 15s TTL; explicitly invalidated on friend/block mutations
const MAX_CACHE_USERS = 500;
const userGraphMap = new Map<string, GraphCacheEntry>();

function pruneIfNeeded(now: number): void {
  if (userGraphMap.size < MAX_CACHE_USERS) return;
  for (const [k, entry] of userGraphMap.entries()) {
    if (entry.expiresAt <= now) {
      userGraphMap.delete(k);
    }
  }
  if (userGraphMap.size >= MAX_CACHE_USERS) {
    const oldestKey = userGraphMap.keys().next().value;
    if (oldestKey) userGraphMap.delete(oldestKey);
  }
}

export async function getUserSocialGraph(
  userId: string | mongoose.Types.ObjectId
): Promise<{
  friendIds: mongoose.Types.ObjectId[];
  blockedIds: mongoose.Types.ObjectId[];
}> {
  const key = userId.toString();
  const now = Date.now();
  const cached = userGraphMap.get(key);
  if (cached && cached.expiresAt > now) {
    return { friendIds: cached.friendIds, blockedIds: cached.blockedIds };
  }

  const [friendships, currentUser, usersWhoBlockedMe] = await Promise.all([
    FriendRequest.find({
      status: 'accepted',
      $or: [{ sender: userId }, { receiver: userId }],
    })
      .select('sender receiver')
      .lean(),
    User.findById(userId).select('privacySettings.blockedUsers').lean(),
    User.find({ 'privacySettings.blockedUsers': userId }).select('_id').lean(),
  ]);

  const friendIds = friendships.map((f: any) =>
    f.sender.toString() === key ? f.receiver : f.sender
  ) as mongoose.Types.ObjectId[];

  const blockedSet = new Set<string>([
    ...((currentUser?.privacySettings?.blockedUsers || []).map((id: any) => id.toString())),
    ...usersWhoBlockedMe.map((u: any) => u._id.toString()),
  ]);
  const blockedIds = Array.from(blockedSet).map((id) => new mongoose.Types.ObjectId(id));

  pruneIfNeeded(now);
  userGraphMap.set(key, {
    friendIds,
    blockedIds,
    expiresAt: now + CACHE_TTL_MS,
  });

  return { friendIds, blockedIds };
}

export function invalidateUserGraphCache(
  userIds: Array<string | mongoose.Types.ObjectId | undefined | null>
): void {
  for (const id of userIds) {
    if (id) {
      userGraphMap.delete(id.toString());
    }
  }
}
