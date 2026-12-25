/**
 * GoReflexa Time and Occurrence Utilities
 * Enforces the 6:00 PM to 11:59:59 PM proof upload window and habit occurrence states.
 * Supports Daily habits, Weekly Focus Days, and Monthly Focus Day unlock design.
 * Default timezone: Asia/Kolkata (IST, UTC+05:30)
 */

export interface TimeInfo {
  dateStr: string; // YYYY-MM-DD
  yesterdayStr: string;
  weekday: string; // e.g. 'Monday', 'Tuesday'
  yesterdayWeekday: string;
  hour: number;    // 0 - 23
  minute: number;  // 0 - 59
  second: number;  // 0 - 59
  isProofWindowOpen: boolean; // 18:00:00 to 23:59:59
  isUpcoming: boolean;        // < 18:00:00
  timezone: string;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function getTimeInfo(timezone: string = 'Asia/Kolkata', mockHour?: number, mockDateStr?: string, mockMinute?: number): TimeInfo {
  const now = new Date();

  // If mock values passed (used for testing scenarios)
  if (mockDateStr !== undefined || mockHour !== undefined || mockMinute !== undefined) {
    let fallbackDateStr = '';
    try {
      const tzParts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone || 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(now);
      const getP = (t: string) => tzParts.find((p) => p.type === t)?.value || '';
      if (getP('year') && getP('month') && getP('day')) {
        fallbackDateStr = `${getP('year')}-${getP('month')}-${getP('day')}`;
      }
    } catch {}
    const dStr = mockDateStr || fallbackDateStr || now.toISOString().split('T')[0];
    const h = mockHour !== undefined ? mockHour : now.getHours();
    const m = mockMinute !== undefined ? mockMinute : now.getMinutes();
    const s = now.getSeconds();

    const dObj = new Date(`${dStr}T12:00:00Z`);
    const dayOfWeek = WEEKDAYS[dObj.getUTCDay()];

    dObj.setDate(dObj.getDate() - 1);
    const yStr = dObj.toISOString().split('T')[0];
    const yDayOfWeek = WEEKDAYS[dObj.getUTCDay()];

    return {
      dateStr: dStr,
      yesterdayStr: yStr,
      weekday: dayOfWeek,
      yesterdayWeekday: yDayOfWeek,
      hour: h,
      minute: m,
      second: s,
      isProofWindowOpen: h >= 18 && h < 24,
      isUpcoming: h < 18,
      timezone,
    };
  }

  // Live timezone evaluation
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const parts = formatter.formatToParts(now);
    const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '00';

    const year = getPart('year');
    const month = getPart('month');
    const day = getPart('day');
    const weekday = getPart('weekday');
    const hour = parseInt(getPart('hour'), 10) % 24;
    const minute = parseInt(getPart('minute'), 10);
    const second = parseInt(getPart('second'), 10);

    const dateStr = `${year}-${month}-${day}`;

    // Calculate yesterday in same timezone
    const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yParts = formatter.formatToParts(yesterdayDate);
    const getYPart = (type: string) => yParts.find((p) => p.type === type)?.value || '00';
    const yesterdayStr = `${getYPart('year')}-${getYPart('month')}-${getYPart('day')}`;
    const yesterdayWeekday = getYPart('weekday');

    return {
      dateStr,
      yesterdayStr,
      weekday,
      yesterdayWeekday,
      hour,
      minute,
      second,
      isProofWindowOpen: hour >= 18 && hour < 24,
      isUpcoming: hour < 18,
      timezone,
    };
  } catch (err) {
    // Fallback if timezone string is invalid
    const dateStr = now.toISOString().split('T')[0];
    const hour = now.getHours();
    const minute = now.getMinutes();
    const second = now.getSeconds();
    const weekday = WEEKDAYS[now.getDay()];

    const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayStr = yesterdayDate.toISOString().split('T')[0];
    const yesterdayWeekday = WEEKDAYS[yesterdayDate.getDay()];

    return {
      dateStr,
      yesterdayStr,
      weekday,
      yesterdayWeekday,
      hour,
      minute,
      second,
      isProofWindowOpen: hour >= 18 && hour < 24,
      isUpcoming: hour < 18,
      timezone: 'UTC',
    };
  }
}

export type HabitOccurrenceStatus =
  | 'upcoming'
  | 'open'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'locked';

export interface OccurrenceEvaluation {
  status: HabitOccurrenceStatus;
  canSubmitProof: boolean;
  message: string;
  badgeText: string;
  badgeVariant: 'slate' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'gray';
  windowHours: string;
  isMonthly?: boolean;
  isWeekly?: boolean;
  isFocusDay?: boolean;
  focusDateLabel?: string;
  nextFocusDate?: string;
  nextFocusDayNum?: number;
  nextFocusMonth?: string;
  nextFocusDayName?: string;
  weeklyDays?: string[];
}

export function getNextWeeklyFocusDay(
  daysOfWeek: string[],
  currentWeekday: string,
  currentDateStr: string
): {
  isToday: boolean;
  nextDayName: string;
  targetDateStr: string;
  formattedDate: string;
} {
  const normalizedSelected = (daysOfWeek && daysOfWeek.length > 0 ? daysOfWeek : ['Monday']).map((d) => {
    const found = WEEKDAYS.find((name) => name.toLowerCase().startsWith(d.trim().toLowerCase().slice(0, 3)));
    return found || d;
  });

  const curIdx = WEEKDAYS.indexOf(currentWeekday);
  const curDate = new Date(`${currentDateStr}T12:00:00Z`);

  // Is today one of the selected weekdays?
  if (normalizedSelected.includes(currentWeekday)) {
    return {
      isToday: true,
      nextDayName: currentWeekday,
      targetDateStr: currentDateStr,
      formattedDate: currentWeekday,
    };
  }

  // Look for the next upcoming focus weekday in order
  for (let offset = 1; offset <= 7; offset++) {
    const nextIdx = (curIdx + offset) % 7;
    const candidateDay = WEEKDAYS[nextIdx];
    if (normalizedSelected.includes(candidateDay)) {
      const nextDate = new Date(curDate.getTime() + offset * 24 * 60 * 60 * 1000);
      const nextDateStr = nextDate.toISOString().split('T')[0];
      return {
        isToday: false,
        nextDayName: candidateDay,
        targetDateStr: nextDateStr,
        formattedDate: candidateDay,
      };
    }
  }

  return {
    isToday: false,
    nextDayName: normalizedSelected[0] || 'Monday',
    targetDateStr: currentDateStr,
    formattedDate: normalizedSelected[0] || 'Monday',
  };
}

export function getNextMonthlyFocusDate(monthlyDates: number[], currentDateStr: string): {
  targetDateStr: string;
  formattedDate: string;
  dayNum: number;
  monthName: string;
  isToday: boolean;
} {
  const parts = currentDateStr.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10); // 1 - 12
  const currentDay = parseInt(parts[2], 10);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const sortedDates = [...(monthlyDates && monthlyDates.length > 0 ? monthlyDates : [1])].sort((a, b) => a - b);

  // Check if today is one of the monthly focus dates
  if (sortedDates.includes(currentDay)) {
    return {
      targetDateStr: currentDateStr,
      formattedDate: `${monthNames[month - 1]} ${currentDay}`,
      dayNum: currentDay,
      monthName: monthNames[month - 1].substring(0, 3).toUpperCase(),
      isToday: true,
    };
  }

  // Look for the next date this month
  const nextDayThisMonth = sortedDates.find((d) => d > currentDay);
  if (nextDayThisMonth !== undefined) {
    const mm = month < 10 ? `0${month}` : `${month}`;
    const dd = nextDayThisMonth < 10 ? `0${nextDayThisMonth}` : `${nextDayThisMonth}`;
    return {
      targetDateStr: `${year}-${mm}-${dd}`,
      formattedDate: `${monthNames[month - 1]} ${nextDayThisMonth}`,
      dayNum: nextDayThisMonth,
      monthName: monthNames[month - 1].substring(0, 3).toUpperCase(),
      isToday: false,
    };
  }

  // Otherwise, wrap around to first date of next month
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const firstDayNextMonth = sortedDates[0];
  const mm = nextMonth < 10 ? `0${nextMonth}` : `${nextMonth}`;
  const dd = firstDayNextMonth < 10 ? `0${firstDayNextMonth}` : `${firstDayNextMonth}`;

  return {
    targetDateStr: `${nextYear}-${mm}-${dd}`,
    formattedDate: `${monthNames[nextMonth - 1]} ${firstDayNextMonth}`,
    dayNum: firstDayNextMonth,
    monthName: monthNames[nextMonth - 1].substring(0, 3).toUpperCase(),
    isToday: false,
  };
}

export function evaluateHabitStatus(
  timeInfo: TimeInfo,
  submission?: any | null,
  completion?: any | null,
  habit?: any | null
): OccurrenceEvaluation {
  // SPECIAL HANDLING: Weekly Frequency Habits ("Weekly Focus Days")
  if (habit?.schedule?.frequency === 'weekly') {
    const selectedDays = habit.schedule.daysOfWeek && habit.schedule.daysOfWeek.length > 0
      ? habit.schedule.daysOfWeek
      : ['Monday'];
    const weeklyInfo = getNextWeeklyFocusDay(selectedDays, timeInfo.weekday, timeInfo.dateStr);

    // If TODAY is NOT one of the selected weekdays -> Habit is LOCKED
    if (!weeklyInfo.isToday) {
      return {
        status: 'locked',
        canSubmitProof: false,
        message: `Upcoming – Unlocks on ${weeklyInfo.nextDayName}`,
        badgeText: `Upcoming – Unlocks on ${weeklyInfo.nextDayName}`,
        badgeVariant: 'amber',
        windowHours: 'Weekly Focus Day',
        isWeekly: true,
        isFocusDay: false,
        nextFocusDate: weeklyInfo.nextDayName,
        nextFocusDayName: weeklyInfo.nextDayName,
        weeklyDays: selectedDays,
      };
    }

    // TODAY IS A SELECTED WEEKLY FOCUS DAY! ("Today's Focus")
    // 1. If approved by admin
    if (completion || submission?.status === 'approved') {
      return {
        status: 'approved',
        canSubmitProof: false,
        message: "Today's Focus: Weekly habit completed and verified by admin.",
        badgeText: "Today's Focus • Approved",
        badgeVariant: 'emerald',
        windowHours: 'Completed',
        isWeekly: true,
        isFocusDay: true,
        nextFocusDayName: weeklyInfo.nextDayName,
        weeklyDays: selectedDays,
      };
    }

    // 2. If submitted and pending admin review
    if (submission && submission.status === 'pending') {
      return {
        status: 'pending',
        canSubmitProof: false,
        message: "Today's Focus: Proof submitted. Waiting for admin review.",
        badgeText: "Today's Focus • Pending Review",
        badgeVariant: 'amber',
        windowHours: 'Submitted',
        isWeekly: true,
        isFocusDay: true,
        nextFocusDayName: weeklyInfo.nextDayName,
        weeklyDays: selectedDays,
      };
    }

    // 3. If rejected by admin
    if (submission && submission.status === 'rejected') {
      const canResubmit = timeInfo.isProofWindowOpen;
      return {
        status: 'rejected',
        canSubmitProof: canResubmit,
        message: submission.rejectionReason
          ? `Proof rejected: ${submission.rejectionReason}`
          : 'Proof was rejected by admin.',
        badgeText: "Today's Focus • Rejected",
        badgeVariant: 'rose',
        windowHours: canResubmit ? 'Resubmission Open' : 'Window Closed',
        isWeekly: true,
        isFocusDay: true,
        nextFocusDayName: weeklyInfo.nextDayName,
        weeklyDays: selectedDays,
      };
    }

    // 4. On selected focus weekday before 6:00 PM -> Upcoming / Opens at 6:00 PM
    if (timeInfo.isUpcoming) {
      return {
        status: 'upcoming',
        canSubmitProof: false,
        message: 'Proof upload opens at 6:00 PM',
        badgeText: "Today's Focus • Opens 6 PM",
        badgeVariant: 'indigo',
        windowHours: 'Opens at 6:00 PM',
        isWeekly: true,
        isFocusDay: true,
        nextFocusDayName: weeklyInfo.nextDayName,
        weeklyDays: selectedDays,
      };
    }

    // 5. On selected focus weekday between 6:00 PM and 11:59:59 PM -> Active!
    if (timeInfo.isProofWindowOpen) {
      return {
        status: 'open',
        canSubmitProof: true,
        message: "Today's Focus: Proof Upload Open (6:00 PM – 12:00 AM)",
        badgeText: "Today's Focus • Proof Upload Open",
        badgeVariant: 'emerald',
        windowHours: 'Closes at Midnight',
        isWeekly: true,
        isFocusDay: true,
        nextFocusDayName: weeklyInfo.nextDayName,
        weeklyDays: selectedDays,
      };
    }

    // 6. Outside 6 PM - 12 AM and not upcoming (e.g. past midnight unsubmitted) -> Expired
    return {
      status: 'expired',
      canSubmitProof: false,
      message: 'Weekly focus window expired at 12:00 AM midnight.',
      badgeText: "Today's Focus • Expired",
      badgeVariant: 'gray',
      windowHours: 'Expired at Midnight',
      isWeekly: true,
      isFocusDay: true,
      nextFocusDayName: weeklyInfo.nextDayName,
      weeklyDays: selectedDays,
    };
  }

  // SPECIAL HANDLING: Monthly Frequency Habits ("Monthly Focus Day")
  if (habit?.schedule?.frequency === 'monthly') {
    const monthlyDates = habit.schedule.monthlyDates || [1];
    const monthlyInfo = getNextMonthlyFocusDate(monthlyDates, timeInfo.dateStr);

    // If TODAY is NOT the selected monthly focus date -> Habit is LOCKED
    if (!monthlyInfo.isToday) {
      return {
        status: 'locked',
        canSubmitProof: false,
        message: `Upcoming – Unlocks on ${monthlyInfo.formattedDate}`,
        badgeText: `Upcoming – Unlocks on ${monthlyInfo.formattedDate}`,
        badgeVariant: 'amber',
        windowHours: 'Monthly Focus Day',
        isMonthly: true,
        isFocusDay: false,
        focusDateLabel: monthlyInfo.formattedDate,
        nextFocusDate: monthlyInfo.formattedDate,
        nextFocusDayNum: monthlyInfo.dayNum,
        nextFocusMonth: monthlyInfo.monthName,
      };
    }

    // TODAY IS THE MONTHLY FOCUS DAY! ("Today's Focus")
    // 1. If approved by admin
    if (completion || submission?.status === 'approved') {
      return {
        status: 'approved',
        canSubmitProof: false,
        message: "Today's Focus: Monthly habit completed and verified by admin.",
        badgeText: "Today's Focus • Approved",
        badgeVariant: 'emerald',
        windowHours: 'Completed',
        isMonthly: true,
        isFocusDay: true,
        focusDateLabel: monthlyInfo.formattedDate,
        nextFocusDate: monthlyInfo.formattedDate,
        nextFocusDayNum: monthlyInfo.dayNum,
        nextFocusMonth: monthlyInfo.monthName,
      };
    }

    // 2. If submitted and pending admin review
    if (submission && submission.status === 'pending') {
      return {
        status: 'pending',
        canSubmitProof: false,
        message: "Today's Focus: Proof submitted. Waiting for admin review.",
        badgeText: "Today's Focus • Pending Review",
        badgeVariant: 'amber',
        windowHours: 'Submitted',
        isMonthly: true,
        isFocusDay: true,
        focusDateLabel: monthlyInfo.formattedDate,
        nextFocusDate: monthlyInfo.formattedDate,
        nextFocusDayNum: monthlyInfo.dayNum,
        nextFocusMonth: monthlyInfo.monthName,
      };
    }

    // 3. If rejected by admin
    if (submission && submission.status === 'rejected') {
      const canResubmit = timeInfo.isProofWindowOpen;
      return {
        status: 'rejected',
        canSubmitProof: canResubmit,
        message: submission.rejectionReason
          ? `Proof rejected: ${submission.rejectionReason}`
          : 'Proof was rejected by admin.',
        badgeText: "Today's Focus • Rejected",
        badgeVariant: 'rose',
        windowHours: canResubmit ? 'Resubmission Open' : 'Window Closed',
        isMonthly: true,
        isFocusDay: true,
        focusDateLabel: monthlyInfo.formattedDate,
        nextFocusDate: monthlyInfo.formattedDate,
        nextFocusDayNum: monthlyInfo.dayNum,
        nextFocusMonth: monthlyInfo.monthName,
      };
    }

    // 4. On selected date, before 6:00 PM -> Upcoming / Opens at 6:00 PM
    if (timeInfo.isUpcoming) {
      return {
        status: 'upcoming',
        canSubmitProof: false,
        message: 'Proof upload opens at 6:00 PM',
        badgeText: "Today's Focus • Opens 6 PM",
        badgeVariant: 'indigo',
        windowHours: 'Opens at 6:00 PM',
        isMonthly: true,
        isFocusDay: true,
        focusDateLabel: monthlyInfo.formattedDate,
        nextFocusDate: monthlyInfo.formattedDate,
        nextFocusDayNum: monthlyInfo.dayNum,
        nextFocusMonth: monthlyInfo.monthName,
      };
    }

    // 5. On selected date, 6:00 PM – 11:59:59 PM -> Activated / Proof Upload Open
    if (timeInfo.isProofWindowOpen) {
      return {
        status: 'open',
        canSubmitProof: true,
        message: "Today's Focus: Proof Upload Open (6:00 PM – 12:00 AM)",
        badgeText: "Today's Focus • Proof Upload Open",
        badgeVariant: 'emerald',
        windowHours: 'Closes at Midnight',
        isMonthly: true,
        isFocusDay: true,
        focusDateLabel: monthlyInfo.formattedDate,
        nextFocusDate: monthlyInfo.formattedDate,
        nextFocusDayNum: monthlyInfo.dayNum,
        nextFocusMonth: monthlyInfo.monthName,
      };
    }

    // 6. Outside 6 PM - 12 AM and not upcoming (e.g. at midnight unsubmitted) -> Expired
    return {
      status: 'expired',
      canSubmitProof: false,
      message: 'Monthly focus window expired at 12:00 AM midnight.',
      badgeText: "Today's Focus • Expired",
      badgeVariant: 'gray',
      windowHours: 'Expired at Midnight',
      isMonthly: true,
      isFocusDay: true,
      focusDateLabel: monthlyInfo.formattedDate,
      nextFocusDate: monthlyInfo.formattedDate,
      nextFocusDayNum: monthlyInfo.dayNum,
      nextFocusMonth: monthlyInfo.monthName,
    };
  }

  // SPECIAL HANDLING: One-Day Habits (active only on their selected YYYY-MM-DD date in user timezone)
  if (habit?.schedule?.frequency === 'one_day') {
    const rawSched =
      habit.schedule.scheduledDate ||
      habit.schedule.endDate ||
      habit.schedule.startDate ||
      habit.createdAt;
    const schedStr =
      typeof rawSched === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawSched.trim())
        ? rawSched.trim()
        : rawSched
        ? getZonedDateTimeParts(new Date(rawSched), timeInfo.timezone).dateStr
        : timeInfo.dateStr;

    if (habit.lifecycleStatus === 'expired' || timeInfo.dateStr > schedStr) {
      return {
        status: 'expired',
        canSubmitProof: false,
        message: `One-day habit for ${schedStr} expired at midnight (${timeInfo.timezone}).`,
        badgeText: 'Expired',
        badgeVariant: 'gray',
        windowHours: `Ended ${schedStr}`,
        focusDateLabel: schedStr,
      };
    }

    if (timeInfo.dateStr < schedStr) {
      return {
        status: 'locked',
        canSubmitProof: false,
        message: `Scheduled for ${schedStr}. Unlocks on that date.`,
        badgeText: `Scheduled • ${schedStr}`,
        badgeVariant: 'indigo',
        windowHours: schedStr,
        focusDateLabel: schedStr,
      };
    }

    // Selected day matches today -> evaluate using today's proof submission/completion status below
  }

  // STANDARD DAILY HABITS EVALUATION
  // 1. If admin approved (completion exists or submission status is approved)
  if (completion || submission?.status === 'approved') {
    return {
      status: 'approved',
      canSubmitProof: false,
      message: 'Habit completed and verified by admin.',
      badgeText: 'Approved',
      badgeVariant: 'emerald',
      windowHours: 'Completed',
    };
  }

  // 2. If submitted and waiting for admin review
  if (submission && submission.status === 'pending') {
    return {
      status: 'pending',
      canSubmitProof: false,
      message: 'Proof submitted. Waiting for admin review.',
      badgeText: 'Pending Admin Review',
      badgeVariant: 'amber',
      windowHours: 'Submitted',
    };
  }

  // 3. If admin rejected submission
  if (submission && submission.status === 'rejected') {
    const canResubmit = timeInfo.isProofWindowOpen;
    return {
      status: 'rejected',
      canSubmitProof: canResubmit,
      message: submission.rejectionReason
        ? `Proof rejected: ${submission.rejectionReason}`
        : 'Proof was rejected by admin.',
      badgeText: 'Rejected',
      badgeVariant: 'rose',
      windowHours: canResubmit ? 'Resubmission Open' : 'Window Closed',
    };
  }

  // 4. No submission yet: Check timing window
  if (timeInfo.isUpcoming) {
    return {
      status: 'upcoming',
      canSubmitProof: false,
      message: 'Proof upload opens at 6:00 PM',
      badgeText: 'Upcoming',
      badgeVariant: 'slate',
      windowHours: 'Opens at 6:00 PM',
    };
  }

  if (timeInfo.isProofWindowOpen) {
    return {
      status: 'open',
      canSubmitProof: true,
      message: 'Proof Upload Open (6:00 PM – 11:59 PM)',
      badgeText: 'Proof Upload Open',
      badgeVariant: 'emerald',
      windowHours: 'Closes at 11:59 PM',
    };
  }

  // If outside 18:00 - 23:59:59 and not upcoming (e.g. past midnight for past occurrences)
  return {
    status: 'expired',
    canSubmitProof: false,
    message: 'Submission window expired at 12:00 AM midnight.',
    badgeText: 'Expired',
    badgeVariant: 'gray',
    windowHours: 'Expired at Midnight',
  };
}

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function normalizeTimezone(timezone?: string): string {
  const candidate = typeof timezone === 'string' && timezone.trim().length > 0
    ? timezone.trim()
    : 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return 'Asia/Kolkata';
  }
}

export function getZonedDateTimeParts(
  date: Date,
  timezone: string = 'Asia/Kolkata'
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateStr: string;
  timeStr: string;
  weekdayShort: string;
  timezone: string;
} {
  const tz = normalizeTimezone(timezone);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '00';

  const year = parseInt(getPart('year'), 10);
  const month = parseInt(getPart('month'), 10);
  const day = parseInt(getPart('day'), 10);
  const hour = parseInt(getPart('hour'), 10) % 24;
  const minute = parseInt(getPart('minute'), 10);
  const second = parseInt(getPart('second'), 10);
  const weekdayShort = getPart('weekday').slice(0, 3);

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const min = String(minute).padStart(2, '0');

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateStr: `${year}-${mm}-${dd}`,
    timeStr: `${hh}:${min}`,
    weekdayShort,
    timezone: tz,
  };
}

/**
 * Resolves a wall-clock date & time (YYYY-MM-DD HH:mm) in a specific IANA timezone
 * into the exact UTC Date instant, safely handling DST transitions.
 */
export function resolveZonedDateTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timezone: string = 'Asia/Kolkata'
): Date {
  const tz = normalizeTimezone(timezone);
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let utcMs = targetAsUtc;

  for (let pass = 0; pass < 3; pass++) {
    const zoned = getZonedDateTimeParts(new Date(utcMs), tz);
    const zonedAsUtc = Date.UTC(
      zoned.year,
      zoned.month - 1,
      zoned.day,
      zoned.hour,
      zoned.minute,
      zoned.second,
      0
    );
    const diffMs = targetAsUtc - zonedAsUtc;
    if (diffMs === 0) break;
    utcMs += diffMs;
  }

  return new Date(utcMs);
}

/**
 * Timezone- and DST-safe next alarm occurrence calculator.
 * Always evaluates wall-clock HH:mm and weekday repeat rules in the user's IANA timezone
 * instead of the server host timezone (e.g. UTC on serverless).
 */
export function computeZonedNextOccurrence(options: {
  dateStr?: string;
  timeStr: string;
  repeatDays?: string[];
  timezone?: string;
  now?: Date;
  minFutureMs?: number;
}): {
  scheduledAt: Date;
  dateStr: string;
  timeStr: string;
  timezone: string;
} {
  const tz = normalizeTimezone(options.timezone);
  const [hoursStr, minsStr] = (options.timeStr || '08:00').split(':');
  const hour = Math.min(23, Math.max(0, parseInt(hoursStr, 10) || 0));
  const minute = Math.min(59, Math.max(0, parseInt(minsStr, 10) || 0));
  const normalizedTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  const cleanRepeat = (options.repeatDays || [])
    .map((d) => String(d).trim().slice(0, 3).toLowerCase())
    .filter((d) => SHORT_WEEKDAYS.some((w) => w.toLowerCase() === d));

  const now = options.now || new Date();
  const minThresholdMs = options.minFutureMs !== undefined ? options.minFutureMs : now.getTime();

  // Explicit one-shot date
  if (
    cleanRepeat.length === 0 &&
    options.dateStr &&
    /^\d{4}-\d{2}-\d{2}$/.test(options.dateStr.trim())
  ) {
    const [y, m, d] = options.dateStr.trim().split('-').map((n) => parseInt(n, 10));
    const scheduledAt = resolveZonedDateTime(y, m, d, hour, minute, tz);
    return {
      scheduledAt,
      dateStr: options.dateStr.trim(),
      timeStr: normalizedTime,
      timezone: tz,
    };
  }

  // Evaluate civil calendar days starting from minThresholdMs in user's timezone
  const startParts = getZonedDateTimeParts(new Date(minThresholdMs), tz);
  for (let offset = 0; offset <= 8; offset++) {
    const civilNoon = new Date(
      Date.UTC(startParts.year, startParts.month - 1, startParts.day + offset, 12, 0, 0, 0)
    );
    const cy = civilNoon.getUTCFullYear();
    const cm = civilNoon.getUTCMonth() + 1;
    const cd = civilNoon.getUTCDate();
    const dayShort = SHORT_WEEKDAYS[civilNoon.getUTCDay()].toLowerCase();

    if (cleanRepeat.length > 0 && !cleanRepeat.includes(dayShort)) {
      continue;
    }

    const candidate = resolveZonedDateTime(cy, cm, cd, hour, minute, tz);
    if (candidate.getTime() > minThresholdMs) {
      const mm = String(cm).padStart(2, '0');
      const dd = String(cd).padStart(2, '0');
      return {
        scheduledAt: candidate,
        dateStr: `${cy}-${mm}-${dd}`,
        timeStr: normalizedTime,
        timezone: tz,
      };
    }
  }

  // Guaranteed fallback: tomorrow at requested wall-clock time in tz
  const tomorrowNoon = new Date(
    Date.UTC(startParts.year, startParts.month - 1, startParts.day + 1, 12, 0, 0, 0)
  );
  const ty = tomorrowNoon.getUTCFullYear();
  const tm = tomorrowNoon.getUTCMonth() + 1;
  const td = tomorrowNoon.getUTCDate();
  return {
    scheduledAt: resolveZonedDateTime(ty, tm, td, hour, minute, tz),
    dateStr: `${ty}-${String(tm).padStart(2, '0')}-${String(td).padStart(2, '0')}`,
    timeStr: normalizedTime,
    timezone: tz,
  };
}
