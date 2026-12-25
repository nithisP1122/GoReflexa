'use client';

import React, { useState } from 'react';
import { Habit } from '../types';
import {
  Flame,
  Clock,
  Calendar,
  CheckCircle2,
  Trash2,
  ArrowUpRight,
  Lock,
  UploadCloud,
  AlertCircle,
  Sparkles,
  ChevronDown,
  Edit3,
} from 'lucide-react';

interface HabitCardProps {
  habit: Habit;
  onSubmitProof: (habit: Habit) => void;
  onEdit: (habit: Habit) => void;
  onDelete: (habitId: string) => void;
}

// Earthy, refined Category Illustrations to match the Stitch design palette
const CategoryIllustration: React.FC<{ category: string; compact?: boolean }> = ({ category, compact = false }) => {
  const cat = (category || '').toLowerCase();
  const boxSize = compact ? 'h-12 w-12 p-1.5' : 'h-14 w-14 p-2';
  const svgSize = compact ? 'h-8 w-8' : 'h-10 w-10';

  if (cat.includes('fit') || cat.includes('workout') || cat.includes('gym')) {
    return (
      <div className={`relative flex ${boxSize} shrink-0 items-center justify-center rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-xs`}>
        <svg viewBox="0 0 64 64" fill="none" className={svgSize}>
          <circle cx="32" cy="32" r="28" fill="#FAF7F0" />
          <path
            d="M26 18c0-3.3 2.7-6 6-6s6 2.7 6 6v3h-12v-3z"
            stroke="#FFB547"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="32" cy="38" r="14" fill="#FFB547" />
          <circle cx="32" cy="38" r="9" fill="#FF9B26" />
          <path d="M46 16l3 5-5-1 2 4" stroke="#D9822B" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (cat.includes('read') || cat.includes('book')) {
    return (
      <div className={`relative flex ${boxSize} shrink-0 items-center justify-center rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-xs`}>
        <svg viewBox="0 0 64 64" fill="none" className={svgSize}>
          <circle cx="32" cy="32" r="28" fill="#FAF7F0" />
          <path
            d="M32 20c-4-4-9-4-15-4v24c6 0 11 1 15 5 4-4 9-5 15-5V16c-6 0-11 0-15 4z"
            fill="#174F4B"
          />
          <path
            d="M32 20v24M17 16v24M47 16v24"
            stroke="#174F4B"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path d="M38 16v10l-3-2-3 2V16" fill="#174F4B" />
        </svg>
      </div>
    );
  }

  if (cat.includes('learn') || cat.includes('study') || cat.includes('skill')) {
    return (
      <div className={`relative flex ${boxSize} shrink-0 items-center justify-center rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-xs`}>
        <svg viewBox="0 0 64 64" fill="none" className={svgSize}>
          <circle cx="32" cy="32" r="28" fill="#FAF7F0" />
          <path d="M32 16L14 25l18 9 18-9-18-9z" fill="#174F4B" />
          <path d="M20 28v11c0 5 5.4 9 12 9s12-4 12-9V28" stroke="#174F4B" strokeWidth="2.5" />
          <path d="M46 26v12" stroke="#174F4B" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="46" cy="39" r="2" fill="#FFB547" />
        </svg>
      </div>
    );
  }

  if (cat.includes('health') || cat.includes('diet') || cat.includes('water')) {
    return (
      <div className={`relative flex ${boxSize} shrink-0 items-center justify-center rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-xs`}>
        <svg viewBox="0 0 64 64" fill="none" className={svgSize}>
          <circle cx="32" cy="32" r="28" fill="#FAF7F0" />
          <path
            d="M32 46s-14-8.5-14-18c0-5 4-9 9-9 3.5 0 5 2 5 2s1.5-2 5-2c5 0 9 4 9 9 0 9.5-14 18-14 18z"
            fill="#174F4B"
          />
          <path
            d="M32 24v8M28 28h8"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  if (cat.includes('meditat') || cat.includes('mind') || cat.includes('calm')) {
    return (
      <div className={`relative flex ${boxSize} shrink-0 items-center justify-center rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-xs`}>
        <svg viewBox="0 0 64 64" fill="none" className={svgSize}>
          <circle cx="32" cy="32" r="28" fill="#FAF7F0" />
          <circle cx="32" cy="22" r="7" fill="#174F4B" />
          <path
            d="M20 44c0-7 5.5-12 12-12s12 5 12 12"
            stroke="#174F4B"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="32" cy="28" r="1.5" fill="#174F4B" />
        </svg>
      </div>
    );
  }

  // Default: Productivity / Focus
  return (
    <div className={`relative flex ${boxSize} shrink-0 items-center justify-center rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-xs`}>
      <svg viewBox="0 0 64 64" fill="none" className={svgSize}>
        <circle cx="32" cy="32" r="28" fill="#FAF7F0" />
        <rect x="22" y="24" width="20" height="24" rx="4" fill="#174F4B" />
        <path d="M26 18h12v6H26z" fill="#174F4B" />
        <path d="M28 32h8M28 38h5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const HabitCard: React.FC<HabitCardProps> = React.memo(({
  habit,
  onSubmitProof,
  onEdit,
  onDelete,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const isMonthly = habit.schedule.frequency === 'monthly';
  const isWeekly = habit.schedule.frequency === 'weekly';
  const isDaily = !isMonthly && !isWeekly;

  // Monthly Focus calculations
  const getMonthlyFocusDetails = () => {
    const dates = habit.schedule.monthlyDates || [1];
    const now = new Date();
    const currentDay = now.getDate();
    const currentMonth = now.getMonth();

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const fullMonthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    const sortedDates = [...dates].sort((a, b) => a - b);
    const isToday = sortedDates.includes(currentDay);

    if (isToday) {
      return {
        formattedDate: `${fullMonthNames[currentMonth]} ${currentDay}`,
        dayNum: currentDay,
        monthName: monthNames[currentMonth],
        isFocusDay: true,
      };
    }

    const nextDay = sortedDates.find((d) => d > currentDay);
    if (nextDay !== undefined) {
      return {
        formattedDate: `${fullMonthNames[currentMonth]} ${nextDay}`,
        dayNum: nextDay,
        monthName: monthNames[currentMonth],
        isFocusDay: false,
      };
    }

    const nextMonthIndex = (currentMonth + 1) % 12;
    const firstDay = sortedDates[0];
    return {
      formattedDate: `${fullMonthNames[nextMonthIndex]} ${firstDay}`,
      dayNum: firstDay,
      monthName: monthNames[nextMonthIndex],
      isFocusDay: false,
    };
  };

  // Weekly Focus calculations
  const getWeeklyFocusDetails = () => {
    const selectedDays = habit.weeklyDays && habit.weeklyDays.length > 0
      ? habit.weeklyDays
      : habit.schedule.daysOfWeek && habit.schedule.daysOfWeek.length > 0
      ? habit.schedule.daysOfWeek
      : ['Monday'];

    const now = new Date();
    const currentWeekday = WEEKDAYS[now.getDay()];

    const normalizedSelected = selectedDays.map((d) => {
      const found = WEEKDAYS.find((w) => w.toLowerCase().startsWith(d.trim().toLowerCase().slice(0, 3)));
      return found || d;
    });

    const isToday = normalizedSelected.includes(currentWeekday);
    let nextDay = habit.nextFocusDayName;

    if (!nextDay) {
      const curIdx = WEEKDAYS.indexOf(currentWeekday);
      for (let offset = 1; offset <= 7; offset++) {
        const candidate = WEEKDAYS[(curIdx + offset) % 7];
        if (normalizedSelected.includes(candidate)) {
          nextDay = candidate;
          break;
        }
      }
    }

    return {
      selectedDays: normalizedSelected,
      isToday,
      nextDayName: nextDay || normalizedSelected[0] || 'Monday',
      currentWeekday,
    };
  };

  const monthlyDetails = isMonthly ? getMonthlyFocusDetails() : null;
  const isMonthlyFocusDay = isMonthly ? (habit.isFocusDay ?? monthlyDetails?.isFocusDay ?? false) : false;

  const weeklyDetails = isWeekly ? getWeeklyFocusDetails() : null;
  const isWeeklyFocusDay = isWeekly ? (habit.isFocusDay ?? weeklyDetails?.isToday ?? false) : false;

  const isFocusDay = isMonthly ? isMonthlyFocusDay : isWeekly ? isWeeklyFocusDay : true;

  const status = habit.occurrenceStatus || (habit.isCompletedToday ? 'approved' : 'upcoming');
  const isApproved = habit.lifecycleStatus === 'completed' || status === 'approved' || habit.isCompletedToday;
  const isPending = status === 'pending';
  const isRejected = status === 'rejected';
  const isOpen = status === 'open';
  const isUpcoming = status === 'upcoming';
  const isExpired = habit.lifecycleStatus === 'expired' || status === 'expired';
  const isLocked = status === 'locked' || (isMonthly && !isMonthlyFocusDay) || (isWeekly && !isWeeklyFocusDay);

  const getFrequencyLabel = () => {
    if (habit.schedule.frequency === 'one_day') {
      const dateLbl = habit.schedule.scheduledDate || habit.focusDateLabel || '';
      return dateLbl ? `One-Day (${dateLbl})` : 'One-Day';
    }
    if (habit.schedule.frequency === 'daily') return 'Daily';
    if (habit.schedule.frequency === 'weekly') {
      const days = habit.schedule.daysOfWeek?.length
        ? habit.schedule.daysOfWeek.map((d) => d.substring(0, 3)).join(', ')
        : 'Weekly';
      return `Weekly (${days})`;
    }
    if (habit.schedule.frequency === 'monthly') {
      const dates = habit.schedule.monthlyDates?.length
        ? habit.schedule.monthlyDates.join(', ')
        : 'Monthly';
      return `Monthly (${dates}th)`;
    }
    return habit.schedule.frequency;
  };

  return (
    <div
      className={`group relative flex flex-col rounded-2xl sm:rounded-3xl border bg-[#FAF7F0] shadow-card transition-all duration-200 overflow-hidden ${
        isApproved
          ? 'border-[#E3DDD0] hover:border-[#174F4B]/40'
          : isPending
          ? 'border-[#FFB547]/30'
          : isRejected
          ? 'border-[#174F4B]/30'
          : isFocusDay && isOpen
          ? 'border-[#174F4B] ring-1 ring-[#174F4B]/30'
          : isLocked
          ? 'border-[#E3DDD0] bg-[#FAF7F0]/70'
          : 'border-[#E3DDD0] hover:border-[#174F4B]/40'
      }`}
    >
      {/* 1. Sleek Compact Collapsed Header (Always Visible) */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="p-3 sm:p-3.5 flex items-center justify-between gap-3 cursor-pointer select-none hover:bg-[#DCE7DF]/55 transition-colors"
      >
        {/* Left: Icon, Name, Category */}
        <div className="flex items-center space-x-3 min-w-0 flex-1">
          <CategoryIllustration category={habit.category} compact={true} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center space-x-1.5 flex-wrap">
              <span className="inline-block rounded-md bg-[#FAF7F0] border border-[#E3DDD0] px-2 py-0.5 text-[10px] font-bold text-[#174F4B] uppercase tracking-wide">
                {habit.category}
              </span>
              <span className="text-[10px] text-[#48565C] font-medium hidden xs:inline">
                • {getFrequencyLabel()}
              </span>
            </div>
            <h3 className="font-bold text-sm sm:text-base text-[#263746] truncate mt-0.5">
              {habit.name}
            </h3>
          </div>
        </div>

        {/* Right: Streak, Status Indicator & Expand Chevron */}
        <div className="flex items-center space-x-2 sm:space-x-2.5 shrink-0">
          {/* Current Streak Indicator */}
          <div className="flex items-center space-x-1 rounded-xl bg-[#FFB547]/15 border border-[#FFB547]/30 px-2 sm:px-2.5 py-1 text-xs font-bold text-[#FFB547]">
            <Flame className="h-3.5 w-3.5 fill-[#FFB547]" />
            <span>{habit.currentStreak || 0}d</span>
          </div>

          {/* Compact Status Indicator Badge */}
          {isApproved ? (
            <span className="inline-flex items-center space-x-1 rounded-xl bg-[#174F4B]/15 border border-[#174F4B]/30 px-2.5 py-1 text-[11px] font-bold text-[#174F4B]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#174F4B]" />
              <span className="hidden sm:inline">Done</span>
            </span>
          ) : isPending ? (
            <span className="inline-flex items-center space-x-1 rounded-xl bg-[#FFB547]/15 border border-[#FFB547]/30 px-2.5 py-1 text-[11px] font-bold text-[#FFB547]">
              <Clock className="h-3.5 w-3.5 text-[#FFB547] animate-spin" />
              <span className="hidden sm:inline">Pending</span>
            </span>
          ) : isRejected ? (
            <span className="inline-flex items-center space-x-1 rounded-xl bg-[#174F4B]/15 border border-[#174F4B]/30 px-2.5 py-1 text-[11px] font-bold text-[#174F4B]">
              <AlertCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Needs Attention</span>
            </span>
          ) : isFocusDay && isOpen ? (
            <span className="inline-flex items-center space-x-1 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] px-2.5 py-1 text-[11px] font-bold text-white shadow-glow">
              <UploadCloud className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Submit Proof</span>
            </span>
          ) : isExpired ? (
            <span className="inline-flex items-center space-x-1 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] px-2.5 py-1 text-[11px] font-semibold text-[#48565C]">
              <Clock className="h-3 w-3" />
              <span className="hidden sm:inline">Expired</span>
            </span>
          ) : isLocked ? (
            <span className="inline-flex items-center space-x-1 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] px-2 py-1 text-[10px] font-semibold text-[#48565C]">
              <Lock className="h-3 w-3" />
              <span className="hidden sm:inline">Locked</span>
            </span>
          ) : (
            <span className="inline-flex items-center space-x-1 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] px-2.5 py-1 text-[11px] font-semibold text-[#48565C]">
              <Clock className="h-3 w-3" />
              <span className="hidden sm:inline">Scheduled</span>
            </span>
          )}

          {/* Expand/Collapse Arrow Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsExpanded(!isExpanded);
            }}
            aria-label={isExpanded ? 'Collapse habit' : 'Expand habit'}
            className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] text-[#48565C] hover:text-[#263746] hover:bg-[#DCE7DF]/55 transition-colors cursor-pointer"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                isExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* 2. Expanded Section (Smoothly Revealed on Expand) */}
      {isExpanded && (
        <div className="border-t border-[#E3DDD0] p-4 sm:p-5 space-y-4 bg-[#FAF7F0]/60 animate-in fade-in duration-200">
          {/* Full Habit Description */}
          {habit.description && (
            <p className="text-xs text-[#48565C] leading-relaxed">
              {habit.description}
            </p>
          )}

          {/* Key Habit Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0]">
              <span className="text-[10px] font-bold uppercase text-[#48565C] block">Frequency</span>
              <span className="font-bold text-[#263746] truncate block mt-0.5">{getFrequencyLabel()}</span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0]">
              <span className="text-[10px] font-bold uppercase text-[#48565C] block">Schedule Time</span>
              <span className="font-bold text-[#263746] truncate block mt-0.5">
                {habit.schedule.startTime} – {habit.schedule.endTime}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0]">
              <span className="text-[10px] font-bold uppercase text-[#48565C] block">Completions</span>
              <span className="font-bold text-[#174F4B] block mt-0.5">
                {habit.totalCompletions || 0} Total
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0]">
              <span className="text-[10px] font-bold uppercase text-[#48565C] block">Dates</span>
              <span className="font-bold text-[#263746] truncate block mt-0.5">
                {habit.schedule?.startDate ? new Date(habit.schedule.startDate).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'Ongoing'}
                {habit.schedule?.endDate ? ` – ${new Date(habit.schedule.endDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : ''}
              </span>
            </div>
          </div>

          {/* Weekly Focus Days Section (if Weekly) */}
          {isWeekly && weeklyDetails && (
            <div className="rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] p-3.5 shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#174F4B] bg-[#FAF7F0] px-2 py-0.5 rounded-md border border-[#E3DDD0]">
                  Weekly Focus Days
                </span>
                <span className="text-[11px] font-bold text-[#263746]">
                  {isWeeklyFocusDay ? "Active Today" : `Unlocks on ${weeklyDetails.nextDayName}`}
                </span>
              </div>

              {/* 7-Day Calendar Strip */}
              <div className="mt-3 grid grid-cols-7 gap-1 text-center">
                {[
                  { label: 'Mon', full: 'Monday' },
                  { label: 'Tue', full: 'Tuesday' },
                  { label: 'Wed', full: 'Wednesday' },
                  { label: 'Thu', full: 'Thursday' },
                  { label: 'Fri', full: 'Friday' },
                  { label: 'Sat', full: 'Saturday' },
                  { label: 'Sun', full: 'Sunday' },
                ].map((day) => {
                  const isSelected = weeklyDetails.selectedDays.some((sd) =>
                    sd.toLowerCase().startsWith(day.full.toLowerCase().slice(0, 3))
                  );
                  const isCurrentToday = weeklyDetails.currentWeekday
                    .toLowerCase()
                    .startsWith(day.full.toLowerCase().slice(0, 3));

                  return (
                    <div
                      key={day.full}
                      className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
                        isSelected
                          ? isCurrentToday
                            ? 'bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow font-extrabold'
                            : 'bg-[#DCE7DF]/55 text-[#263746] font-bold border border-[#E3DDD0]'
                          : isCurrentToday
                          ? 'bg-[#FAF7F0] text-[#263746] font-semibold border border-[#174F4B]/40'
                          : 'bg-[#FAF7F0] text-[#48565C] font-medium border border-[#E3DDD0]'
                      }`}
                    >
                      <span className="text-[9px] uppercase tracking-wider">{day.label}</span>
                      <div className="mt-0.5 flex h-1.5 w-1.5 items-center justify-center">
                        {isSelected && <span className="h-1 w-1 rounded-full bg-[#174F4B]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Monthly Focus Day Section (if Monthly) */}
          {isMonthly && monthlyDetails && (
            <div className="rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] p-3.5 shadow-card">
              <div className="flex items-center space-x-3.5">
                <div className="flex flex-col items-center justify-center rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-xs h-13 w-12 shrink-0 overflow-hidden">
                  <div className="w-full bg-[#DCE7DF]/55 border-b border-[#E3DDD0] text-[9px] font-bold text-[#174F4B] text-center py-0.5 uppercase tracking-wider">
                    {monthlyDetails.monthName}
                  </div>
                  <div className="text-base font-black text-[#263746] leading-tight">
                    {monthlyDetails.dayNum}
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#174F4B] bg-[#FAF7F0] px-2 py-0.5 rounded-md border border-[#E3DDD0]">
                    Monthly Focus Day
                  </span>
                  <p className="mt-1 text-xs font-bold text-[#263746]">
                    {isMonthlyFocusDay
                      ? "Today's Focus • Unlocked!"
                      : `Upcoming – Unlocks on ${monthlyDetails.formattedDate}`}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Proof Status & Action Workflow */}
          <div className="pt-2">
            {/* 1. Monthly Habit Locked State */}
            {isMonthly && !isMonthlyFocusDay && (
              <button
                disabled
                className="flex w-full items-center justify-center space-x-2 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] py-2.5 px-4 text-xs font-semibold text-[#48565C] cursor-not-allowed"
              >
                <Lock className="h-3.5 w-3.5 text-[#48565C]" />
                <span>Locked • Unlocks on {monthlyDetails?.formattedDate || 'Monthly Date'}</span>
              </button>
            )}

            {/* 2. Weekly Habit Locked State */}
            {isWeekly && !isWeeklyFocusDay && (
              <button
                disabled
                className="flex w-full items-center justify-center space-x-2 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] py-2.5 px-4 text-xs font-semibold text-[#48565C] cursor-not-allowed"
              >
                <Lock className="h-3.5 w-3.5 text-[#48565C]" />
                <span>Locked • Unlocks on {weeklyDetails?.nextDayName || 'Next Focus Day'}</span>
              </button>
            )}

            {/* 3. Approved State */}
            {isFocusDay && isApproved && (
              <div className="rounded-2xl bg-[#FAF7F0] border border-[#174F4B]/40 p-3 text-xs text-[#174F4B] shadow-card">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-1.5 font-bold">
                    <CheckCircle2 className="h-4 w-4 text-[#174F4B]" />
                    <span>{(isMonthly || isWeekly) ? "Today's Focus • Approved" : 'Completed & Approved'}</span>
                  </div>
                  <span className="font-extrabold text-[10px] uppercase bg-[#174F4B]/20 border border-[#174F4B]/40 text-[#174F4B] px-2 py-0.5 rounded-full shrink-0">
                    +10 Honor Points
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-[#48565C] font-medium leading-relaxed bg-[#FAF7F0] rounded-xl p-2 border border-[#E3DDD0]">
                  &ldquo;You&apos;re amazing! 🎉 Your habit has been approved! You earned +10 Honor Points! 💚&rdquo;
                </p>
              </div>
            )}

            {/* 4. Pending Admin Review */}
            {isFocusDay && !isApproved && isPending && (
              <div className="flex w-full items-center justify-center space-x-2 rounded-2xl bg-[#FAF7F0] border border-[#FFB547]/40 py-2.5 px-4 text-xs font-bold text-[#FFB547] shadow-card">
                <Clock className="h-4 w-4 text-[#FFB547] animate-spin" />
                <span>{(isMonthly || isWeekly) ? "Today's Focus • Pending Admin Review" : 'Submitted • Pending Admin Review'}</span>
              </div>
            )}

            {/* 5. Proof Window Open (6:00 PM – 11:59:59 PM) */}
            {isFocusDay && !isApproved && !isPending && isOpen && (
              <button
                onClick={() => onSubmitProof(habit)}
                className="flex w-full items-center justify-center space-x-2 rounded-2xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 py-2.5 px-4 text-xs font-bold text-white shadow-glow transition transform active:scale-98 cursor-pointer"
              >
                <UploadCloud className="h-4 w-4 text-[#263746]" />
                <span>{(isMonthly || isWeekly) ? "Submit Proof & Complete Focus" : "Submit Proof & Complete"}</span>
                <ArrowUpRight className="h-4 w-4 text-[#263746]" />
              </button>
            )}

            {/* 6. Upcoming (Before 6:00 PM on focus day) */}
            {isFocusDay && !isApproved && !isPending && !isOpen && isUpcoming && (
              <button
                disabled
                className="flex w-full items-center justify-center space-x-2 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] py-2.5 px-4 text-xs font-semibold text-[#48565C] cursor-not-allowed"
              >
                <Lock className="h-3.5 w-3.5 text-[#48565C]" />
                <span>{(isMonthly || isWeekly) ? "Today's Focus • Scheduled for evening" : "Scheduled • Proof submission opens 6:00 PM"}</span>
              </button>
            )}

            {/* 7. Rejected by Admin */}
            {isFocusDay && !isApproved && !isPending && isRejected && (
              <div className="space-y-2 w-full">
                <div className="rounded-2xl bg-[#FAF7F0] border border-[#174F4B]/40 p-3 text-xs text-[#174F4B]">
                  <div className="flex items-center space-x-1.5 font-bold">
                    <AlertCircle className="h-4 w-4 text-[#174F4B]" />
                    <span>Proof Needs Attention</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#48565C] font-medium leading-relaxed bg-[#FAF7F0] rounded-xl p-2 border border-[#E3DDD0]">
                    &ldquo;It&apos;s okay! Don&apos;t feel bad. 💚 Take a little step and try again. I believe in you!&rdquo;
                  </p>
                  {habit.todaySubmission?.rejectionReason && (
                    <div className="mt-1.5 text-[11px] text-[#174F4B] italic">
                      <strong>Admin Note:</strong> &ldquo;{habit.todaySubmission.rejectionReason}&rdquo;
                    </div>
                  )}
                </div>

                {habit.canSubmitProof ? (
                  <button
                    onClick={() => onSubmitProof(habit)}
                    className="flex w-full items-center justify-center space-x-2 rounded-2xl bg-[#174F4B] hover:bg-[#e04354] py-2.5 px-4 text-xs font-bold text-white shadow-xs transition cursor-pointer"
                  >
                    <span>Submit Revised Proof</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                ) : (
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] py-2 px-3 text-center text-[11px] font-medium text-[#48565C]">
                    Upload window closed. Re-opens next focus date at 6:00 PM.
                  </div>
                )}
              </div>
            )}

            {/* 8. Expired at Midnight */}
            {isFocusDay && !isApproved && !isPending && isExpired && (
              <div className="flex w-full items-center justify-center space-x-2 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] py-2.5 px-4 text-xs font-semibold text-[#48565C]">
                <Clock className="h-4 w-4 text-[#48565C]" />
                <span>{(isMonthly || isWeekly) ? "Focus Window Expired at Midnight" : "Occurrence Expired at Midnight"}</span>
              </div>
            )}
          </div>

          {/* Habit Actions: Edit & Archive / Delete */}
          <div className="flex items-center justify-end space-x-2 pt-3 border-t border-[#E3DDD0]">
            <button
              onClick={() => onEdit(habit)}
              className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-xs font-semibold text-[#263746] hover:bg-[#DCE7DF]/55 transition cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#174F4B]" />
              <span>Edit Habit</span>
            </button>
            <button
              onClick={() => onDelete(habit._id)}
              className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl border border-red-900/40 bg-red-950/20 text-xs font-semibold text-[#174F4B] hover:bg-red-950/40 transition cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Archive</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
HabitCard.displayName = 'HabitCard';
