import assert from 'node:assert/strict';
import {
  calculateDailyHabitStreak,
  isHabitScheduledOnLocalDate,
  StreakHabitInput,
  StreakCompletionInput,
} from './streakCalculator';

function runStreakTests() {
  const tz = 'Asia/Kolkata';

  const makeHabit = (id: string, overrides: Partial<StreakHabitInput> = {}): StreakHabitInput => ({
    _id: id,
    name: `Habit ${id}`,
    isArchived: false,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    schedule: {
      frequency: 'daily',
      startDate: new Date('2026-12-01T00:00:00Z'),
      startTime: '08:00',
      endTime: '09:00',
      ...(overrides.schedule || {}),
    },
    ...overrides,
  });

  // 1. All 7 scheduled tasks completed over 3 consecutive days -> 3 Day Streak
  {
    const habits = Array.from({ length: 7 }, (_, i) => makeHabit(`h${i + 1}`));
    const completions: StreakCompletionInput[] = [];
    for (const d of ['2026-12-21', '2026-12-22', '2026-12-23']) {
      for (const h of habits) {
        completions.push({ habit: h._id, date: d, completedAt: new Date(`${d}T14:00:00Z`) });
      }
    }
    const res = calculateDailyHabitStreak({
      habits,
      completions,
      timezone: tz,
      now: new Date('2026-12-23T15:00:00Z'), // 20:30 IST on 2026-12-23
    });
    assert.equal(res.currentStreak, 3, 'Expected 3-day streak when 7/7 completed all 3 days');
    assert.equal(res.longestStreak, 3);
    assert.equal(res.todayCompletedCount, 7);
    assert.equal(res.todayScheduledCount, 7);
    assert.equal(res.isTodayComplete, true);
  }

  // 2. One task incomplete today (6/7) -> today does NOT award a streak increment, yesterday streak remains
  {
    const habits = Array.from({ length: 7 }, (_, i) => makeHabit(`h${i + 1}`));
    const completions: StreakCompletionInput[] = [];
    for (const h of habits) {
      completions.push({ habit: h._id, date: '2026-12-21' });
      completions.push({ habit: h._id, date: '2026-12-22' });
    }
    // Only 6 out of 7 completed today
    for (let i = 0; i < 6; i++) {
      completions.push({ habit: habits[i]._id, date: '2026-12-23' });
    }
    const res = calculateDailyHabitStreak({
      habits,
      completions,
      timezone: tz,
      now: new Date('2026-12-23T15:00:00Z'),
    });
    assert.equal(res.todayCompletedCount, 6);
    assert.equal(res.isTodayComplete, false);
    assert.equal(res.currentStreak, 2, '6/7 today must NOT count today as streak day');
  }

  // 3. Missed/incomplete yesterday breaks consecutive streak completely even if earlier days were complete
  {
    const habits = [makeHabit('h1'), makeHabit('h2')];
    const completions: StreakCompletionInput[] = [
      // Dec 20 complete
      { habit: 'h1', date: '2026-12-20' },
      { habit: 'h2', date: '2026-12-20' },
      // Dec 21 complete
      { habit: 'h1', date: '2026-12-21' },
      { habit: 'h2', date: '2026-12-21' },
      // Dec 22 ONLY 1/2 completed -> breaks streak!
      { habit: 'h1', date: '2026-12-22' },
    ];
    const res = calculateDailyHabitStreak({
      habits,
      completions,
      timezone: tz,
      now: new Date('2026-12-23T10:00:00Z'),
    });
    assert.equal(res.currentStreak, 0, 'Incomplete yesterday must break streak to 0');
    assert.equal(res.streakBrokenYesterday, true);
    assert.equal(res.longestStreak, 2, 'Historical 2-day run must remain preserved as longestStreak');
  }

  // 4. Duplicate completions on the same habit/date cannot inflate counts or award full day
  {
    const habits = [makeHabit('h1'), makeHabit('h2')];
    const completions: StreakCompletionInput[] = [
      { habit: 'h1', date: '2026-12-23' },
      { habit: 'h1', date: '2026-12-23' }, // Duplicate!
      { habit: 'h1', date: '2026-12-23' }, // Duplicate!
    ];
    const res = calculateDailyHabitStreak({
      habits,
      completions,
      timezone: tz,
      now: new Date('2026-12-23T14:00:00Z'),
    });
    assert.equal(res.todayCompletedCount, 1, 'Duplicate records must deduplicate to 1 completed habit');
    assert.equal(res.isTodayComplete, false);
    assert.equal(res.currentStreak, 0);
  }

  // 5. Future completions (future date or future timestamp) cannot count
  {
    const habits = [makeHabit('h1')];
    const futureHabit = makeHabit('h2', {
      schedule: {
        frequency: 'daily',
        startDate: new Date('2026-12-25T00:00:00Z'),
      },
    });
    const completions: StreakCompletionInput[] = [
      { habit: 'h1', date: '2026-12-24', completedAt: new Date('2026-12-24T12:00:00Z') }, // Future date!
      { habit: 'h1', date: '2026-12-23', completedAt: new Date('2026-12-23T23:50:00Z') }, // Future timestamp vs now!
      { habit: 'h2', date: '2026-12-23' }, // Habit starts in future!
    ];
    const res = calculateDailyHabitStreak({
      habits: [habits[0], futureHabit],
      completions,
      timezone: tz,
      now: new Date('2026-12-23T14:00:00Z'), // 19:30 IST
    });
    assert.equal(res.todayCompletedCount, 0, 'Future completion must be rejected');
    assert.equal(res.todayScheduledCount, 1, 'Future habit is not scheduled today');
    assert.equal(res.currentStreak, 0);
  }

  // 6. Local midnight & timezone boundaries (UTC vs Asia/Kolkata)
  {
    // 2026-12-22 20:00 UTC is ALREADY 2026-12-23 01:30 AM in Asia/Kolkata!
    const nowInstant = new Date('2026-12-22T20:00:00Z');
    const habit = makeHabit('h1', {
      schedule: { frequency: 'daily', startDate: new Date('2026-12-22T00:00:00Z') },
    });
    const completions: StreakCompletionInput[] = [
      { habit: 'h1', date: '2026-12-22', completedAt: new Date('2026-12-22T15:00:00Z') },
      { habit: 'h1', date: '2026-12-23', completedAt: new Date('2026-12-22T19:30:00Z') }, // 01:00 IST on Dec 23
    ];

    const istRes = calculateDailyHabitStreak({
      habits: [habit],
      completions,
      timezone: 'Asia/Kolkata',
      now: nowInstant,
    });
    assert.equal(istRes.todayDateStr, '2026-12-23');
    assert.equal(istRes.currentStreak, 2, 'IST sees both Dec 22 and Dec 23 completed without duplicate inflation');

    // Switch same user to America/New_York (where 20:00 UTC is STILL Dec 22 15:00 EST -> Dec 23 completion is future/rejected!)
    const estRes = calculateDailyHabitStreak({
      habits: [habit],
      completions,
      timezone: 'America/New_York',
      now: nowInstant,
    });
    assert.equal(estRes.todayDateStr, '2026-12-22');
    assert.equal(estRes.currentStreak, 1, 'Timezone change cannot double-count streak day');
  }

  // 7. Schedule changes & Unscheduled tasks + Days with 0 scheduled habits
  {
    // Habit scheduled ONLY on Monday and Wednesday
    const weeklyHabit = makeHabit('w1', {
      createdAt: new Date('2026-12-21T00:00:00Z'), // Monday Dec 21
      schedule: {
        frequency: 'weekly',
        daysOfWeek: ['Monday', 'Wednesday'],
        startDate: new Date('2026-12-21T00:00:00Z'),
      },
    });

    // Completed Monday (Dec 21), unscheduled Tuesday (Dec 22 - should NOT count or award!), completed Wednesday (Dec 23)
    const completions: StreakCompletionInput[] = [
      { habit: 'w1', date: '2026-12-21' },
      { habit: 'w1', date: '2026-12-22' }, // Unscheduled Tuesday completion!
      { habit: 'w1', date: '2026-12-23' },
    ];

    assert.equal(isHabitScheduledOnLocalDate(weeklyHabit, '2026-12-22', tz), false);

    // On Tuesday (0 scheduled habits): must NOT award streak for Tuesday
    const tuesdayRes = calculateDailyHabitStreak({
      habits: [weeklyHabit],
      completions,
      timezone: tz,
      now: new Date('2026-12-22T14:00:00Z'),
    });
    assert.equal(tuesdayRes.isTodayRestDay, true);
    assert.equal(tuesdayRes.currentStreak, 1, 'Zero scheduled habits on Tuesday must not award an extra streak day');

    // On Wednesday (after completing Wednesday): streak moves from 1 -> 2 cleanly across neutral rest day
    const wednesdayRes = calculateDailyHabitStreak({
      habits: [weeklyHabit],
      completions,
      timezone: tz,
      now: new Date('2026-12-23T14:00:00Z'),
    });
    assert.equal(wednesdayRes.currentStreak, 2);
  }

  // 8. Longest-ever streak strictly preserved even if user had a higher persisted longestStreak (e.g., 14) and breaks current streak
  {
    const habit = makeHabit('h1');
    const res = calculateDailyHabitStreak({
      habits: [habit],
      completions: [],
      timezone: tz,
      now: new Date('2026-12-23T14:00:00Z'),
      persistedLongestStreak: 14,
    });
    assert.equal(res.currentStreak, 0);
    assert.equal(res.longestStreak, 14, 'Persisted longestStreak (14) must be preserved');
  }

  console.log('ALL 8 DAY STREAK UNIT TESTS PASSED');
}

runStreakTests();
