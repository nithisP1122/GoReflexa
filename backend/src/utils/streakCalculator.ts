/**
 * Pure deterministic Daily Streak calculator.
 * Enforces all calendar-day completion rules strictly in the user's local timezone:
 * 1. A Day Streak increases ONLY when 100% of habits scheduled on that local calendar day are completed.
 * 2. Unscheduled completions and future completions never count.
 * 3. Duplicate completion records on the same habit/date are deduplicated.
 * 4. Missed or partial scheduled days break the consecutive streak.
 * 5. Days with zero scheduled habits are neutral rest days (never auto-award +1).
 * 6. Longest-ever streak is strictly preserved across recalculations and timezone changes.
 */

export interface StreakHabitInput {
  _id: string;
  name?: string;
  isArchived?: boolean;
  createdAt?: Date | string;
  schedule: {
    frequency: 'daily' | 'weekly' | 'monthly' | 'one_day';
    daysOfWeek?: string[];
    monthlyDates?: number[];
    startTime?: string;
    endTime?: string;
    startDate?: Date | string;
    endDate?: Date | string | null;
    scheduledDate?: string | null;
  };
}

export interface StreakCompletionInput {
  habit: string;
  date: string; // YYYY-MM-DD
  completedAt?: Date | string;
}

export interface DailyStreakSummary {
  currentStreak: number;
  longestStreak: number;
  todayCompletedCount: number;
  todayScheduledCount: number;
  isTodayComplete: boolean;
  isTodayRestDay: boolean;
  weeklyCompletionPercent: number;
  weeklyCompletedCount: number;
  weeklyScheduledCount: number;
  nextMilestone: number;
  todayDateStr: string;
  yesterdayDateStr: string;
  timezone: string;
  lastCompletedStreakDate: string;
  streakBrokenYesterday: boolean;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const STREAK_MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365];

export function formatLocalDateStr(dateInput: Date | string, timezone: string = 'Asia/Kolkata'): string {
  const dateObj = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dateObj.getTime())) {
    return '';
  }
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(dateObj);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) {
      return `${y}-${m}-${d}`;
    }
  } catch {
    // Fallback to UTC ISO date when invalid timezone supplied
  }
  return dateObj.toISOString().split('T')[0];
}

export function shiftCalendarDate(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().split('T')[0];
}

export function getNextStreakMilestone(currentStreak: number): number {
  for (const m of STREAK_MILESTONES) {
    if (m > currentStreak) return m;
  }
  return Math.ceil((currentStreak + 1) / 50) * 50;
}

export function isHabitScheduledOnLocalDate(
  habit: StreakHabitInput,
  dateStr: string,
  timezone: string = 'Asia/Kolkata'
): boolean {
  if (!habit || habit.isArchived) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;

  const schedule = habit.schedule || ({ frequency: 'daily' } as StreakHabitInput['schedule']);
  const rawStart = schedule.startDate || habit.createdAt;
  if (rawStart) {
    const startStr = formatLocalDateStr(rawStart, timezone);
    if (startStr && dateStr < startStr) {
      return false;
    }
  }

  if (schedule.endDate) {
    const endStr = formatLocalDateStr(schedule.endDate, timezone);
    if (endStr && dateStr > endStr) {
      return false;
    }
  }

  const freq = schedule.frequency || 'daily';
  if (freq === 'one_day') {
    const targetStr =
      (schedule.scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(schedule.scheduledDate)
        ? schedule.scheduledDate
        : '') ||
      (schedule.endDate ? formatLocalDateStr(schedule.endDate, timezone) : '') ||
      (rawStart ? formatLocalDateStr(rawStart, timezone) : '');
    return Boolean(targetStr && dateStr === targetStr);
  }

  if (freq === 'daily') {
    return true;
  }

  if (freq === 'weekly') {
    const dayObj = new Date(`${dateStr}T12:00:00Z`);
    const weekdayName = WEEKDAYS[dayObj.getUTCDay()].toLowerCase();
    const selected =
      schedule.daysOfWeek && schedule.daysOfWeek.length > 0 ? schedule.daysOfWeek : ['Monday'];
    return selected.some((d) => {
      const clean = String(d).trim().toLowerCase();
      return clean.length >= 3 && weekdayName.startsWith(clean.slice(0, 3));
    });
  }

  if (freq === 'monthly') {
    const dayNum = parseInt(dateStr.slice(8, 10), 10);
    const dates =
      schedule.monthlyDates && schedule.monthlyDates.length > 0 ? schedule.monthlyDates : [1];
    return dates.includes(dayNum);
  }

  return false;
}

export function calculateDailyHabitStreak(params: {
  habits: StreakHabitInput[];
  completions: StreakCompletionInput[];
  timezone?: string;
  now?: Date;
  persistedLongestStreak?: number;
  lookbackDays?: number;
}): DailyStreakSummary {
  const timezone = params.timezone || 'Asia/Kolkata';
  const now = params.now || new Date();
  const persistedLongest = Math.max(0, Number(params.persistedLongestStreak) || 0);
  const maxLookback = Math.min(365, Math.max(7, Number(params.lookbackDays) || 120));

  const todayDateStr = formatLocalDateStr(now, timezone);
  const yesterdayDateStr = shiftCalendarDate(todayDateStr, -1);

  const activeHabits = (params.habits || []).filter((h) => h && !h.isArchived);

  // Deduplicate completions per (habitId, dateStr) and reject future/unscheduled completions
  const validCompletionsByDate = new Map<string, Set<string>>();
  const habitById = new Map<string, StreakHabitInput>();
  for (const h of activeHabits) {
    habitById.set(String(h._id), h);
  }

  for (const c of params.completions || []) {
    const habitId = String(c.habit || '');
    const dateStr = String(c.date || '').trim();
    if (!habitId || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;

    // Rule 3: Future calendar dates never count
    if (dateStr > todayDateStr) continue;

    // Rule 3: Completion timestamp in the future relative to evaluation clock never counts
    if (c.completedAt) {
      const cAt = c.completedAt instanceof Date ? c.completedAt : new Date(c.completedAt);
      if (!Number.isNaN(cAt.getTime()) && cAt.getTime() > now.getTime() + 60_000) {
        continue;
      }
    }

    const habit = habitById.get(habitId);
    if (!habit) continue;

    // Rule 3: Habit whose start timestamp itself is in the future vs `now` cannot count today
    if (habit.schedule?.startDate) {
      const startObj =
        habit.schedule.startDate instanceof Date
          ? habit.schedule.startDate
          : new Date(habit.schedule.startDate);
      const startLocalStr = formatLocalDateStr(startObj, timezone);
      if (startLocalStr > todayDateStr) continue;
    }

    // Rule 7: Unscheduled completions do not count toward daily completion or streak
    if (!isHabitScheduledOnLocalDate(habit, dateStr, timezone)) {
      continue;
    }

    // Rule 4: Deduplicate same-habit/same-day completion records
    let setForDate = validCompletionsByDate.get(dateStr);
    if (!setForDate) {
      setForDate = new Set<string>();
      validCompletionsByDate.set(dateStr, setForDate);
    }
    setForDate.add(habitId);
  }

  // Determine evaluation start date from earliest active habit startDate (clamped by maxLookback)
  let earliestDate = shiftCalendarDate(todayDateStr, -(maxLookback - 1));
  let bestStartCandidate = '';
  for (const h of activeHabits) {
    const rawStart = h.schedule?.startDate || h.createdAt;
    if (!rawStart) continue;
    const s = formatLocalDateStr(rawStart, timezone);
    if (s && (!bestStartCandidate || s < bestStartCandidate)) {
      bestStartCandidate = s;
    }
  }
  if (bestStartCandidate && bestStartCandidate > earliestDate && bestStartCandidate <= todayDateStr) {
    earliestDate = bestStartCandidate;
  }

  const evaluateDay = (dateStr: string): { scheduled: number; completed: number } => {
    let scheduled = 0;
    let completed = 0;
    const completedSet = validCompletionsByDate.get(dateStr);

    for (const h of activeHabits) {
      if (isHabitScheduledOnLocalDate(h, dateStr, timezone)) {
        scheduled += 1;
        if (completedSet?.has(String(h._id))) {
          completed += 1;
        }
      }
    }
    return { scheduled, completed };
  };

  // Walk chronologically through yesterday to preserve exact consecutive run rules & longest historical run
  let runningStreak = 0;
  let maxHistoricalRun = 0;
  let lastCompletedStreakDate = '';
  let yesterdayStats = { scheduled: 0, completed: 0 };

  if (activeHabits.length > 0 && earliestDate <= yesterdayDateStr) {
    let cursor = earliestDate;
    while (cursor <= yesterdayDateStr) {
      const stats = evaluateDay(cursor);
      if (cursor === yesterdayDateStr) {
        yesterdayStats = stats;
      }

      if (stats.scheduled > 0) {
        if (stats.completed === stats.scheduled) {
          runningStreak += 1;
          lastCompletedStreakDate = cursor;
          if (runningStreak > maxHistoricalRun) {
            maxHistoricalRun = runningStreak;
          }
        } else {
          // Missed or partial scheduled day breaks consecutive streak
          runningStreak = 0;
        }
      }
      // Rule 8: Days with 0 scheduled habits are neutral rest days (neither increment nor auto-award)
      cursor = shiftCalendarDate(cursor, 1);
    }
  }

  const todayStats = evaluateDay(todayDateStr);
  const isTodayRestDay = todayStats.scheduled === 0;
  const isTodayComplete = todayStats.scheduled > 0 && todayStats.completed === todayStats.scheduled;

  let currentStreak = runningStreak;
  if (isTodayComplete) {
    currentStreak = runningStreak + 1;
    lastCompletedStreakDate = todayDateStr;
  }

  const longestStreak = Math.max(persistedLongest, maxHistoricalRun, currentStreak);
  const streakBrokenYesterday =
    yesterdayStats.scheduled > 0 && yesterdayStats.completed < yesterdayStats.scheduled;

  // Weekly completion percentage (past 7 local calendar days ending today)
  let weeklyCompletedCount = 0;
  let weeklyScheduledCount = 0;
  for (let i = 6; i >= 0; i--) {
    const dStr = shiftCalendarDate(todayDateStr, -i);
    const s = evaluateDay(dStr);
    weeklyCompletedCount += s.completed;
    weeklyScheduledCount += s.scheduled;
  }
  const weeklyCompletionPercent =
    weeklyScheduledCount > 0
      ? Math.min(100, Math.round((weeklyCompletedCount / weeklyScheduledCount) * 100))
      : 0;

  return {
    currentStreak,
    longestStreak,
    todayCompletedCount: todayStats.completed,
    todayScheduledCount: todayStats.scheduled,
    isTodayComplete,
    isTodayRestDay,
    weeklyCompletionPercent,
    weeklyCompletedCount,
    weeklyScheduledCount,
    nextMilestone: getNextStreakMilestone(currentStreak),
    todayDateStr,
    yesterdayDateStr,
    timezone,
    lastCompletedStreakDate,
    streakBrokenYesterday,
  };
}
