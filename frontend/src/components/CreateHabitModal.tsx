'use client';

import React, { useState, useEffect } from 'react';
import { X, ArrowRight, ArrowLeft, Check, Calendar, Clock, Sparkles } from 'lucide-react';
import { HABIT_CATEGORIES, DAYS_OF_WEEK } from '../utils/constants';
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
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('08:30');

  useEffect(() => {
    if (!isOpen) return;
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
      setStartTime(editingHabit.schedule?.startTime || '08:00');
      setEndTime(editingHabit.schedule?.endTime || '08:30');
    } else {
      setName('');
      setDescription('');
      setCategory(HABIT_CATEGORIES[0]);
      setFrequency('daily');
      setSelectedDays(['Monday', 'Wednesday', 'Friday']);
      setSelectedMonthlyDates([1, 15]);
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

    try {
      setIsSubmitting(true);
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
          startDate: new Date(),
          endDate: null,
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
      <div className="relative w-full max-w-xl rounded-3xl bg-[#141416] p-6 sm:p-8 shadow-2xl border border-[#2C2D31] text-white max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2C2D31] pb-4">
          <div className="flex items-center space-x-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#141416] text-[#A63D46] border border-[#2C2D31]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                {editingHabit ? 'Edit Habit' : 'Create New Habit'}
              </h2>
              <p className="text-xs text-[#8A8D93]">
                Step {step} of 2: {step === 1 ? 'Basic Details' : 'Schedule Configuration'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step indicator */}
        <div className="my-5 flex items-center space-x-2">
          <div className={`h-1.5 flex-1 rounded-full ${step >= 1 ? 'bg-gradient-to-r from-[#A63D46] to-[#B64B54]' : 'bg-[#2C2D31]'}`} />
          <div className={`h-1.5 flex-1 rounded-full ${step >= 2 ? 'bg-gradient-to-r from-[#A63D46] to-[#B64B54]' : 'bg-[#2C2D31]'}`} />
        </div>

        {error && (
          <div className="mb-4 rounded-2xl border border-[#A63D46]/30 bg-[#A63D46]/10 p-3 text-xs font-medium text-[#A63D46]">
            {error}
          </div>
        )}

        {/* STEP 1: BASIC DETAILS */}
        {step === 1 && (
          <form onSubmit={handleNextStep} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-white mb-1.5">
                Habit Title <span className="text-[#A63D46]">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Morning 5km Run or 30-Min Deep Reading"
                className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:outline-none focus:ring-1 focus:ring-[#A63D46] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-white mb-1.5">
                Category <span className="text-[#A63D46]">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2.5 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none transition"
              >
                {HABIT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-[#141416] text-white">
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-white mb-1.5">
                Description / Grounding Purpose
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain why this ritual matters to your personal growth..."
                className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:outline-none focus:ring-1 focus:ring-[#A63D46] transition"
              />
            </div>

            <div className="flex justify-end pt-3">
              <button
                type="submit"
                className="flex items-center space-x-2 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-glow hover:opacity-90 transition active:scale-98 cursor-pointer"
              >
                <span>Continue to Schedule</span>
                <ArrowRight className="h-4 w-4 text-white" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: SCHEDULE */}
        {step === 2 && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Frequency selection */}
            <div>
              <label className="block text-xs font-semibold text-white mb-1.5">
                Frequency Option <span className="text-[#A63D46]">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['daily', 'weekly', 'monthly'] as FrequencyType[]).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setFrequency(freq)}
                    className={`rounded-xl border p-2.5 text-center text-xs font-bold capitalize transition cursor-pointer ${
                      frequency === freq
                        ? 'border-[#A63D46] bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white shadow-glow'
                        : 'border-[#2C2D31] bg-[#141416] text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white'
                    }`}
                  >
                    {freq === 'daily' ? 'Every Day' : freq === 'weekly' ? 'Weekly Focus' : 'Monthly Day'}
                  </button>
                ))}
              </div>
            </div>

            {/* Weekly: Select Weekdays */}
            {frequency === 'weekly' && (
              <div>
                <label className="block text-xs font-semibold text-white mb-1.5">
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
                            ? 'bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white shadow-glow'
                            : 'bg-[#141416] text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white border border-[#2C2D31]'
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
                <label className="block text-xs font-semibold text-white mb-1.5">
                  Select Monthly Focus Date(s)
                </label>
                <div className="grid grid-cols-7 gap-1 max-h-36 overflow-y-auto p-1 bg-[#141416] rounded-2xl border border-[#2C2D31]">
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((dateNum) => {
                    const isSelected = selectedMonthlyDates.includes(dateNum);
                    return (
                      <button
                        key={dateNum}
                        type="button"
                        onClick={() => toggleDate(dateNum)}
                        className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white shadow-glow'
                            : 'bg-[#141416] text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white border border-[#2C2D31]'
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
                <label className="block text-xs font-semibold text-white mb-1">
                  Start Time
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#8A8D93]">
                    <Clock className="h-4 w-4" />
                  </div>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] pl-9 pr-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  End Time
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#8A8D93]">
                    <Clock className="h-4 w-4" />
                  </div>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] pl-9 pr-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[#2C2D31]">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex items-center space-x-1.5 text-xs font-semibold text-[#8A8D93] hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center space-x-2 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-glow hover:opacity-90 transition active:scale-98 disabled:opacity-50 cursor-pointer"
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
                <Check className="h-4 w-4 text-white" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
