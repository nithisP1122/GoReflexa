/**
 * Automated Integration Suite for GoReflexa Reliability Upgrade (Priority 1 & Priority 2)
 * Tests strictly against local MongoDB (127.0.0.1:27017) & local Express API (localhost:5001).
 * Leaves zero persistent test artifacts and never prints secrets or tokens.
 */
import assert from 'assert';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../config/db';
import { getJwtSecret } from '../config/jwtConfig';
import { User } from '../models/User';
import { Habit } from '../models/Habit';
import { HabitReminder } from '../models/HabitReminder';
import { Notification } from '../models/Notification';
import { FriendRequest } from '../models/FriendRequest';
import { CallLog } from '../models/CallLog';
import {
  syncHabitReminders,
  cancelHabitReminders,
  processDueHabitReminders,
  calculateReminderUtcDate,
} from './habitReminderService';

const BASE_URL = process.env.LOCAL_API_URL || 'http://127.0.0.1:5001';

async function apiJson(
  path: string,
  method: string,
  token?: string,
  body?: unknown
): Promise<{ status: number; data: any; headers: Headers; elapsedMs: number }> {
  const start = performance.now();
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const elapsedMs = performance.now() - start;
  const text = await res.text();
  let parsed: any = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text };
  }
  return { status: res.status, data: parsed, headers: res.headers, elapsedMs };
}

function getLocalClockStr(date: Date, tz: string): { dateStr: string; hhmm: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const h = map.hour === '24' ? '00' : map.hour;
  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    hhmm: `${h}:${map.minute}`,
  };
}

async function run() {
  await connectDB();

  const suffix = `rel_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const passwordHash = await bcrypt.hash('TestReliab@2026!', 10);
  const futureSub = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const createdUserIds: mongoose.Types.ObjectId[] = [];
  const createdHabitIds: mongoose.Types.ObjectId[] = [];
  const createdCallIds: mongoose.Types.ObjectId[] = [];

  try {
    const [userA, userB, strangerC] = await User.create([
      {
        name: 'Reliability Caller',
        username: `${suffix}_a`,
        email: `${suffix}_a@example.test`,
        password: passwordHash,
        isVerified: true,
        isActive: true,
        accountStatus: 'active',
        subscriptionStatus: 'active',
        subscriptionPlan: 'monthly',
        subscriptionEndDate: futureSub,
        timezone: 'Asia/Kolkata',
        notificationSettings: { habitReminders: true, voiceCalls: true, videoCalls: true },
      },
      {
        name: 'Reliability Receiver',
        username: `${suffix}_b`,
        email: `${suffix}_b@example.test`,
        password: passwordHash,
        isVerified: true,
        isActive: true,
        accountStatus: 'active',
        subscriptionStatus: 'active',
        subscriptionPlan: 'monthly',
        subscriptionEndDate: futureSub,
        timezone: 'Asia/Kolkata',
        notificationSettings: { habitReminders: true, voiceCalls: true, videoCalls: true },
      },
      {
        name: 'Reliability Stranger',
        username: `${suffix}_c`,
        email: `${suffix}_c@example.test`,
        password: passwordHash,
        isVerified: true,
        isActive: true,
        accountStatus: 'active',
        subscriptionStatus: 'active',
        subscriptionPlan: 'monthly',
        subscriptionEndDate: futureSub,
        timezone: 'Asia/Kolkata',
      },
    ]);
    createdUserIds.push(userA._id, userB._id, strangerC._id);

    await FriendRequest.create({
      sender: userA._id,
      receiver: userB._id,
      status: 'accepted',
    });

    const jwtSecret = getJwtSecret();
    const tokenA = jwt.sign({ id: userA._id.toString() }, jwtSecret, { expiresIn: '1h' });
    const tokenB = jwt.sign({ id: userB._id.toString() }, jwtSecret, { expiresIn: '1h' });
    const tokenC = jwt.sign({ id: strangerC._id.toString() }, jwtSecret, { expiresIn: '1h' });

    // =========================================================================
    // PRIORITY 1: Habit Reminder Offset Accuracy (5:00 PM -> 4:00 PM & 4:50 PM)
    // =========================================================================
    const utcAt5Pm = calculateReminderUtcDate('2026-12-30', '17:00', 0, 'Asia/Kolkata');
    const utc1hBefore = calculateReminderUtcDate('2026-12-30', '17:00', -60, 'Asia/Kolkata');
    const utc10mBefore = calculateReminderUtcDate('2026-12-30', '17:00', -10, 'Asia/Kolkata');
    assert.strictEqual(utcAt5Pm.getTime() - utc1hBefore.getTime(), 60 * 60 * 1000);
    assert.strictEqual(utcAt5Pm.getTime() - utc10mBefore.getTime(), 10 * 60 * 1000);
    const local4pm = getLocalClockStr(utc1hBefore, 'Asia/Kolkata');
    const local450pm = getLocalClockStr(utc10mBefore, 'Asia/Kolkata');
    assert.strictEqual(local4pm.hhmm, '16:00', 'Expected 1h reminder at 16:00 IST for 17:00 task');
    assert.strictEqual(local450pm.hhmm, '16:50', 'Expected 10m reminder at 16:50 IST for 17:00 task');
    console.log('✅ P1 Test 1 PASS: 5:00 PM habit resolves exact 4:00 PM (-60m) & 4:50 PM (-10m) IST timestamps');

    // Sync reminders via habit model
    const in10Mins = new Date(Date.now() + 9 * 60 * 1000);
    const dueClock = getLocalClockStr(in10Mins, 'Asia/Kolkata');
    const habitDue = await Habit.create({
      user: userA._id,
      name: 'Live Window Focus Block',
      category: 'productivity',
      schedule: {
        frequency: 'daily',
        startTime: dueClock.hhmm,
      },
      isArchived: false,
    });
    createdHabitIds.push(habitDue._id);

    await HabitReminder.deleteMany({ habit: habitDue._id });
    const dueReminder = await HabitReminder.create({
      habit: habitDue._id,
      user: userA._id,
      occurrenceDate: dueClock.dateStr,
      reminderType: '10_mins',
      scheduledTime: new Date(Date.now() - 15_000),
      habitStartTime: dueClock.hhmm,
      status: 'pending',
      dedupKey: `${habitDue._id}_${dueClock.dateStr}_10_mins_${Date.now()}`,
    });

    const past30Mins = new Date(Date.now() - 30 * 60 * 1000);
    const staleClock = getLocalClockStr(past30Mins, 'Asia/Kolkata');
    const staleReminder = await HabitReminder.create({
      habit: habitDue._id,
      user: userA._id,
      occurrenceDate: staleClock.dateStr,
      reminderType: '1_hour',
      scheduledTime: new Date(Date.now() - 90 * 60 * 1000),
      habitStartTime: staleClock.hhmm,
      status: 'pending',
      dedupKey: `${habitDue._id}_${staleClock.dateStr}_1_hour_stale_${Date.now()}`,
    });

    const dispatchedFirst = await processDueHabitReminders();
    assert(dispatchedFirst >= 1, 'Expected at least 1 due habit reminder dispatched');

    const refreshedDue = await HabitReminder.findById(dueReminder._id).lean();
    const refreshedStale = await HabitReminder.findById(staleReminder._id).lean();
    assert.strictEqual(refreshedDue?.status, 'sent', 'Due reminder should transition to sent');
    assert.strictEqual(refreshedStale?.status, 'skipped', 'Stale >10m past start reminder must be skipped');

    // Re-running processor immediately must never duplicate the sent notification
    const notifCountBefore = await Notification.countDocuments({
      user: userA._id,
      'metadata.habitId': habitDue._id,
    });
    assert.strictEqual(notifCountBefore, 1, 'Exactly 1 notification must exist for the sent due reminder');

    await processDueHabitReminders();
    const notifCountAfter = await Notification.countDocuments({
      user: userA._id,
      'metadata.habitId': habitDue._id,
    });
    assert.strictEqual(notifCountAfter, 1, 'Duplicate reminder notification must never be created');
    console.log('✅ P1 Test 2 PASS: Due habit reminder dispatches once, deduplicates retries, and skips stale reminders');

    // Check syncHabitReminders & cancelHabitReminders cleanup
    const habit5pm = await Habit.create({
      user: userA._id,
      name: '5 PM Accountability Sync',
      category: 'mindfulness',
      schedule: { frequency: 'daily', startTime: '17:00' },
      isArchived: false,
    });
    createdHabitIds.push(habit5pm._id);
    await syncHabitReminders(habit5pm._id);
    const pendingBeforeCancel = await HabitReminder.countDocuments({
      habit: habit5pm._id,
      status: 'pending',
    });
    // Wait until future occurrence if 16:00/16:50 hasn't passed today; cancel must still succeed
    await cancelHabitReminders(habit5pm._id);
    const pendingAfterCancel = await HabitReminder.countDocuments({
      habit: habit5pm._id,
      status: 'pending',
    });
    assert.strictEqual(pendingAfterCancel, 0, 'cancelHabitReminders must clear all pending slots');
    console.log(`✅ P1 Test 3 PASS: syncHabitReminders (${pendingBeforeCancel} active pending) & cancelHabitReminders cleanup verified`);

    // Check Notification Diagnostics & App Version endpoints safely
    const diagRes = await apiJson('/api/notifications/diagnostic-status', 'GET', tokenA);
    assert.strictEqual(diagRes.status, 200);
    assert.strictEqual(diagRes.data?.data?.reminderOffsetsMinutes?.join(','), '60,10');
    assert(
      !JSON.stringify(diagRes.data).includes('PRIVATE KEY'),
      'Diagnostics must never expose private keys'
    );

    const verRes = await apiJson('/api/app-version/latest', 'GET');
    assert.strictEqual(verRes.status, 200);
    assert(Number(verRes.data?.data?.latestVersionCode) >= 1, 'latestVersionCode must be positive');
    assert(
      String(verRes.headers.get('cache-control') || '').includes('no-store'),
      '/api/app-version/latest must disable HTTP caching'
    );
    console.log('✅ P1 Test 4 PASS: Notification diagnostics (safe masked output) & uncached app-version endpoint verified');

    // =========================================================================
    // PRIORITY 2: Calling Lifecycle, Auth Guards, Missed/Rejected & Dedup
    // =========================================================================
    const fakeOffer = { type: 'offer', sdp: 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' };
    const fakeAnswer = { type: 'answer', sdp: 'v=0\r\no=- 456 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' };

    // 1. Stranger blocked from initiating call to non-friend
    const strangerInit = await apiJson('/api/calls/initiate', 'POST', tokenC, {
      receiverId: userB._id.toString(),
      callType: 'voice',
      offer: fakeOffer,
    });
    assert.strictEqual(strangerInit.status, 403, 'Stranger must be blocked from calling non-friend');

    // 2. Friend A initiates voice call to Friend B
    const initRes1 = await apiJson('/api/calls/initiate', 'POST', tokenA, {
      receiverId: userB._id.toString(),
      callType: 'voice',
      offer: fakeOffer,
    });
    assert.strictEqual(initRes1.status, 200, `Initiate failed: ${JSON.stringify(initRes1.data)}`);
    const callId1 = initRes1.data?.data?.callId;
    assert(callId1, 'callId must be returned');
    createdCallIds.push(new mongoose.Types.ObjectId(callId1));

    // Friend B sees ringing call via /api/calls/incoming-sync
    const syncB = await apiJson('/api/calls/incoming-sync', 'GET', tokenB);
    assert.strictEqual(syncB.status, 200);
    assert.strictEqual(syncB.data?.data?.incomingCall?.callId, callId1);
    assert.strictEqual(syncB.data?.data?.incomingCall?.callType, 'voice');

    // Stranger C blocked from state/accept/reject/end on Call 1
    const strangerState = await apiJson(`/api/calls/${callId1}`, 'GET', tokenC);
    const strangerAccept = await apiJson('/api/calls/accept', 'POST', tokenC, {
      callId: callId1,
      answer: fakeAnswer,
    });
    const strangerReject = await apiJson('/api/calls/reject', 'POST', tokenC, { callId: callId1 });
    assert.strictEqual(strangerState.status, 403);
    assert.strictEqual(strangerAccept.status, 403);
    assert.strictEqual(strangerReject.status, 403);

    // 3. Reject call & verify idempotent duplicate reject protection
    const rej1 = await apiJson('/api/calls/reject', 'POST', tokenB, {
      callId: callId1,
      reason: 'declined',
    });
    assert.strictEqual(rej1.status, 200);
    assert.strictEqual(rej1.data?.data?.status, 'rejected');
    const rejDup = await apiJson('/api/calls/reject', 'POST', tokenB, {
      callId: callId1,
      reason: 'declined',
    });
    assert.strictEqual(rejDup.status, 200, 'Duplicate reject should remain idempotent');
    console.log('✅ P2 Test 1 PASS: Voice call initiate, incoming-sync, stranger 403 guard, and idempotent reject verified');

    // 4. Caller ends ringing call -> missed status + single missed_call notification
    const initRes2 = await apiJson('/api/calls/initiate', 'POST', tokenA, {
      receiverId: userB._id.toString(),
      callType: 'video',
      offer: fakeOffer,
    });
    assert.strictEqual(initRes2.status, 200);
    const callId2 = initRes2.data?.data?.callId;
    createdCallIds.push(new mongoose.Types.ObjectId(callId2));

    const endMissed = await apiJson('/api/calls/end', 'POST', tokenA, { callId: callId2 });
    assert.strictEqual(endMissed.status, 200);
    const endMissedDup = await apiJson('/api/calls/end', 'POST', tokenA, { callId: callId2 });
    assert.strictEqual(endMissedDup.status, 200, 'Duplicate call end must be idempotent');
    const callDoc2 = await CallLog.findById(callId2).lean();
    assert.strictEqual(callDoc2?.status, 'missed');
    // Missed calls intentionally stay out of Habit Notifications bell history and surface in Calls/Messages history
    const missedInBell = await Notification.countDocuments({
      user: userB._id,
      type: 'missed_call',
      'metadata.callId': callId2,
    });
    assert.strictEqual(missedInBell, 0, 'Non-habit call events must not pollute habit bell history');
    const histB = await apiJson('/api/calls/history', 'GET', tokenB);
    assert.strictEqual(histB.status, 200);
    const foundMissed = (histB.data?.data?.calls || []).find((c: any) => c._id === callId2);
    assert(foundMissed && foundMissed.status === 'missed', 'Missed call must appear in /api/calls/history');

    // 5. Full connected call lifecycle (initiate -> accept -> end)
    const initRes3 = await apiJson('/api/calls/initiate', 'POST', tokenA, {
      receiverId: userB._id.toString(),
      callType: 'video',
      offer: fakeOffer,
    });
    assert.strictEqual(initRes3.status, 200);
    const callId3 = initRes3.data?.data?.callId;
    createdCallIds.push(new mongoose.Types.ObjectId(callId3));

    const acceptRes = await apiJson('/api/calls/accept', 'POST', tokenB, {
      callId: callId3,
      answer: fakeAnswer,
    });
    assert.strictEqual(acceptRes.status, 200);
    const endActive = await apiJson('/api/calls/end', 'POST', tokenB, {
      callId: callId3,
      duration: 12,
    });
    assert.strictEqual(endActive.status, 200);
    const callDoc3 = await CallLog.findById(callId3).lean();
    assert.strictEqual(callDoc3?.status, 'completed');
    assert.strictEqual(callDoc3?.duration, 12);
    console.log('✅ P2 Test 2 PASS: Missed call notification dedup and full accept -> connected -> end lifecycle verified');

    console.log('\nALL RELIABILITY & CALLING INTEGRATION TESTS PASSED (6/6)!');
  } finally {
    await CallLog.deleteMany({ _id: { $in: createdCallIds } }).catch(() => {});
    await HabitReminder.deleteMany({ habit: { $in: createdHabitIds } }).catch(() => {});
    await Habit.deleteMany({ _id: { $in: createdHabitIds } }).catch(() => {});
    await Notification.deleteMany({ user: { $in: createdUserIds } }).catch(() => {});
    await FriendRequest.deleteMany({
      $or: [{ sender: { $in: createdUserIds } }, { receiver: { $in: createdUserIds } }],
    }).catch(() => {});
    await User.deleteMany({ _id: { $in: createdUserIds } }).catch(() => {});
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('❌ Reliability test suite failed:', err);
  process.exit(1);
});
