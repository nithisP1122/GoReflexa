'use client';

import React, { useState } from 'react';
import { X, Trophy, Calendar } from 'lucide-react';
import { communityService } from '../../services/communityService';

interface CommunityEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  communityId: string;
  onEventCreated: () => void;
}

export const CommunityEventModal: React.FC<CommunityEventModalProps> = ({
  isOpen,
  onClose,
  communityId,
  onEventCreated,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'challenge' | 'meetup' | 'habit_sprint'>('challenge');
  const [targetHabit, setTargetHabit] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate || !endDate) return;

    try {
      setIsSubmitting(true);
      await communityService.createCommunityEvent(communityId, {
        title: title.trim(),
        description: description.trim(),
        type,
        targetHabit: targetHabit.trim(),
        startDate,
        endDate,
      });
      onEventCreated();
      onClose();
    } catch {
      // non-blocking
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-white dark:bg-[#141416] border border-[#2C2D31] dark:border-[#2C2D31] rounded-3xl p-6 shadow-2xl transition-colors">
        <div className="flex items-center justify-between pb-3 border-b border-[#2C2D31] dark:border-[#2C2D31]">
          <h3 className="text-base font-extrabold text-white dark:text-white">Create Group Challenge</h3>
          <button onClick={onClose} className="p-1 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-[#141416]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-white dark:text-white mb-1">
              Challenge Title
            </label>
            <input
              type="text"
              placeholder="e.g. 7-Day Hydration Sprint, 21 Days 10K Steps"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F7] dark:border-[#2C2D31] bg-white dark:bg-[#141416]"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-white dark:text-white mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F7] dark:border-[#2C2D31] bg-white dark:bg-[#141416]"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-white dark:text-white mb-1">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F7] dark:border-[#2C2D31] bg-white dark:bg-[#141416]"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-white dark:text-white mb-1">
              Target Habit (optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Drink 8 glasses of water"
              value={targetHabit}
              onChange={(e) => setTargetHabit(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F7] dark:border-[#2C2D31] bg-white dark:bg-[#141416]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-white dark:text-white mb-1">
              Rules & Details
            </label>
            <textarea
              rows={3}
              placeholder="Guidelines, milestone rules, and celebration rewards..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F7] dark:border-[#2C2D31] bg-white dark:bg-[#141416]"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t border-[#2C2D31] dark:border-[#2C2D31]">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs text-[#8A8D93]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !title.trim()}
              className="px-5 py-2.5 bg-[#A63D46] dark:bg-[#A63D46] text-white dark:text-white text-xs font-bold rounded-xl shadow-xs"
            >
              {isSubmitting ? 'Starting...' : 'Launch Challenge'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
