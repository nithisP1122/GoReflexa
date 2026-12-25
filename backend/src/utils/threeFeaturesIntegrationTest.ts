process.env.NODE_ENV = 'test';
import dotenv from 'dotenv';
dotenv.config();
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../server';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { ActivityLog } from '../models/ActivityLog';
import { FriendRequest } from '../models/FriendRequest';
import { Conversation } from '../models/Conversation';
import { Message } from '../models/Message';
import { Post } from '../models/Post';
import { Notification } from '../models/Notification';
import { HabitReminder } from '../models/HabitReminder';
import { UserAchievement } from '../models/UserAchievement';
import { realtimeEngine } from './realtimeEngine';
import { formatLocalDateStr, shiftCalendarDate } from './streakCalculator';

const PORT = 5011;
const BASE = `http://127.0.0.1:${PORT}/api`;

function signToken(user: any): string {
  const secret = process.env.JWT_SECRET!;
  return jwt.sign(
    { id: user._id.toString(), role: user.role || 'user', tokenVersion: user.tokenVersion || 0 },
    secret,
    { expiresIn: '1h' }
  );
}

async function apiReq(path: string, token: string, opts: RequestInit = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(opts.headers || {}),
    },
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function runIntegrationTests() {
  await connectDB();
  await ActivityLog.syncIndexes();

  const ts = Date.now();
  let userA: any;
  let userB: any;
  let convId: string | null = null;
  let createdHabitId: string | null = null;
  let createdPostId: string | null = null;

  const server = app.listen(PORT);
  try {
    userA = await User.create({
      name: 'Audit Tester A',
      username: `audit_a_${ts}`,
      email: `audit-a-${ts}@example.com`,
      password: 'Password@123!',
      role: 'user',
      isActive: true,
      isEmailVerified: true,
      termsAccepted: true,
      privacyAccepted: true,
      timezone: 'Asia/Kolkata',
      honorPoints: 25,
      hpPoints: 25,
      subscriptionStatus: 'active',
      subscriptionEndDate: new Date(Date.now() + 30 * 86400000),
    });

    userB = await User.create({
      name: 'Audit Tester B',
      username: `audit_b_${ts}`,
      email: `audit-b-${ts}@example.com`,
      password: 'Password@123!',
      role: 'user',
      isActive: true,
      isEmailVerified: false,
      termsAccepted: true,
      privacyAccepted: true,
      timezone: 'Asia/Kolkata',
      subscriptionStatus: 'active',
      subscriptionEndDate: new Date(Date.now() + 30 * 86400000),
    });

    const tokenA = signToken(userA);
    const tokenB = signToken(userB);

    // Connect A & B as accepted friends so messaging works
    const friendReq = await FriendRequest.create({
      sender: userA._id,
      receiver: userB._id,
      status: 'accepted',
    });

    // 1. Create a real daily habit & seed completions for today and yesterday (1/1 each day -> 2-day streak)
    const todayStr = formatLocalDateStr(new Date(), 'Asia/Kolkata');
    const yestStr = shiftCalendarDate(todayStr, -1);

    const createHabitRes = await apiReq('/habits', tokenA, {
      method: 'POST',
      body: JSON.stringify({
        name: 'Morning Mobility',
        description: '10 minutes mobility flow',
        category: 'Health',
        schedule: {
          frequency: 'daily',
          startTime: '07:00',
          endTime: '07:30',
          startDate: new Date(Date.now() - 3 * 86400000).toISOString(),
        },
      }),
    });
    assert.equal(createHabitRes.status, 201, `Create habit failed: ${JSON.stringify(createHabitRes.json)}`);
    createdHabitId = createHabitRes.json.data._id;

    await HabitCompletion.create([
      { habit: createdHabitId, user: userA._id, date: yestStr, completedAt: new Date(Date.now() - 86400000) },
      { habit: createdHabitId, user: userA._id, date: todayStr, completedAt: new Date() },
    ]);

    // 2. Profile /api/profile/me returns genuine stats, verified flag & Growth Journey streakSummary
    const profileRes = await apiReq('/profile/me', tokenA);
    assert.equal(profileRes.status, 200);
    const pData = profileRes.json.data;
    assert.equal(pData.user.isEmailVerified, true);
    assert.equal(pData.user.honorPoints, 75); // 25 initial + 50 first-habit achievement
    assert.equal(pData.streakSummary.currentStreak, 2, 'Expected 2-day consecutive streak');
    assert.equal(pData.streakSummary.todayCompletedCount, 1);
    assert.equal(pData.streakSummary.todayScheduledCount, 1);

    // 3. Profile update + Post publish generate authentic Account & Social Activity
    const putProfileRes = await apiReq('/profile', tokenA, {
      method: 'PUT',
      body: JSON.stringify({ bio: 'Building consistent daily systems' }),
    });
    assert.equal(putProfileRes.status, 200);

    const postRes = await apiReq('/social/posts', tokenA, {
      method: 'POST',
      body: JSON.stringify({ caption: 'Completed Morning Mobility!' }),
    });
    assert.equal(postRes.status, 201);
    createdPostId = postRes.json.data.post._id;

    // Also add 1 honor_score + 1 platform activity for User A to cover all 6 categories
    await ActivityLog.create({
      user: userA._id,
      category: 'honor_score',
      actionType: 'honor_points_earned',
      title: 'Honor Score updated',
      description: 'Earned 10 Honor Points',
      badgeText: '+10 Points',
      occurredAt: new Date(),
    });

    // Wait briefly for fire-and-forget logUserActivity calls
    await new Promise((r) => setTimeout(r, 250));

    // 4. Activity timeline filtering, chronological order, deduplication, pagination & privacy
    const actAll = await apiReq('/activity?filter=all&page=1&limit=2', tokenA);
    assert.equal(actAll.status, 200);
    assert.ok(actAll.json.data.activities.length === 2, 'Expected pagination limit=2');
    assert.equal(actAll.json.data.hasMore, true, 'Expected hasMore=true when >2 entries exist');
    assert.equal(actAll.json.data.nextPage, 2);

    const actPage2 = await apiReq('/activity?filter=all&page=2&limit=2', tokenA);
    assert.equal(actPage2.status, 200);
    const page1Ids = new Set(actAll.json.data.activities.map((a: any) => a._id));
    for (const item of actPage2.json.data.activities) {
      assert.equal(page1Ids.has(item._id), false, 'Page 2 must not duplicate Page 1 entries');
    }

    const actHabits = await apiReq('/activity?filter=habits', tokenA);
    assert.ok(actHabits.json.data.activities.length >= 1);
    assert.ok(actHabits.json.data.activities.every((a: any) => a.category === 'habit'));

    const actStreaks = await apiReq('/activity?filter=streaks', tokenA);
    assert.ok(actStreaks.json.data.activities.length >= 1);
    assert.ok(actStreaks.json.data.activities.every((a: any) => a.category === 'streak'));

    const actHonor = await apiReq('/activity?filter=honor_score', tokenA);
    assert.ok(actHonor.json.data.activities.length >= 1);
    assert.ok(actHonor.json.data.activities.every((a: any) => a.category === 'honor_score'));

    const actSocial = await apiReq('/activity?filter=social', tokenA);
    assert.ok(actSocial.json.data.activities.length >= 1);
    assert.ok(actSocial.json.data.activities.every((a: any) => a.category === 'social'));

    // Privacy check: User B must NEVER see User A's private activities
    const actUserB = await apiReq('/activity?filter=all', tokenB);
    assert.equal(actUserB.status, 200);
    assert.equal(actUserB.json.data.activities.length, 0, 'User B must have 0 private activities from User A');

    // 5. Voice Mode Recipient-Synchronized Recall Test: Send -> Recall for Everyone -> Verify Recipient State & Realtime Event
    const convRes = await apiReq(`/messages/user/${userB._id.toString()}`, tokenA);
    assert.equal(convRes.status, 200);
    convId = convRes.json.data.conversation?._id || convRes.json.data._id;
    assert.ok(convId, 'Conversation ID must be returned');

    const sendRes = await apiReq(`/messages/${convId}/send`, tokenA, {
      method: 'POST',
      body: JSON.stringify({
        text: 'Heading out to the office now',
        clientMessageId: `voice-cli-${ts}`,
      }),
    });
    assert.ok(sendRes.status === 200 || sendRes.status === 201, `Unexpected send status ${sendRes.status}`);
    const sentMsgId = sendRes.json.data.message?._id || sendRes.json.data._id;
    assert.ok(sentMsgId, 'Sent message ID must be returned');

    const emittedEvents: Array<{ target: string; event: string; payload: any }> = [];
    const origSendToUser = realtimeEngine.sendToUser.bind(realtimeEngine);
    realtimeEngine.sendToUser = ((targetUserId: string, event: string, data: any) => {
      emittedEvents.push({ target: targetUserId, event, payload: data });
      return origSendToUser(targetUserId, event, data);
    }) as any;

    const recallRes = await apiReq(`/messages/${sentMsgId}/everyone`, tokenA, {
      method: 'DELETE',
    });
    realtimeEngine.sendToUser = origSendToUser;

    assert.equal(recallRes.status, 200);
    assert.equal(recallRes.json.data.isDeletedForEveryone, true);

    const recipientEvent = emittedEvents.find(
      (e) =>
        e.target === userB._id.toString() &&
        e.event === 'message_deleted' &&
        e.payload?.messageId === sentMsgId
    );
    assert.ok(recipientEvent, 'Recipient must receive real-time message_deleted recall event');

    const recipientMsgsRes = await apiReq(`/messages/${convId}`, tokenB);
    assert.equal(recipientMsgsRes.status, 200);
    const recipientSeesDeleted = recipientMsgsRes.json.data.messages.find((m: any) => m._id === sentMsgId);
    assert.ok(
      !recipientSeesDeleted || recipientSeesDeleted.isDeletedForEveryone === true,
      'Recalled message must not remain visible as active message to recipient'
    );

    void friendReq;
    console.log('ALL THREE-FEATURE INTEGRATION TESTS PASSED (Streak, Profile/Activity Privacy+Pagination, Recipient-Synced Recall)');
  } finally {
    // Cleanup ONLY temporary synthetic records created by this test run
    await Promise.all([
      createdHabitId ? HabitCompletion.deleteMany({ habit: createdHabitId }) : Promise.resolve(),
      createdHabitId ? Habit.deleteOne({ _id: createdHabitId }) : Promise.resolve(),
      createdPostId ? Post.deleteOne({ _id: createdPostId }) : Promise.resolve(),
      convId ? Message.deleteMany({ conversation: convId }) : Promise.resolve(),
      convId ? Conversation.deleteOne({ _id: convId }) : Promise.resolve(),
      userA ? FriendRequest.deleteMany({ $or: [{ sender: userA._id }, { receiver: userA._id }] }) : Promise.resolve(),
      userA ? ActivityLog.deleteMany({ user: userA._id }) : Promise.resolve(),
      userB ? ActivityLog.deleteMany({ user: userB._id }) : Promise.resolve(),
      userA ? Notification.deleteMany({ user: userA._id }) : Promise.resolve(),
      userB ? Notification.deleteMany({ user: userB._id }) : Promise.resolve(),
      userA ? HabitReminder.deleteMany({ user: userA._id }) : Promise.resolve(),
      userA ? UserAchievement.deleteMany({ user: userA._id }) : Promise.resolve(),
      userA ? User.deleteOne({ _id: userA._id }) : Promise.resolve(),
      userB ? User.deleteOne({ _id: userB._id }) : Promise.resolve(),
    ]).catch(() => {});
    server.close();
    await mongoose.disconnect().catch(() => {});
  }
}

runIntegrationTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('INTEGRATION TEST FAILED:', err);
    process.exit(1);
  });
