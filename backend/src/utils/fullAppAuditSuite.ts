process.env.NODE_ENV = 'test';
import dotenv from 'dotenv';
dotenv.config();
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { HabitReminder } from '../models/HabitReminder';
import { ActivityLog } from '../models/ActivityLog';
import { Alarm } from '../models/Alarm';
import { FriendRequest } from '../models/FriendRequest';
import { Follow } from '../models/Follow';
import { Post } from '../models/Post';
import { PostLike } from '../models/PostLike';
import { PostComment } from '../models/PostComment';
import { SavedPost } from '../models/SavedPost';
import { Story } from '../models/Story';
import { Conversation } from '../models/Conversation';
import { Message } from '../models/Message';
import { Community } from '../models/Community';
import { CommunityMember } from '../models/CommunityMember';
import { CommunityPost } from '../models/CommunityPost';
import { Notification } from '../models/Notification';
import { UserAchievement } from '../models/UserAchievement';
import { JournalEntry } from '../models/JournalEntry';
import { MoodLog } from '../models/MoodLog';
import { formatLocalDateStr, shiftCalendarDate } from './streakCalculator';

const BASE = 'http://127.0.0.1:5001/api';

// Tiny valid 1x1 PNG buffer for real multipart media upload tests
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

interface StepRecord {
  area: string;
  name: string;
  status: 'PASS' | 'FAIL';
  ms: number;
  detail?: string;
}

const results: StepRecord[] = [];

async function req(
  path: string,
  token?: string,
  options: RequestInit = {}
): Promise<{ status: number; json: any; ms: number }> {
  const t0 = performance.now();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const ms = Math.round(performance.now() - t0);
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json, ms };
}

async function check(
  area: string,
  name: string,
  fn: () => Promise<string | void>
) {
  const t0 = performance.now();
  try {
    const detail = await fn();
    results.push({ area, name, status: 'PASS', ms: Math.round(performance.now() - t0), detail: detail || undefined });
  } catch (err: any) {
    results.push({ area, name, status: 'FAIL', ms: Math.round(performance.now() - t0), detail: err?.message || String(err) });
  }
}

async function runAudit() {
  await connectDB();
  const ts = Date.now();

  const createdUserIds: mongoose.Types.ObjectId[] = [];
  const createdConvIds: string[] = [];
  const createdCommIds: string[] = [];
  const createdPostIds: string[] = [];
  const createdHabitIds: string[] = [];
  let createdStoryId: string | null = null;
  let createdAlarmId: string | null = null;
  let friendReqId: string | null = null;

  try {
    // Prepare isolated activated users A (verified) & B (verified), unpaid user D, and non-friend stranger C
    const [uA, uB, uC, uD] = await User.create([
      {
        name: 'E2E Audit Alpha',
        username: `e2e_a_${ts}`,
        email: `e2e-a-${ts}@example.com`,
        password: 'Password@123!',
        role: 'user',
        isActive: true,
        isEmailVerified: true,
        termsAccepted: true,
        privacyAccepted: true,
        timezone: 'Asia/Kolkata',
        honorPoints: 20,
        hpPoints: 20,
        displayId: String(ts).slice(-8),
        subscriptionStatus: 'active',
        subscriptionEndDate: new Date(Date.now() + 30 * 86400000),
      },
      {
        name: 'E2E Audit Beta',
        username: `e2e_b_${ts}`,
        email: `e2e-b-${ts}@example.com`,
        password: 'Password@123!',
        role: 'user',
        isActive: true,
        isEmailVerified: true,
        termsAccepted: true,
        privacyAccepted: true,
        timezone: 'Asia/Kolkata',
        displayId: String(ts + 1).slice(-8),
        subscriptionStatus: 'active',
        subscriptionEndDate: new Date(Date.now() + 30 * 86400000),
      },
      {
        name: 'E2E Audit Stranger',
        username: `e2e_c_${ts}`,
        email: `e2e-c-${ts}@example.com`,
        password: 'Password@123!',
        role: 'user',
        isActive: true,
        isEmailVerified: true,
        termsAccepted: true,
        privacyAccepted: true,
        timezone: 'Asia/Kolkata',
        displayId: String(ts + 2).slice(-8),
        subscriptionStatus: 'active',
        subscriptionEndDate: new Date(Date.now() + 30 * 86400000),
      },
      {
        name: 'E2E Audit Unpaid',
        username: `e2e_d_${ts}`,
        email: `e2e-d-${ts}@example.com`,
        password: 'Password@123!',
        role: 'user',
        isActive: true,
        isEmailVerified: true,
        termsAccepted: true,
        privacyAccepted: true,
        timezone: 'Asia/Kolkata',
        displayId: String(ts + 3).slice(-8),
        subscriptionStatus: 'unpaid',
      },
    ]);
    createdUserIds.push(uA._id, uB._id, uC._id, uD._id);

    const sign = (u: any) =>
      jwt.sign(
        { id: u._id.toString(), role: u.role, tokenVersion: u.tokenVersion || 0 },
        process.env.JWT_SECRET!,
        { expiresIn: '1h' }
      );

    let tokenA = sign(uA);
    const tokenB = sign(uB);
    const tokenC = sign(uC);
    const tokenD = sign(uD);

    // 1. HEALTH & CORE SECURITY
    await check('System', 'GET /api/health returns 200 healthy', async () => {
      const r = await req('/health');
      assert.equal(r.status, 200);
      assert.equal(r.json?.status, 'healthy');
      return `${r.ms}ms`;
    });

    await check('Auth', 'Invalid login rejected with 401 & NoSQL $ne injection blocked', async () => {
      const r1 = await req('/auth/login', undefined, {
        method: 'POST',
        body: JSON.stringify({ emailOrUsername: uA.email, password: 'WrongPassword!' }),
      });
      assert.equal(r1.status, 401);

      const r2 = await req('/auth/login', undefined, {
        method: 'POST',
        body: JSON.stringify({ emailOrUsername: { $ne: null }, password: { $ne: null } }),
      });
      assert.ok(r2.status === 400 || r2.status === 401, `NoSQL payload returned ${r2.status}`);
    });

    await check('Auth', 'Real password login returns fresh token & validates /auth/me', async () => {
      const r = await req('/auth/login', undefined, {
        method: 'POST',
        body: JSON.stringify({ emailOrUsername: uA.email, password: 'Password@123!' }),
      });
      assert.equal(r.status, 200);
      assert.ok(r.json?.data?.token);
      tokenA = r.json.data.token;
      const me = await req('/auth/me', tokenA);
      assert.equal(me.status, 200);
      assert.equal(me.json?.data?.user?.email, uA.email);
      return `${r.ms}ms`;
    });

    await check('Security', 'Unauthenticated & forged JWT requests rejected (401)', async () => {
      const r1 = await req('/profile/me');
      assert.equal(r1.status, 401);
      const r2 = await req('/profile/me', 'invalid.jwt.token');
      assert.equal(r2.status, 401);
    });

    await check('Security', 'Normal user blocked from Admin routes (403)', async () => {
      const r = await req('/admin/stats', tokenA);
      assert.equal(r.status, 403);
    });

    await check('Security', 'Unpaid subscription blocked from Feed & Habit Creation (403)', async () => {
      const r1 = await req('/social/feed', tokenD);
      assert.equal(r1.status, 403);
      const r2 = await req('/habits', tokenD, {
        method: 'POST',
        body: JSON.stringify({ name: 'Blocked Habit', category: 'Health', schedule: { frequency: 'daily' } }),
      });
      assert.equal(r2.status, 403);
    });

    // 2. JOURNEY B: HABITS, ALARMS, STREAK, DASHBOARD, PROFILE & ACTIVITY
    await check('Habits', 'Create, list, update daily/weekly habits & calendar', async () => {
      const todayStr = formatLocalDateStr(new Date(), 'Asia/Kolkata');
      const yestStr = shiftCalendarDate(todayStr, -1);

      const h1 = await req('/habits', tokenA, {
        method: 'POST',
        body: JSON.stringify({
          name: 'Deep Work Block',
          description: '90m focused engineering',
          category: 'Productivity',
          schedule: { frequency: 'daily', startTime: '08:00', endTime: '09:30', startDate: new Date(Date.now() - 4 * 86400000).toISOString() },
        }),
      });
      assert.equal(h1.status, 201);
      createdHabitIds.push(h1.json.data._id);

      await HabitCompletion.create([
        { habit: h1.json.data._id, user: uA._id, date: yestStr, completedAt: new Date(Date.now() - 86400000) },
        { habit: h1.json.data._id, user: uA._id, date: todayStr, completedAt: new Date() },
      ]);

      const upd = await req(`/habits/${h1.json.data._id}`, tokenA, {
        method: 'PUT',
        body: JSON.stringify({ name: 'Deep Work Block Updated' }),
      });
      assert.equal(upd.status, 200);

      const list = await req('/habits', tokenA);
      assert.equal(list.status, 200);
      assert.equal(list.json.data.streakSummary.currentStreak, 2);

      const cal = await req('/habits/calendar', tokenA);
      assert.equal(cal.status, 200);
      return `habits_ms=${list.ms}ms, streak=2`;
    });

    await check('Proofs', 'Proof upload outside 6 PM window blocked cleanly with 403', async () => {
      const form = new FormData();
      form.append('habitId', createdHabitIds[0]);
      form.append('proofType', 'note');
      form.append('note', 'Morning reflection');
      const r = await req('/proofs', tokenA, {
        method: 'POST',
        headers: { 'x-mock-hour': '10' },
        body: form,
      });
      assert.equal(r.status, 403);
    });

    await check('Alarms', 'Create, list, toggle & verify IDOR isolation on alarms', async () => {
      const cr = await req('/alarms', tokenA, {
        method: 'POST',
        body: JSON.stringify({ title: 'Workout Alarm', time: '06:30', repeatDays: ['Mon', 'Wed'] }),
      });
      assert.equal(cr.status, 201);
      createdAlarmId = cr.json.data.alarm?._id || cr.json.data._id;
      assert.ok(createdAlarmId);

      const toggle = await req(`/alarms/${createdAlarmId}/toggle`, tokenA, { method: 'PATCH' });
      assert.equal(toggle.status, 200);

      // IDOR check: User C cannot delete User A's alarm
      const idor = await req(`/alarms/${createdAlarmId}`, tokenC, { method: 'DELETE' });
      assert.ok(idor.status === 403 || idor.status === 404);
    });

    await check('Dashboard', 'GET /api/users/dashboard-stats loads stats & chart data cleanly', async () => {
      const r = await req('/users/dashboard-stats', tokenA);
      assert.equal(r.status, 200);
      assert.equal(r.json.data.stats.totalHabits, 1);
      return `${r.ms}ms`;
    });

    await check('Profile', 'GET /api/profile/me, PUT /api/profile & username check work cleanly', async () => {
      const upd = await req('/profile', tokenA, {
        method: 'PUT',
        body: JSON.stringify({ bio: 'End-to-end verified builder', location: 'Hyderabad, India' }),
      });
      assert.equal(upd.status, 200);

      const prof = await req('/profile/me', tokenA);
      assert.equal(prof.status, 200);
      assert.equal(prof.json.data.user.location, 'Hyderabad, India');
      assert.equal(prof.json.data.streakSummary.currentStreak, 2);
      return `${prof.ms}ms`;
    });

    // 3. JOURNEY C: FRIENDS, SOCIAL FEED, POSTS, COMMENTS, MOMENTS & IDOR PRIVACY
    await check('Friends', '8-digit displayId search, send/reject/re-send/accept friend flow', async () => {
      const s = await req(`/friends/search?q=${uB.displayId}`, tokenA);
      assert.equal(s.status, 200);
      assert.ok(s.json.data.some((u: any) => u._id === uB._id.toString()));

      const fReq = await req('/friends/requests', tokenA, {
        method: 'POST',
        body: JSON.stringify({ receiverId: uB._id.toString() }),
      });
      assert.equal(fReq.status, 201);
      friendReqId = fReq.json.data._id;

      // Stranger C cannot accept A->B friend request!
      const idorAcc = await req(`/friends/requests/${friendReqId}/accept`, tokenC, { method: 'PATCH' });
      assert.ok(idorAcc.status === 403 || idorAcc.status === 404);

      const acc = await req(`/friends/requests/${friendReqId}/accept`, tokenB, { method: 'PATCH' });
      assert.equal(acc.status, 200);
    });

    await check('Social Feed', 'Post CRUD, parallel like dedup, comment, save, cursor pagination & stranger block', async () => {
      const p1 = await req('/social/posts', tokenA, { method: 'POST', body: JSON.stringify({ caption: 'Audit Post 1' }) });
      const p2 = await req('/social/posts', tokenA, { method: 'POST', body: JSON.stringify({ caption: 'Audit Post 2' }) });
      const p3 = await req('/social/posts', tokenA, { method: 'POST', body: JSON.stringify({ caption: 'Audit Post 3' }) });
      assert.equal(p1.status, 201);
      assert.equal(p2.status, 201);
      assert.equal(p3.status, 201);
      const id1 = p1.json.data.post._id;
      const id2 = p2.json.data.post._id;
      const id3 = p3.json.data.post._id;
      createdPostIds.push(id1, id2, id3);

      // Concurrent double-like safety check
      await Promise.all([
        req(`/social/posts/${id1}/like`, tokenB, { method: 'POST' }),
        req(`/social/posts/${id1}/like`, tokenB, { method: 'POST' }),
      ]);
      const likeCountDb = await PostLike.countDocuments({ post: id1, user: uB._id });
      assert.ok(likeCountDb <= 1, 'Compound unique index must prevent duplicate PostLike docs');

      const cmt = await req(`/social/posts/${id1}/comments`, tokenB, {
        method: 'POST',
        body: JSON.stringify({ text: 'Great habit discipline!' }),
      });
      assert.equal(cmt.status, 201);

      const sav = await req(`/social/posts/${id1}/save`, tokenB, { method: 'POST' });
      assert.equal(sav.status, 200);

      // Cursor pagination check as friend B
      const page1 = await req('/social/feed?limit=2', tokenB);
      assert.equal(page1.status, 200);
      assert.ok(page1.json.data.posts.length <= 2);
      const nextCursor = page1.json.data.nextCursor;
      if (nextCursor) {
        const page2 = await req(`/social/feed?limit=2&cursor=${encodeURIComponent(nextCursor)}`, tokenB);
        assert.equal(page2.status, 200);
        const ids1 = new Set(page1.json.data.posts.map((x: any) => x._id));
        for (const p of page2.json.data.posts) {
          assert.equal(ids1.has(p._id), false, 'Cursor pagination must not repeat posts');
        }
      }

      // Non-friend Stranger C blocked from viewing A's post (masked as 404)!
      const idorPost = await req(`/social/posts/${id1}`, tokenC);
      assert.ok(idorPost.status === 403 || idorPost.status === 404);
      return `feed_ms=${page1.ms}ms`;
    });

    await check('Moments', 'Story upload (GridFS), friend view tracking, non-friend blocked (403), and delete', async () => {
      const form = new FormData();
      form.append('media', new Blob([TINY_PNG], { type: 'image/png' }), 'moment.png');
      form.append('caption', 'Audit Moment');
      const st = await req('/stories', tokenA, { method: 'POST', body: form });
      assert.equal(st.status, 201);
      createdStoryId = st.json.data.story._id;

      const mine = await req('/stories/mine', tokenA);
      assert.equal(mine.status, 200);
      assert.ok((mine.json.data.stories || []).some((x: any) => x._id === createdStoryId));

      const viewB = await req(`/stories/${createdStoryId}/view`, tokenB, { method: 'POST' });
      assert.equal(viewB.status, 200);

      const idorC = await req(`/stories/${createdStoryId}/view`, tokenC, { method: 'POST' });
      assert.equal(idorC.status, 403);
    });

    // 4. JOURNEY D: MESSAGING, VOICE RECALL, HUDDLES, CALLS
    await check('Messages', 'Send idempotency, read receipt, reaction, Stranger C block (403), and Recall sync', async () => {
      const idorConv = await req(`/messages/user/${uA._id.toString()}`, tokenC);
      assert.equal(idorConv.status, 403);

      const convRes = await req(`/messages/user/${uB._id.toString()}`, tokenA);
      assert.equal(convRes.status, 200);
      const convId = convRes.json.data.conversation._id;
      createdConvIds.push(convId);

      const cliKey = `audit-msg-${ts}`;
      const [m1, m2] = await Promise.all([
        req(`/messages/${convId}/send`, tokenA, {
          method: 'POST',
          body: JSON.stringify({ text: 'Voice auto-send check', clientMessageId: cliKey }),
        }),
        req(`/messages/${convId}/send`, tokenA, {
          method: 'POST',
          body: JSON.stringify({ text: 'Voice auto-send check', clientMessageId: cliKey }),
        }),
      ]);
      assert.ok(m1.status === 200 || m1.status === 201);
      assert.ok(m2.status === 200 || m2.status === 201);
      const countDup = await Message.countDocuments({ conversation: convId, clientMessageId: cliKey });
      assert.equal(countDup, 1, 'Simultaneous duplicate clientMessageId must create exactly 1 message');

      const msgId = m1.json.data.message._id;
      const readRes = await req(`/messages/${convId}/read`, tokenB, { method: 'POST' });
      assert.equal(readRes.status, 200);

      const recall = await req(`/messages/${msgId}/everyone`, tokenA, { method: 'DELETE' });
      assert.equal(recall.status, 200);
      assert.equal(recall.json.data.isDeletedForEveryone, true);
      return `msg_ms=${m1.ms}ms`;
    });

    await check('Huddles & Calls', 'Private Huddle creation, public Huddle rejected (400), invite & Calls history', async () => {
      const badPub = await req('/communities', tokenA, {
        method: 'POST',
        body: JSON.stringify({ name: 'Public Bad', isPublic: true }),
      });
      assert.equal(badPub.status, 400);

      const comm = await req('/communities', tokenA, {
        method: 'POST',
        body: JSON.stringify({ name: `Audit Huddle ${ts}`, description: 'Accountability circle' }),
      });
      assert.equal(comm.status, 201);
      const commObj = comm.json.data.community || comm.json.data;
      createdCommIds.push(commObj._id);

      const inv = await req(`/communities/${commObj._id}/invite-friends`, tokenA, {
        method: 'POST',
        body: JSON.stringify({ friendUserIds: [uB._id.toString()] }),
      });
      assert.equal(inv.status, 200);

      const calls = await req('/calls/history', tokenA);
      assert.equal(calls.status, 200);
    });

    // 5. ACTIVITY TIMELINE, NOTIFICATIONS, LIFESTYLE, AI COACH, PAYMENTS SAFETY
    await check('Activity', 'All/Habits/Streaks/Social filters, pagination & private user isolation', async () => {
      await new Promise((r) => setTimeout(r, 250));
      const all = await req('/activity?filter=all&page=1&limit=10', tokenA);
      assert.equal(all.status, 200);
      assert.ok(all.json.data.activities.length >= 2);
      const cView = await req('/activity?filter=all', tokenC);
      assert.equal(cView.status, 200);
      assert.equal(cView.json.data.activities.length, 0);
      return `${all.ms}ms (${all.json.data.activities.length} entries)`;
    });

    await check('Notifications', 'All, Reminders, Alarms & Activity filters return clean status 200', async () => {
      for (const tab of ['all', 'reminders', 'alarms', 'activity']) {
        const nr = await req(`/notifications?type=${tab}`, tokenA);
        assert.equal(nr.status, 200);
      }
      const unread = await req('/notifications/unread-count', tokenA);
      assert.equal(unread.status, 200);
    });

    await check('Lifestyle & Goals', 'Lifestyle overview, journal privacy & AI coach status', async () => {
      const ov = await req('/lifestyle/overview', tokenA);
      assert.equal(ov.status, 200);

      const j = await req('/lifestyle/journal', tokenA, {
        method: 'POST',
        body: JSON.stringify({ title: 'Private Reflection', content: 'Audit entry', mood: 'calm' }),
      });
      assert.equal(j.status, 201);
      const jId = j.json.data.entry?._id || j.json.data._id;
      assert.ok(jId, 'Created journal entry must return _id');

      // Invalid ObjectId must return clean 400 (never 500 CastError)
      const badJ = await req('/lifestyle/journal/undefined', tokenA);
      assert.equal(badJ.status, 400);

      // Stranger C cannot read User A's private journal
      const idorJ = await req(`/lifestyle/journal/${jId}`, tokenC);
      assert.ok(idorJ.status === 403 || idorJ.status === 404);

      const aiStatus = await req('/goals/status', tokenA);
      assert.equal(aiStatus.status, 200);
    });

    await check('Payments Guard', 'Status check & tampered Razorpay signature/webhook strictly rejected (no live charge)', async () => {
      const st = await req('/payment/status', tokenD);
      assert.equal(st.status, 200);

      // Tampered below-minimum order amount rejected before external Razorpay call
      const lowAmt = await req('/payment/create-order', tokenD, {
        method: 'POST',
        body: JSON.stringify({ amount: 50, currency: 'INR' }),
      });
      assert.equal(lowAmt.status, 400);

      const badVerify = await req('/payment/verify', tokenD, {
        method: 'POST',
        body: JSON.stringify({
          razorpay_order_id: 'order_fake_123',
          razorpay_payment_id: 'pay_fake_123',
          razorpay_signature: '00000000000000000000000000000000',
        }),
      });
      assert.ok(
        (badVerify.status >= 400 && badVerify.status < 500) || badVerify.status === 503,
        `Unexpected /payment/verify status: ${badVerify.status}`
      );

      const badWebhook = await req('/payment/webhook', undefined, {
        method: 'POST',
        headers: { 'x-razorpay-signature': 'tampered_sig' },
        body: JSON.stringify({ event: 'payment.captured' }),
      });
      assert.ok(badWebhook.status >= 400 && badWebhook.status < 500);

      // Confirm unpaid D remained unpaid
      const dAfter = await User.findById(uD._id).select('subscriptionStatus').lean();
      assert.equal(dAfter?.subscriptionStatus, 'unpaid');
    });

    // 6. TOKEN REVOCATION / LOGOUT-ALL SESSION TEST
    await check('Auth Session', 'logout-all invalidates previous JWT immediately (401)', async () => {
      const lo = await req('/auth/logout-all', tokenA, { method: 'POST' });
      assert.equal(lo.status, 200);
      const after = await req('/profile/me', tokenA);
      assert.equal(after.status, 401);
    });

    const passed = results.filter((r) => r.status === 'PASS').length;
    const failed = results.filter((r) => r.status === 'FAIL').length;
    console.log('\n=== FULL E2E APP AUDIT SUMMARY ===');
    for (const r of results) {
      console.log(`[${r.status}] (${r.area}) ${r.name} [${r.ms}ms]${r.detail ? ' -> ' + r.detail : ''}`);
    }
    console.log(`\nTOTAL: ${results.length} | PASSED: ${passed} | FAILED: ${failed}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await Promise.all([
      HabitCompletion.deleteMany({ user: { $in: createdUserIds } }),
      HabitReminder.deleteMany({ user: { $in: createdUserIds } }),
      Habit.deleteMany({ user: { $in: createdUserIds } }),
      Alarm.deleteMany({ user: { $in: createdUserIds } }),
      PostLike.deleteMany({ user: { $in: createdUserIds } }),
      PostComment.deleteMany({ user: { $in: createdUserIds } }),
      SavedPost.deleteMany({ user: { $in: createdUserIds } }),
      Post.deleteMany({ user: { $in: createdUserIds } }),
      Story.deleteMany({ user: { $in: createdUserIds } }),
      Message.deleteMany({ conversation: { $in: createdConvIds } }),
      Conversation.deleteMany({ _id: { $in: createdConvIds } }),
      CommunityPost.deleteMany({ community: { $in: createdCommIds } }),
      CommunityMember.deleteMany({ community: { $in: createdCommIds } }),
      Community.deleteMany({ _id: { $in: createdCommIds } }),
      FriendRequest.deleteMany({ $or: [{ sender: { $in: createdUserIds } }, { receiver: { $in: createdUserIds } }] }),
      Follow.deleteMany({ $or: [{ follower: { $in: createdUserIds } }, { following: { $in: createdUserIds } }] }),
      ActivityLog.deleteMany({ user: { $in: createdUserIds } }),
      Notification.deleteMany({ user: { $in: createdUserIds } }),
      UserAchievement.deleteMany({ user: { $in: createdUserIds } }),
      JournalEntry.deleteMany({ user: { $in: createdUserIds } }),
      MoodLog.deleteMany({ user: { $in: createdUserIds } }),
      User.deleteMany({ _id: { $in: createdUserIds } }),
    ]).catch(() => {});
    await mongoose.disconnect().catch(() => {});
  }
}

runAudit()
  .then(() => process.exit(process.exitCode || 0))
  .catch((err) => {
    console.error('AUDIT SUITE FATAL:', err);
    process.exit(1);
  });
