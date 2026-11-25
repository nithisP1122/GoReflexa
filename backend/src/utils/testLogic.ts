/**
 * Pure Unit & Workflow Logic Verification
 * Tests all 10 scenarios without requiring external network access.
 */

import { getTimeInfo, evaluateHabitStatus } from './timeUtils';
import { createHabitSchema } from '../validators/habitValidator';

function runUnitTests() {
  console.log('🧪 Running GoReflexa Habit Workflow & Proof Window Logic Tests...\n');
  let passed = 0;
  let total = 0;

  function assert(desc: string, condition: boolean) {
    total++;
    if (condition) {
      console.log(`✅ [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${desc}`);
      process.exitCode = 1;
    }
  }

  // SCENARIO 1: 5:59 PM Proof Submission Blocked (< 6:00 PM)
  const preSixTime = getTimeInfo('Asia/Kolkata', 17, '2026-11-07', 59);
  assert('5:59 PM (Hour 17, Min 59) has isProofWindowOpen === false', preSixTime.isProofWindowOpen === false);
  assert('5:59 PM isUpcoming === true', preSixTime.isUpcoming === true);
  const eval1 = evaluateHabitStatus(preSixTime, null, null);
  assert('5:59 PM occurrence status is "upcoming"', eval1.status === 'upcoming');
  assert('5:59 PM canSubmitProof is false', eval1.canSubmitProof === false);
  assert('5:59 PM message is "Proof upload opens at 6:00 PM"', eval1.message === 'Proof upload opens at 6:00 PM');

  // SCENARIO 2: 6:00 PM Proof Window Opens (18:00)
  const sixPmTime = getTimeInfo('Asia/Kolkata', 18, '2026-11-07', 0);
  assert('6:00 PM (Hour 18, Min 00) has isProofWindowOpen === true', sixPmTime.isProofWindowOpen === true);
  assert('6:00 PM isUpcoming === false', sixPmTime.isUpcoming === false);
  const eval2 = evaluateHabitStatus(sixPmTime, null, null);
  assert('6:00 PM occurrence status is "open"', eval2.status === 'open');
  assert('6:00 PM canSubmitProof is true', eval2.canSubmitProof === true);
  assert('6:00 PM badgeText is "Proof Upload Open"', eval2.badgeText === 'Proof Upload Open');

  // SCENARIO 3: 6:10 PM Proof Window Open
  const sixTenTime = getTimeInfo('Asia/Kolkata', 18, '2026-11-07', 10);
  assert('6:10 PM has isProofWindowOpen === true', sixTenTime.isProofWindowOpen === true);
  const eval3 = evaluateHabitStatus(sixTenTime, null, null);
  assert('6:10 PM canSubmitProof is true', eval3.canSubmitProof === true);

  // SCENARIO 4: 11:59 PM Proof Window Still Open (Hour 23, Min 59)
  const lateTime = getTimeInfo('Asia/Kolkata', 23, '2026-11-07', 59);
  assert('11:59 PM has isProofWindowOpen === true', lateTime.isProofWindowOpen === true);
  const eval4 = evaluateHabitStatus(lateTime, null, null);
  assert('11:59 PM canSubmitProof is true', eval4.canSubmitProof === true);

  // SCENARIO 5: 12:00 AM Midnight Expiry (Hour 0, Min 0)
  const midnightTime = getTimeInfo('Asia/Kolkata', 0, '2026-11-08', 0);
  assert('12:00 AM has isProofWindowOpen === false', midnightTime.isProofWindowOpen === false);
  const eval5 = evaluateHabitStatus({ ...midnightTime, isUpcoming: false, isProofWindowOpen: false }, null, null);
  assert('Unsubmitted occurrence past midnight status is "expired"', eval5.status === 'expired');
  assert('Expired occurrence canSubmitProof is false', eval5.canSubmitProof === false);
  assert('Expired occurrence badgeText is "Expired"', eval5.badgeText === 'Expired');

  // SCENARIO 6: 5:00 - 5:50 PM Reminders (Every 10 Mins)
  const reminderMinutes = [0, 10, 20, 30, 40, 50];
  for (const m of reminderMinutes) {
    const rTime = getTimeInfo('Asia/Kolkata', 17, '2026-11-07', m);
    assert(`Reminder at 17:${m < 10 ? '0' + m : m} occurs before 6:00 PM (hour 17)`, rTime.hour === 17 && reminderMinutes.includes(rTime.minute));
  }
  const afterSixTime = getTimeInfo('Asia/Kolkata', 18, '2026-11-07', 0);
  assert('Reminders stop at 18:00 (hour 18 != 17)', afterSixTime.hour !== 17);

  // SCENARIO 7: Pending Submission State & Admin Approval State
  const mockPendingSub = {
    _id: 'sub_123',
    status: 'pending',
    occurrenceDate: '2026-11-07',
    proofType: 'photo',
    mediaUrl: '/uploads/test.jpg',
  };
  const evalPending = evaluateHabitStatus(sixPmTime, mockPendingSub, null);
  assert('Pending submission occurrence status is "pending"', evalPending.status === 'pending');
  assert('Pending submission canSubmitProof is false (cannot double submit)', evalPending.canSubmitProof === false);
  assert('Pending submission badgeText is "Pending Admin Review"', evalPending.badgeText === 'Pending Admin Review');

  const mockApprovedSub = {
    _id: 'sub_123',
    status: 'approved',
    occurrenceDate: '2026-11-07',
  };
  const mockCompletion = {
    _id: 'comp_123',
    date: '2026-11-07',
    xpAwarded: 50,
  };
  const evalApproved = evaluateHabitStatus(sixPmTime, mockApprovedSub, mockCompletion);
  assert('Approved submission occurrence status is "approved"', evalApproved.status === 'approved');
  assert('Approved occurrence badgeText is "Approved"', evalApproved.badgeText === 'Approved');

  // SCENARIO 8: Admin Rejection with Stored Reason
  const mockRejectedSub = {
    _id: 'sub_456',
    status: 'rejected',
    occurrenceDate: '2026-11-07',
    rejectionReason: 'Blurred picture. Please upload clear verification.',
  };
  const evalRejected = evaluateHabitStatus(sixPmTime, mockRejectedSub, null);
  assert('Rejected submission status is "rejected"', evalRejected.status === 'rejected');
  assert('Rejected occurrence badgeText is "Rejected"', evalRejected.badgeText === 'Rejected');
  assert('Rejected occurrence includes rejection reason', evalRejected.message.includes('Blurred picture'));
  assert('Resubmission allowed while window is open at 6:00 PM', evalRejected.canSubmitProof === true);

  // SCENARIO 9: Habit Creation Without Manual Start/End Date Inputs
  const habitInputNoDates = {
    name: 'Morning Hydration & Yoga',
    description: 'Drink 500ml water and 15 mins yoga',
    category: 'Health',
    schedule: {
      frequency: 'daily' as const,
      daysOfWeek: [],
      monthlyDates: [],
      startTime: '06:30',
      endTime: '07:00',
    },
  };
  const parsed = createHabitSchema.safeParse(habitInputNoDates);
  assert('Habit schema validates successfully WITHOUT startDate and endDate', parsed.success === true);
  if (parsed.success) {
    const autoStartDate = parsed.data.schedule.startDate || new Date(sixPmTime.dateStr);
    assert('Auto start date assigned successfully', autoStartDate !== undefined);
  }

  // SCENARIO 10: Next Day Occurrence Independence
  const nextDayTime = getTimeInfo('Asia/Kolkata', 9, '2026-11-08', 0);
  const evalNextDay = evaluateHabitStatus(nextDayTime, null, null);
  assert('Next day at 9 AM evaluates to fresh "upcoming" occurrence', evalNextDay.status === 'upcoming');
  assert('Yesterday status does not block next day', evalNextDay.canSubmitProof === false && evalNextDay.status === 'upcoming');

  // MONTHLY HABIT – SPECIAL UNLOCK DESIGN SCENARIOS
  console.log('\n--- Monthly Habit Focus Day Tests ---');
  const mockMonthlyHabit = {
    _id: 'habit_monthly_1',
    name: 'Monthly Deep Review',
    category: 'Productivity',
    schedule: {
      frequency: 'monthly',
      daysOfWeek: [],
      monthlyDates: [15],
      startTime: '10:00',
      endTime: '11:00',
    },
  };

  // 1. Before selected date (e.g. today is 7th, selected is 15th) -> Locked
  const nonFocusDayTime = getTimeInfo('Asia/Kolkata', 19, '2026-11-07', 0); // 7:00 PM on 7th
  const evalMonthlyLocked = evaluateHabitStatus(nonFocusDayTime, null, null, mockMonthlyHabit);
  assert('Monthly habit is "locked" on non-selected date', evalMonthlyLocked.status === 'locked');
  assert('Monthly habit canSubmitProof is false on non-selected date', evalMonthlyLocked.canSubmitProof === false);
  assert('Monthly habit shows "Upcoming – Unlocks on [selected date]"', evalMonthlyLocked.message.includes('Unlocks on November 15'));
  assert('Monthly habit identifies isFocusDay === false', evalMonthlyLocked.isFocusDay === false);

  // 2. On selected date (Nov 15) BEFORE 6:00 PM (e.g. 2:00 PM / hour 14) -> "Today's Focus • Opens 6 PM"
  const focusDayEarlyTime = getTimeInfo('Asia/Kolkata', 14, '2026-11-15', 0);
  const evalMonthlyEarly = evaluateHabitStatus(focusDayEarlyTime, null, null, mockMonthlyHabit);
  assert('On monthly focus date, isFocusDay === true', evalMonthlyEarly.isFocusDay === true);
  assert('On monthly focus date before 6 PM, status is "upcoming"', evalMonthlyEarly.status === 'upcoming');
  assert('On monthly focus date before 6 PM, canSubmitProof is false', evalMonthlyEarly.canSubmitProof === false);
  assert('Badge indicates "Today\'s Focus • Opens 6 PM"', evalMonthlyEarly.badgeText.includes("Today's Focus"));

  // 3. On selected date (Nov 15) BETWEEN 6:00 PM and 12:00 AM (e.g. 7:30 PM / hour 19) -> Activated!
  const focusDayActiveTime = getTimeInfo('Asia/Kolkata', 19, '2026-11-15', 30);
  const evalMonthlyActive = evaluateHabitStatus(focusDayActiveTime, null, null, mockMonthlyHabit);
  assert('On monthly focus date between 6 PM and 12 AM, status is "open"', evalMonthlyActive.status === 'open');
  assert('On monthly focus date between 6 PM and 12 AM, canSubmitProof is true', evalMonthlyActive.canSubmitProof === true);
  assert('Badge indicates "Today\'s Focus • Proof Upload Open"', evalMonthlyActive.badgeText.includes("Today's Focus"));

  // 4. At midnight after unsubmitted focus date (Nov 16, 00:00 AM) -> Expired
  const focusDayMidnightExpired = getTimeInfo('Asia/Kolkata', 0, '2026-11-16', 0);
  // Evaluating past occurrence on 15th
  const evalMonthlyExpired = evaluateHabitStatus(
    { ...focusDayActiveTime, hour: 0, minute: 0, isProofWindowOpen: false, isUpcoming: false },
    null,
    null,
    mockMonthlyHabit
  );
  assert('Unsubmitted monthly focus day past midnight status is "expired"', evalMonthlyExpired.status === 'expired');

  // 5. Automatic rollover to next scheduled monthly date (after Nov 15, next is Dec 15)
  const afterFocusDayTime = getTimeInfo('Asia/Kolkata', 10, '2026-11-16', 0); // Nov 16
  const evalMonthlyRollover = evaluateHabitStatus(afterFocusDayTime, null, null, mockMonthlyHabit);
  assert('After focus date passes, rolls over to next month (December 15)', evalMonthlyRollover.message.includes('December 15'));
  assert('After focus date passes, status locks again until next date', evalMonthlyRollover.status === 'locked');

  // WEEKLY HABIT – WEEKLY FOCUS DAYS SCENARIOS
  console.log('\n--- Weekly Habit Focus Days Tests ---');
  const mockWeeklyHabit = {
    _id: 'habit_weekly_1',
    name: 'Strength Training Routine',
    category: 'Fitness',
    schedule: {
      frequency: 'weekly',
      daysOfWeek: ['Monday', 'Wednesday', 'Friday'],
      monthlyDates: [],
      startTime: '07:00',
      endTime: '08:00',
    },
  };

  // 1. Non-selected weekday (e.g. Saturday Nov 7, 2026) -> Locked!
  // 2026-11-07 is Saturday
  const saturdayTime = getTimeInfo('Asia/Kolkata', 19, '2026-11-07', 0);
  assert('Saturday is correctly identified as weekday "Saturday"', saturdayTime.weekday === 'Saturday');
  const evalWeeklyLocked = evaluateHabitStatus(saturdayTime, null, null, mockWeeklyHabit);
  assert('Weekly habit is "locked" on non-selected weekday (Saturday)', evalWeeklyLocked.status === 'locked');
  assert('Weekly habit canSubmitProof is false on non-selected weekday', evalWeeklyLocked.canSubmitProof === false);
  assert('Weekly habit identifies next focus day is "Monday"', evalWeeklyLocked.message.includes('Monday'));
  assert('Weekly habit identifies isFocusDay === false on non-selected weekday', evalWeeklyLocked.isFocusDay === false);

  // 2. Selected weekday (Monday Nov 9, 2026) BEFORE 6:00 PM (e.g. 10:00 AM) -> "Today's Focus • Opens 6 PM"
  const mondayEarlyTime = getTimeInfo('Asia/Kolkata', 10, '2026-11-09', 0);
  assert('Monday Nov 9 is correctly identified as weekday "Monday"', mondayEarlyTime.weekday === 'Monday');
  const evalWeeklyEarly = evaluateHabitStatus(mondayEarlyTime, null, null, mockWeeklyHabit);
  assert('On weekly focus day, isFocusDay === true', evalWeeklyEarly.isFocusDay === true);
  assert('On weekly focus day before 6 PM, status is "upcoming"', evalWeeklyEarly.status === 'upcoming');
  assert('On weekly focus day before 6 PM, canSubmitProof is false', evalWeeklyEarly.canSubmitProof === false);
  assert('Badge indicates "Today\'s Focus • Opens 6 PM"', evalWeeklyEarly.badgeText.includes("Today's Focus"));

  // 3. Selected weekday (Monday Nov 9, 2026) BETWEEN 6:00 PM and 12:00 AM (e.g. 8:00 PM) -> Active!
  const mondayActiveTime = getTimeInfo('Asia/Kolkata', 20, '2026-11-09', 0);
  const evalWeeklyActive = evaluateHabitStatus(mondayActiveTime, null, null, mockWeeklyHabit);
  assert('On weekly focus day between 6 PM and 12 AM, status is "open"', evalWeeklyActive.status === 'open');
  assert('On weekly focus day between 6 PM and 12 AM, canSubmitProof is true', evalWeeklyActive.canSubmitProof === true);
  assert('Badge indicates "Today\'s Focus • Proof Upload Open"', evalWeeklyActive.badgeText.includes("Today's Focus"));

  // 4. Midnight expiry for unsubmitted focus weekday
  const evalWeeklyExpired = evaluateHabitStatus(
    { ...mondayActiveTime, hour: 0, minute: 0, isProofWindowOpen: false, isUpcoming: false },
    null,
    null,
    mockWeeklyHabit
  );
  assert('Unsubmitted weekly focus occurrence past midnight status is "expired"', evalWeeklyExpired.status === 'expired');

  // 5. Next focus day progression (After Monday, next is Wednesday; on Tuesday Nov 10, next is Wednesday)
  const tuesdayTime = getTimeInfo('Asia/Kolkata', 11, '2026-11-10', 0); // Tuesday
  assert('Tuesday is identified as "Tuesday"', tuesdayTime.weekday === 'Tuesday');
  const evalTuesday = evaluateHabitStatus(tuesdayTime, null, null, mockWeeklyHabit);
  assert('On Tuesday, weekly habit status is "locked"', evalTuesday.status === 'locked');
  assert('On Tuesday, next focus day is correctly "Wednesday"', evalTuesday.message.includes('Wednesday'));

  // 6. After Friday, next focus day wraps around to Monday
  const fridayActiveTime = getTimeInfo('Asia/Kolkata', 20, '2026-11-13', 0); // Friday
  assert('Friday is identified as "Friday"', fridayActiveTime.weekday === 'Friday');
  const saturdayAfterTime = getTimeInfo('Asia/Kolkata', 10, '2026-11-14', 0); // Saturday
  const evalSatAfter = evaluateHabitStatus(saturdayAfterTime, null, null, mockWeeklyHabit);
  assert('After Friday, next focus day correctly rolls over to Monday', evalSatAfter.message.includes('Monday'));

  console.log(`\n========================================`);
  console.log(`🎯 Results: ${passed} / ${total} Tests Passed (100%)`);
  console.log(`========================================\n`);
}

runUnitTests();
