'use client';

import React, { useState, useEffect } from 'react';
import { X, ArrowRight, ArrowLeft, Check, Calendar, Clock, Sparkles } from 'lucide-react';
import { HABIT_CATEGORIES, DAYS_OF_WEEK } from '../utils/constants';
import { getISTTimeInfo } from '../utils/timeUtils';
import { Habit, HabitSchedule, FrequencyType } from '../types';

interface CreateHabitModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingHabit?: Habit | null;
  onSubmit: (data: {
    name: string;
    description: string;
    category: string;
    schedule: HabitSchedule;
  }) => Promise<void>;
}

export const CreateHabitModal: React.FC<CreateHabitModalProps> = ({
  isOpen,
  onClose,
  editingHabit = null,
  onSubmit,
}) => {
  // STRICT 2-STEP FLOW: Step 1 = Basic Details, Step 2 = Schedule
  const [step, setStep] = useState<1 | 2>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Basic Details state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(HABIT_CATEGORIES[0]);

  // Step 2: Schedule state
  const [frequency, setFrequency] = useState<FrequencyType>('daily');
  const [selectedDays, setSelectedDays] = useState<string[]>(['Monday', 'Wednesday', 'Friday']);
  const [selectedMonthlyDates, setSelectedMonthlyDates] = useState<number[]>([1, 15]);
  const [scheduledDate, setScheduledDate] = useState<string>(() => getISTTimeInfo().dateStr);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('08:30');

  useEffect(() => {
    if (!isOpen) return;
    const todayIst = getISTTimeInfo().dateStr;
    setStep(1);
    setError(null);
    if (editingHabit) {
      setName(editingHabit.name || '');
      setDescription(editingHabit.description || '');
      setCategory(editingHabit.category || HABIT_CATEGORIES[0]);
      setFrequency(editingHabit.schedule?.frequency || 'daily');
      setSelectedDays(
        Array.isArray(editingHabit.schedule?.daysOfWeek) && editingHabit.schedule.daysOfWeek.length > 0
          ? editingHabit.schedule.daysOfWeek
          : ['Monday', 'Wednesday', 'Friday']
      );
      setSelectedMonthlyDates(
        Array.isArray(editingHabit.schedule?.monthlyDates) && editingHabit.schedule.monthlyDates.length > 0
          ? editingHabit.schedule.monthlyDates
          : [1, 15]
      );
      setScheduledDate(editingHabit.schedule?.scheduledDate || todayIst);
      setStartTime(editingHabit.schedule?.startTime || '08:00');
      setEndTime(editingHabit.schedule?.endTime || '08:30');
    } else {
      setName('');
      setDescription('');
      setCategory(HABIT_CATEGORIES[0]);
      setFrequency('daily');
      setSelectedDays(['Monday', 'Wednesday', 'Friday']);
      setSelectedMonthlyDates([1, 15]);
      setScheduledDate(todayIst);
      setStartTime('08:00');
      setEndTime('08:30');
    }
  }, [isOpen, editingHabit]);

  if (!isOpen) return null;

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please provide a habit name');
      return;
    }
    setError(null);
    setStep(2);
  };

  const toggleDay = (day: string) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const toggleDate = (dateNum: number) => {
    setSelectedMonthlyDates((prev) =>
      prev.includes(dateNum) ? prev.filter((d) => d !== dateNum) : [...prev, dateNum].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (frequency === 'weekly' && selectedDays.length === 0) {
      setError('Please select at least one day of the week');
      return;
    }

    if (frequency === 'monthly' && selectedMonthlyDates.length === 0) {
      setError('Please select at least one day of the month');
      return;
    }

    if (frequency === 'one_day' && !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
      setError('Please select a valid date for your one-day habit');
      return;
    }

    try {
      setIsSubmitting(true);
      const todayIst = getISTTimeInfo().dateStr;
      await onSubmit({
        name,
        description,
        category,
        schedule: {
          frequency,
          daysOfWeek: frequency === 'weekly' ? selectedDays : [],
          monthlyDates: frequency === 'monthly' ? selectedMonthlyDates : [],
          startTime,
          endTime,
          startDate: frequency === 'one_day' ? scheduledDate : todayIst,
          endDate: frequency === 'one_day' ? scheduledDate : null,
          scheduledDate: frequency === 'one_day' ? scheduledDate : null,
        },
      });

      // Reset
      setName('');
      setDescription('');
      setCategory(HABIT_CATEGORIES[0]);
      setStep(1);
      onClose();
    } catch (err: any) {
      const errorMessage =
        err.response?.data?.message ||
        err.message ||
        'Failed to create habit. Please check your schedule and try again.';
      setError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl rounded-3xl bg-[#FAF7F0] p-6 sm:p-8 shadow-2xl border border-[#E3DDD0] text-[#263746] max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-4">
          <div className="flex items-center space-x-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FAF7F0] text-[#174F4B] border border-[#E3DDD0]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#263746]">
                {editingHabit ? 'Edit Habit' : 'Create New Habit'}
              </h2>
              <p className="text-xs text-[#48565C]">
                Step {step} of 2: {step === 1 ? 'Basic Details' : 'Schedule Configuration'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#263746] transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step indicator */}
        <div className="my-5 flex items-center space-x-2">
          <div className={`h-1.5 flex-1 rounded-full ${step >= 1 ? 'bg-gradient-to-r from-[#174F4B] to-[#1F635D]' : 'bg-[#E3DDD0]'}`} />
          <div className={`h-1.5 flex-1 rounded-full ${step >= 2 ? 'bg-gradient-to-r from-[#174F4B] to-[#1F635D]' : 'bg-[#E3DDD0]'}`} />
        </div>

        {error && (
          <div className="mb-4 rounded-2xl border border-[#174F4B]/30 bg-[#174F4B]/10 p-3 text-xs font-medium text-[#174F4B]">
            {error}
          </div>
        )}

        {/* STEP 1: BASIC DETAILS */}
        {step === 1 && (
          <form onSubmit={handleNextStep} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#263746] mb-1.5">
                Habit Title <span className="text-[#174F4B]">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Morning 5km Run or 30-Min Deep Reading"
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3.5 py-2.5 text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#263746] mb-1.5">
                Category <span className="text-[#174F4B]">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3.5 py-2.5 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none transition"
              >
                {HABIT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-[#FAF7F0] text-[#263746]">
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#263746] mb-1.5">
                Description / Grounding Purpose
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain why this ritual matters to your personal growth..."
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3.5 py-2.5 text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B] transition"
              />
            </div>

            <div className="flex justify-end pt-3">
              <button
                type="submit"
                className="flex items-center space-x-2 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-glow hover:opacity-90 transition active:scale-98 cursor-pointer"
              >
                <span>Continue to Schedule</span>
                <ArrowRight className="h-4 w-4 text-[#263746]" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: SCHEDULE */}
        {step === 2 && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Frequency selection */}
            <div>
              <label className="block text-xs font-semibold text-[#263746] mb-1.5">
                Frequency Option <span className="text-[#174F4B]">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['daily', 'one_day', 'weekly', 'monthly'] as FrequencyType[]).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setFrequency(freq)}
                    className={`rounded-xl border p-2.5 text-center text-xs font-bold capitalize transition cursor-pointer ${
                      frequency === freq
                        ? 'border-[#174F4B] bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow'
                        : 'border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#174F4B]'
                    }`}
                  >
                    {freq === 'daily'
                      ? 'Every Day'
                      : freq === 'one_day'
                      ? 'One-Day Only'
                      : freq === 'weekly'
                      ? 'Weekly Focus'
                      : 'Monthly Day'}
                  </button>
                ))}
              </div>
            </div>

            {/* One-Day Only: Select Target Date (Asia/Kolkata) */}
            {frequency === 'one_day' && (
              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1.5">
                  Select Day (Asia/Kolkata)
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#48565C]">
                    <Calendar className="h-4 w-4" />
                  </div>
                  <input
                    type="date"
                    required
                    min={getISTTimeInfo().dateStr}
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-9 pr-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-[#48565C]">
                  Active for this selected day only; automatically moves to History at midnight IST.
                </p>
              </div>
            )}

            {/* Weekly: Select Weekdays */}
            {frequency === 'weekly' && (
              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1.5">
                  Select Focus Weekdays
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS_OF_WEEK.map((day) => {
                    const isSelected = selectedDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow'
                            : 'bg-[#FAF7F0] text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#174F4B] border border-[#E3DDD0]'
                        }`}
                      >
                        {day.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Monthly: Select Monthly Dates */}
            {frequency === 'monthly' && (
              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1.5">
                  Select Monthly Focus Date(s)
                </label>
                <div className="grid grid-cols-7 gap-1 max-h-36 overflow-y-auto p-1 bg-[#FAF7F0] rounded-2xl border border-[#E3DDD0]">
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((dateNum) => {
                    const isSelected = selectedMonthlyDates.includes(dateNum);
                    return (
                      <button
                        key={dateNum}
                        type="button"
                        onClick={() => toggleDate(dateNum)}
                        className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow'
                            : 'bg-[#FAF7F0] text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#174F4B] border border-[#E3DDD0]'
                        }`}
                      >
                        {dateNum}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Time window */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1">
                  Start Time
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#48565C]">
                    <Clock className="h-4 w-4" />
                  </div>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-9 pr-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1">
                  End Time
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#48565C]">
                    <Clock className="h-4 w-4" />
                  </div>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-9 pr-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[#E3DDD0]">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex items-center space-x-1.5 text-xs font-semibold text-[#48565C] hover:text-[#263746] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center space-x-2 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-glow hover:opacity-90 transition active:scale-98 disabled:opacity-50 cursor-pointer"
              >
                <span>
                  {isSubmitting
                    ? editingHabit
                      ? 'Saving...'
                      : 'Creating...'
                    : editingHabit
                      ? 'Save Habit Changes'
                      : 'Create Habit Routine'}
                </span>
                <Check className="h-4 w-4 text-[#263746]" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
