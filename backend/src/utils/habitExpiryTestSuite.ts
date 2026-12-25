import dotenv from 'dotenv';
dotenv.config();

import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import express from 'express';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { Habit } from '../models/Habit';
import { HabitCompletion } from '../models/HabitCompletion';
import { HabitReminder } from '../models/HabitReminder';
import jwt from 'jsonwebtoken';
import habitRoutes from '../routes/habitRoutes';
import proofRoutes from '../routes/proofRoutes';
import { getJwtSecret } from '../config/jwtConfig';
import { getTimeInfo, evaluateHabitStatus } from './timeUtils';
import {
  reconcileExpiredHabitsForUser,
  reconcileAllExpiredHabits,
} from '../services/habitLifecycleService';
import { executeSchedulerTick } from './scheduler';

async function runHabitExpiryTests() {
  await connectDB();

  const app = express();
  app.use(express.json());
  app.use('/api/habits', habitRoutes);
  app.use('/api/proofs', proofRoutes);

  const server = app.listen(0);
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const testEmail = `habit.expiry.test.${Date.now()}@goreflexa.local`;
  let testUser: any = null;

  try {
    testUser = await User.create({
      name: 'Habit Expiry Tester',
      username: `habitexp${Date.now().toString().slice(-6)}`,
      email: testEmail,
      password: 'TestPassword#2026',
      role: 'user',
      accountStatus: 'activated',
      isActivated: true,
      isSubscriptionActive: true,
      subscriptionStatus: 'active',
      subscriptionStartDate: new Date(Date.now() - 86_400_000),
      subscriptionEndDate: new Date(Date.now() + 30 * 86_400_000),
      timezone: 'Asia/Kolkata',
      honorPoints: 120,
      hpPoints: 120,
    });

    const token = jwt.sign(
      { id: testUser._id.toString(), tokenVersion: testUser.tokenVersion || 0 },
      getJwtSecret(),
      { expiresIn: '15m' }
    );
    const apiFetch = async (
      path: string,
      opts: { method?: string; body?: any; headers?: Record<string, string> } = {}
    ) => {
      const res = await fetch(`${baseUrl}${path}`, {
        method: opts.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(opts.headers || {}),
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
      return { status: res.status, json: await res.json() };
    };

    const day1 = '2026-12-25';
    const day2 = '2026-12-26';

    // Create 1) One-day incomplete habit for day1, 2) One-day completed habit for day1,
    // 3) Daily recurring habit, 4) Weekly recurring habit, 5) Monthly recurring habit
    const rOneDayIncomplete = await apiFetch('/api/habits', {
      method: 'POST',
      body: {
        name: 'One-Day Incomplete Task',
        description: 'Only for Dec 25',
        category: 'Focus',
        schedule: {
          frequency: 'one_day',
          daysOfWeek: [],
          monthlyDates: [],
          startTime: '09:00',
          endTime: '10:00',
          scheduledDate: day1,
          startDate: day1,
          endDate: day1,
        },
      },
    });
    assert.equal(rOneDayIncomplete.status, 201);
    const hIncompleteId = rOneDayIncomplete.json.data._id;

    const rOneDayCompleted = await apiFetch('/api/habits', {
      method: 'POST',
      body: {
        name: 'One-Day Completed Task',
        description: 'Completed on Dec 25',
        category: 'Health',
        schedule: {
          frequency: 'one_day',
          daysOfWeek: [],
          monthlyDates: [],
          startTime: '11:00',
          endTime: '11:30',
          scheduledDate: day1,
          startDate: day1,
          endDate: day1,
        },
      },
    });
    assert.equal(rOneDayCompleted.status, 201);
    const hCompletedId = rOneDayCompleted.json.data._id;

    // Seed approved completion record on day1 for hCompletedId
    await HabitCompletion.create({
      habit: hCompletedId,
      user: testUser._id,
      date: day1,
      completedAt: new Date('2026-12-25T14:00:00.000Z'), // 7:30 PM IST
      xpAwarded: 10,
    });

    const rDaily = await apiFetch('/api/habits', {
      method: 'POST',
      body: {
        name: 'Recurring Daily Ritual',
        category: 'Productivity',
        schedule: { frequency: 'daily', daysOfWeek: [], monthlyDates: [], startTime: '07:00', endTime: '07:30' },
      },
    });
    assert.equal(rDaily.status, 201);

    const rWeekly = await apiFetch('/api/habits', {
      method: 'POST',
      body: {
        name: 'Weekly Friday Focus',
        category: 'Fitness',
        schedule: {
          frequency: 'weekly',
          daysOfWeek: ['Friday', 'Saturday'],
          monthlyDates: [],
          startTime: '18:00',
          endTime: '19:00',
        },
      },
    });
    assert.equal(rWeekly.status, 201);

    const rMonthly = await apiFetch('/api/habits', {
      method: 'POST',
      body: {
        name: 'Monthly 25th Review',
        category: 'Learning',
        schedule: {
          frequency: 'monthly',
          daysOfWeek: [],
          monthlyDates: [25, 26],
          startTime: '20:00',
          endTime: '20:30',
        },
      },
    });
    assert.equal(rMonthly.status, 201);

    const honorBeforeExpiry = (await User.findById(testUser._id).lean())?.honorPoints;

    // Scenario 1: On selected day (day1, including late night 23:55 IST / 18:25 UTC), BOTH one-day habits stay active
    const day1LateRes = await apiFetch('/api/habits', {
      headers: { 'x-mock-date': day1, 'x-mock-hour': '23', 'x-mock-minute': '55' },
    });
    assert.equal(day1LateRes.status, 200);
    const activeIdsDay1 = new Set(day1LateRes.json.data.habits.map((h: any) => h._id));
    assert.equal(activeIdsDay1.has(hIncompleteId), true, 'One-day incomplete habit must remain active on selected day');
    assert.equal(activeIdsDay1.has(hCompletedId), true, 'One-day completed habit must remain visible on selected day');
    console.log('✅ Habit Test 1 PASS: One-day habits remain active throughout selected Asia/Kolkata date');

    // Scenario 7: Test Asia/Kolkata midnight boundary cleanly without UTC shift (18:30 UTC = 00:00 IST next day!)
    const istInfoAtUtcMidnight = getTimeInfo('Asia/Kolkata');
    assert.equal(istInfoAtUtcMidnight.timezone, 'Asia/Kolkata');
    // Test reconcile at day2 (00:01 IST = 18:31 UTC on Dec 25, proving no UTC-date lag!)
    const day2MidnightInfo = getTimeInfo('Asia/Kolkata', 0, day2, 1);
    const recRes = await reconcileExpiredHabitsForUser(testUser._id, 'Asia/Kolkata', day2MidnightInfo);
    assert.equal(recRes.expiredCount, 1);
    assert.equal(recRes.completedCount, 1);
    console.log('✅ Habit Test 2 & 7 PASS: One-day incomplete marked expired & completed marked completed at Asia/Kolkata midnight');

    // Scenario 3, 5, 6: Next day active list removes both one-day habits, preserves daily/weekly/monthly
    const day2ActiveRes = await apiFetch('/api/habits', {
      headers: { 'x-mock-date': day2, 'x-mock-hour': '9', 'x-mock-minute': '0' },
    });
    assert.equal(day2ActiveRes.status, 200);
    const day2Ids = new Set(day2ActiveRes.json.data.habits.map((h: any) => h._id));
    assert.equal(day2Ids.has(hIncompleteId), false, 'Expired one-day habit must disappear from active list next day');
    assert.equal(day2Ids.has(hCompletedId), false, 'Completed one-day habit must move out of active list next day');
    assert.equal(day2Ids.has(rDaily.json.data._id), true, 'Recurring daily habit must continue');
    assert.equal(day2Ids.has(rWeekly.json.data._id), true, 'Recurring weekly habit must continue');
    assert.equal(day2Ids.has(rMonthly.json.data._id), true, 'Recurring monthly habit must continue');

    // Also confirm submitting proof on day2 for expired one-day habit fails cleanly (never re-opens)
    const lateProofRes = await apiFetch('/api/proofs', {
      method: 'POST',
      headers: { 'x-mock-date': day2, 'x-mock-hour': '19', 'x-mock-minute': '0' },
      body: { habitId: hIncompleteId, proofType: 'note', note: 'Late proof' },
    });
    assert.equal(lateProofRes.status >= 400, true, 'Expired one-day habit must reject late next-day proof');
    console.log('✅ Habit Test 3, 5 & 6 PASS: Active list drops one-day habits next day; daily, weekly, monthly continue uninterrupted');

    // Scenario 4: History records, DB documents, completions, and Honor Score are preserved (never deleted)
    const dbIncomplete = await Habit.findById(hIncompleteId).lean();
    const dbCompleted = await Habit.findById(hCompletedId).lean();
    assert.ok(dbIncomplete, 'Incomplete one-day habit DB record must NOT be deleted');
    assert.equal(dbIncomplete?.lifecycleStatus, 'expired');
    assert.ok(dbCompleted, 'Completed one-day habit DB record must NOT be deleted');
    assert.equal(dbCompleted?.lifecycleStatus, 'completed');

    const historyRes = await apiFetch('/api/habits?status=history', {
      headers: { 'x-mock-date': day2, 'x-mock-hour': '9' },
    });
    assert.equal(historyRes.status, 200);
    const histIds = new Set(historyRes.json.data.habits.map((h: any) => h._id));
    assert.equal(histIds.has(hIncompleteId), true, 'Expired one-day habit accessible in history');
    assert.equal(histIds.has(hCompletedId), true, 'Completed one-day habit accessible in history');

    const calRes = await apiFetch('/api/habits/calendar?year=2026&month=12');
    assert.equal(calRes.status, 200);
    assert.equal(calRes.json.data.completions.length >= 1, true, 'Completion history preserved on calendar');
    const refreshedUser = await User.findById(testUser._id).lean();
    assert.equal(refreshedUser?.honorPoints, honorBeforeExpiry, 'Honor Score preserved unchanged across expiry');
    console.log('✅ Habit Test 4 PASS: DB records, completions, history view & Honor Score preserved');

    // Scenario 8: Verify idempotent recovery across backend restart / missed midnight tick & reminder cancellation
    // Create a habit dated yesterday (simulate missed midnight run) and execute global reconciliation + scheduler tick
    const missedYesterday = '2026-12-20';
    const missedHabit = await Habit.create({
      user: testUser._id,
      name: 'Missed Midnight Catchup Habit',
      category: 'Focus',
      schedule: {
        frequency: 'one_day',
        daysOfWeek: [],
        monthlyDates: [],
        startTime: '08:00',
        endTime: '09:00',
        scheduledDate: missedYesterday,
        startDate: new Date(`${missedYesterday}T12:00:00.000Z`),
        endDate: new Date(`${missedYesterday}T12:00:00.000Z`),
      },
      lifecycleStatus: 'active',
    });
    await HabitReminder.create({
      habit: missedHabit._id,
      user: testUser._id,
      occurrenceDate: missedYesterday,
      reminderType: '1_hour',
      scheduledTime: new Date('2026-12-20T01:30:00.000Z'),
      habitStartTime: '08:00',
      status: 'pending',
      dedupKey: `${missedHabit._id}_${missedYesterday}_1_hour`,
    });

    // Global reconciliation / restart catch-up
    const catchup1 = await reconcileAllExpiredHabits('Asia/Kolkata');
    assert.equal(catchup1.expiredCount >= 1, true);
    const catchup2 = await reconcileAllExpiredHabits('Asia/Kolkata');
    assert.equal(catchup2.expiredCount, 0, 'Idempotent re-run must not re-expire already expired habits');

    const missedAfter = await Habit.findById(missedHabit._id).lean();
    assert.equal(missedAfter?.lifecycleStatus, 'expired');
    const pendingRem = await HabitReminder.findOne({ habit: missedHabit._id }).lean();
    assert.equal(pendingRem?.status, 'cancelled', 'Expired habit reminders cancelled');

    // Confirm evaluateHabitStatus marks expired cleanly even before read
    const evalExpired = evaluateHabitStatus(
      getTimeInfo('Asia/Kolkata', 10, day2, 0),
      null,
      null,
      missedAfter
    );
    assert.equal(evalExpired.status, 'expired');
    assert.equal(evalExpired.canSubmitProof, false);

    // Also run executeSchedulerTick sanity
    const tickRes = await executeSchedulerTick('Asia/Kolkata');
    assert.equal(Array.isArray(tickRes.timezonesProcessed), true);
    console.log('✅ Habit Test 8 PASS: Missed-midnight recovery, idempotent restart catch-up & scheduler verified');

    console.log('ALL HABIT AUTO-EXPIRY TESTS PASSED (8/8)');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (testUser?._id) {
      await HabitCompletion.deleteMany({ user: testUser._id });
      await HabitReminder.deleteMany({ user: testUser._id });
      await Habit.deleteMany({ user: testUser._id });
      await User.deleteOne({ _id: testUser._id });
    }
    await mongoose.disconnect();
  }
}

runHabitExpiryTests().catch((err) => {
  console.error('❌ Habit Expiry Tests FAILED:', err);
  process.exit(1);
});
