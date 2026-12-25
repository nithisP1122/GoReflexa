'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import { HabitCard } from '../../components/HabitCard';
import { useCompanion } from '../../context/CompanionContext';
import { habitService } from '../../services/habitService';

const CreateHabitModal = dynamic(
  () => import('../../components/CreateHabitModal').then((m) => m.CreateHabitModal),
  { ssr: false }
);
const ProofModal = dynamic(
  () => import('../../components/ProofModal').then((m) => m.ProofModal),
  { ssr: false }
);
const AlarmPanel = dynamic(
  () => import('../../components/AlarmPanel').then((m) => m.AlarmPanel),
  { ssr: false }
);
import { Habit } from '../../types';
import { isAccountActivatedUser } from '../../utils/roleUtils';
import { HABIT_CATEGORIES } from '../../utils/constants';
import { getISTTimeInfo, PROOF_SUBMISSION_MESSAGE_CLOSED } from '../../utils/timeUtils';
import {
  scheduleHabitReminder,
  cancelHabitReminders,
  syncAllHabitReminders,
  setupNotificationTapListener,
} from '../../utils/nativeNotifications';
import {
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Sparkles,
  Layers,
  AlarmClock,
  Flame,
  ChevronRight,
} from 'lucide-react';
import Link from 'next/link';
import { StreakSummary } from '../../types';

export default function HabitsPage() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const { celebrateHabitCreated, showProofSubmitted } = useCompanion();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [streakSummary, setStreakSummary] = useState<StreakSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Time window state in Asia/Kolkata timezone (strictly 18:00 to 23:59 IST)
  const istInitial = getISTTimeInfo();
  const [isProofWindowOpen, setIsProofWindowOpen] = useState<boolean>(istInitial.isProofWindowOpen);

  // Time restriction toast message
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const handleOpenProofModal = (habit: Habit) => {
    const ist = getISTTimeInfo();
    if (!ist.isProofWindowOpen) {
      showToast(PROOF_SUBMISSION_MESSAGE_CLOSED);
      return;
    }
    setSelectedHabitForProof(habit);
  };

  // Filters
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed' | 'history'>('all');
  const [historyHabits, setHistoryHabits] = useState<Habit[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Modals & inline Alarm panel
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [isAlarmPanelOpen, setIsAlarmPanelOpen] = useState(false);
  const [selectedHabitForProof, setSelectedHabitForProof] = useState<Habit | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchQuery(searchQuery.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('panel') === 'alarms') {
        setIsAlarmPanelOpen(true);
      }
    }
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadHabits = async () => {
    try {
      setLoading(true);
      const isUnfiltered = selectedCategory === 'All' && !debouncedSearchQuery;
      const res = await habitService.getMyHabits({
        category: selectedCategory !== 'All' ? selectedCategory : undefined,
        search: debouncedSearchQuery ? debouncedSearchQuery : undefined,
      });

      if (res.success && res.data) {
        const fetchedHabits = res.data.habits || [];
        setHabits(fetchedHabits);
        if (res.data.streakSummary) {
          setStreakSummary(res.data.streakSummary);
        }
        // Only sync native reminders on unfiltered full habit fetches so search filters never cancel valid reminders
        if (isUnfiltered) {
          syncAllHabitReminders(fetchedHabits).catch(() => {});
        }
        if (res.data.timeInfo) {
          setIsProofWindowOpen(res.data.timeInfo.isProofWindowOpen);
        }
      }
    } catch (err) {
      console.error('Failed to load habits:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadHistoryHabits = async () => {
    try {
      setLoadingHistory(true);
      const res = await habitService.getMyHabits({
        category: selectedCategory !== 'All' ? selectedCategory : undefined,
        search: debouncedSearchQuery ? debouncedSearchQuery : undefined,
        status: 'history',
      });
      if (res.success && res.data) {
        setHistoryHabits(res.data.habits || []);
      }
    } catch (err) {
      console.error('Failed to load habit history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadHabits();
      if (statusFilter === 'history') {
        loadHistoryHabits();
      }
    }
  }, [isAuthenticated, selectedCategory, debouncedSearchQuery, statusFilter]);

  // Handle notification tap actions and deep linking to proof submission
  useEffect(() => {
    const cleanup = setupNotificationTapListener(router, () => {
      const ist = getISTTimeInfo();
      if (ist.isProofWindowOpen) {
        handleOpenFirstPendingProof();
      } else {
        showToast(PROOF_SUBMISSION_MESSAGE_CLOSED);
      }
    });
    return cleanup;
  }, [habits, router]);

  useEffect(() => {
    if (typeof window !== 'undefined' && habits.length > 0) {
      const urlParams = new URLSearchParams(window.location.search);
      if (
        urlParams.get('openProof') === 'true' ||
        sessionStorage.getItem('goreflexa_auto_open_proof') === 'true'
      ) {
        sessionStorage.removeItem('goreflexa_auto_open_proof');
        const ist = getISTTimeInfo();
        if (ist.isProofWindowOpen) {
          handleOpenFirstPendingProof();
        } else {
          showToast(PROOF_SUBMISSION_MESSAGE_CLOSED);
        }
      }
    }
  }, [habits]);

  const handleOpenAddHabit = () => {
    if (!isAccountActivatedUser(user)) {
      const reason = user?.subscriptionStatus === 'expired' ? 'expired' : 'add_habit';
      router.push(`/payment?reason=${reason}&next=/habits`);
      return;
    }
    setEditingHabit(null);
    setIsCreateModalOpen(true);
  };

  const handleOpenEditHabit = (habit: Habit) => {
    if (!isAccountActivatedUser(user)) {
      const reason = user?.subscriptionStatus === 'expired' ? 'expired' : 'add_habit';
      router.push(`/payment?reason=${reason}&next=/habits`);
      return;
    }
    setEditingHabit(habit);
    setIsCreateModalOpen(true);
  };

  const handleSaveHabit = async (data: any) => {
    try {
      if (editingHabit?._id) {
        const res = await habitService.updateHabit(editingHabit._id, data);
        await cancelHabitReminders(editingHabit._id).catch(() => {});
        if (res?.data) {
          scheduleHabitReminder(res.data).catch(() => {});
        }
        setEditingHabit(null);
        showToast('Habit updated and reminders rescheduled.');
        await loadHabits();
        return;
      }
      const res = await habitService.createHabit(data);
      celebrateHabitCreated(data.name);
      if (res?.data) {
        scheduleHabitReminder(res.data).catch(() => {});
      }
      await loadHabits();
    } catch (err: any) {
      const code = err?.response?.data?.code;
      if (err?.response?.status === 403 && (code === 'SUBSCRIPTION_REQUIRED' || code === 'SUBSCRIPTION_EXPIRED')) {
        setIsCreateModalOpen(false);
        setEditingHabit(null);
        router.push(`/payment?reason=${code === 'SUBSCRIPTION_EXPIRED' ? 'expired' : 'add_habit'}&next=/habits`);
        return;
      }
      throw err;
    }
  };

  const handleProofSubmit = async (formData: FormData) => {
    return await habitService.submitProof(formData);
  };

  const handleProofSuccess = async () => {
    if (selectedHabitForProof) {
      showProofSubmitted(selectedHabitForProof.name);
      cancelHabitReminders(selectedHabitForProof._id).catch(() => {});
    }
    await loadHabits();
  };

  const handleOpenFirstPendingProof = () => {
    const ist = getISTTimeInfo();
    if (!ist.isProofWindowOpen) {
      showToast(PROOF_SUBMISSION_MESSAGE_CLOSED);
      return;
    }
    const pendingHabit = habits.find(
      (h) =>
        h.occurrenceStatus !== 'approved' &&
        !h.isCompletedToday &&
        h.occurrenceStatus !== 'locked'
    );
    if (pendingHabit) {
      setSelectedHabitForProof(pendingHabit);
    } else if (habits.length > 0) {
      setSelectedHabitForProof(habits[0]);
    }
  };

  const handleDeleteHabit = async (habitId: string) => {
    if (confirm('Are you sure you want to archive this habit?')) {
      try {
        await habitService.deleteHabit(habitId);
        await cancelHabitReminders(habitId);
        await loadHabits();
      } catch (err) {
        console.error('Failed to delete habit:', err);
      }
    }
  };

  const isHabitCompleted = (h: Habit) =>
    h.occurrenceStatus === 'approved' || h.isCompletedToday;

  const isHabitLocked = (h: Habit) =>
    h.occurrenceStatus === 'locked' ||
    (h.schedule?.frequency === 'monthly' && !h.isFocusDay) ||
    (h.schedule?.frequency === 'weekly' && !h.isFocusDay);

  const pendingHabits = useMemo(
    () => habits.filter((h) => !isHabitCompleted(h) && !isHabitLocked(h)),
    [habits]
  );
  const completedHabits = useMemo(
    () => habits.filter((h) => isHabitCompleted(h)),
    [habits]
  );

  const progressCompleted = streakSummary?.todayCompletedCount ?? completedHabits.length;
  const progressTotal = streakSummary?.todayScheduledCount ?? habits.length;
  const progressPct =
    progressTotal > 0 ? Math.min(100, Math.round((progressCompleted / progressTotal) * 100)) : 0;
  const activeDayStreak = streakSummary?.currentStreak ?? 0;

  return (
    <div className="min-h-screen bg-[#F5F0E6] flex flex-col font-sans text-[#263746] transition-colors selection:bg-[#174F4B] selection:text-white">
      {/* Toast Alert Banner */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="bg-[#FAF7F0] text-[#263746] px-4 py-2.5 rounded-2xl shadow-elevated border border-[#E3DDD0] text-xs sm:text-sm font-medium flex items-center gap-2 max-w-md text-center">
            <Clock className="h-4 w-4 text-[#174F4B] shrink-0" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-3.5 sm:p-5 md:p-8 pb-24 md:pb-8 max-w-5xl mx-auto w-full space-y-4 sm:space-y-5">
          {/* 1. My Habits Page Heading matching Reference Image 4 */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-[#263746] tracking-tight">
                My Habits
              </h1>
              <p className="text-xs sm:text-sm font-medium text-[#48565C] mt-0.5">
                Build better routines, stay consistent, and track your progress.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsAlarmPanelOpen((prev) => !prev)}
              data-testid="habits-alarm-btn"
              aria-expanded={isAlarmPanelOpen}
              title="Habit Alarms & Reminders"
              className={`h-10 w-10 rounded-2xl border flex items-center justify-center shrink-0 transition cursor-pointer ${
                isAlarmPanelOpen
                  ? 'bg-[#174F4B] border-[#174F4B] text-[#FAF7F0]'
                  : 'bg-[#FAF7F0] border-[#E3DDD0] text-[#263746] hover:border-[#174F4B]'
              }`}
            >
              <AlarmClock className="h-4.5 w-4.5" />
            </button>
          </div>

          {/* Deep Teal Today's Progress Card matching Reference Image 4 */}
          <div
            data-testid="habits-progress-card"
            className="rounded-3xl bg-gradient-to-br from-[#174F4B] to-[#1F635D] text-[#FAF7F0] p-4 sm:p-5 shadow-card flex items-center justify-between gap-4"
          >
            <div className="flex-1 min-w-0 space-y-2.5">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold leading-tight">
                  Today&apos;s Progress
                </h2>
                <p className="text-xs font-medium text-[#DCE7DF] mt-0.5">
                  {progressTotal > 0
                    ? `${progressCompleted} of ${progressTotal} habits completed`
                    : 'No habits scheduled today'}
                </p>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#FAF7F0]/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#DCE7DF] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="relative h-16 w-16 sm:h-18 sm:w-18 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90">
                <circle
                  cx="36"
                  cy="36"
                  r="29"
                  fill="none"
                  stroke="rgba(220,231,223,0.22)"
                  strokeWidth="6"
                />
                <circle
                  cx="36"
                  cy="36"
                  r="29"
                  fill="none"
                  stroke="#DCE7DF"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 29}
                  strokeDashoffset={2 * Math.PI * 29 * (1 - progressPct / 100)}
                />
              </svg>
              <span className="absolute text-sm font-extrabold">{progressPct}%</span>
            </div>
          </div>

          {/* Current Streak Card matching Reference Image 4 */}
          <Link
            href="/profile?tab=activity"
            data-testid="habits-streak-card"
            className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B]/50 p-3.5 sm:p-4 flex items-center justify-between gap-3 shadow-xs transition"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-[#DCE7DF] text-[#174F4B] flex items-center justify-center shrink-0">
                <Flame className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm sm:text-base font-extrabold text-[#263746]">
                  {activeDayStreak} Day Streak
                </p>
                <p className="text-xs font-medium text-[#48565C]">
                  {streakSummary?.isTodayRestDay
                    ? 'No scheduled habits today — streak stays safe.'
                    : streakSummary?.isTodayComplete
                    ? 'All scheduled habits completed today!'
                    : 'Complete all scheduled tasks today to extend your streak.'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4.5 w-4.5 text-[#48565C] shrink-0" />
          </Link>

          {/* Filter Pills & Create Habit Header matching Reference Image 4 */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                    : 'bg-[#FAF7F0] text-[#263746] hover:border-[#174F4B] border border-[#E3DDD0]'
                }`}
              >
                <span>All</span>
                <span
                  className={`px-1.5 rounded-full text-[10px] font-extrabold ${
                    statusFilter === 'all' ? 'bg-white/20 text-[#FAF7F0]' : 'bg-[#DCE7DF] text-[#174F4B]'
                  }`}
                >
                  {habits.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('pending')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  statusFilter === 'pending'
                    ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                    : 'bg-[#FAF7F0] text-[#263746] hover:border-[#174F4B] border border-[#E3DDD0]'
                }`}
              >
                <span>Pending</span>
                <span
                  className={`px-1.5 rounded-full text-[10px] font-extrabold ${
                    statusFilter === 'pending' ? 'bg-white/20 text-[#FAF7F0]' : 'bg-[#DCE7DF] text-[#174F4B]'
                  }`}
                >
                  {pendingHabits.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('completed')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  statusFilter === 'completed'
                    ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                    : 'bg-[#FAF7F0] text-[#263746] hover:border-[#174F4B] border border-[#E3DDD0]'
                }`}
              >
                <span>Completed</span>
                <span
                  className={`px-1.5 rounded-full text-[10px] font-extrabold ${
                    statusFilter === 'completed' ? 'bg-white/20 text-[#FAF7F0]' : 'bg-[#DCE7DF] text-[#174F4B]'
                  }`}
                >
                  {completedHabits.length}
                </span>
              </button>

              <button
                type="button"
                data-testid="habits-history-tab"
                onClick={() => setStatusFilter('history')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  statusFilter === 'history'
                    ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                    : 'bg-[#FAF7F0] text-[#263746] hover:border-[#174F4B] border border-[#E3DDD0]'
                }`}
              >
                <span>History</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-[#263746]">
                Today&apos;s Habits
              </h2>
              <button
                type="button"
                onClick={handleOpenAddHabit}
                data-testid="habits-create-btn"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#174F4B] hover:bg-[#1F635D] px-4 py-2 text-xs font-bold text-[#FAF7F0] shadow-xs transition active:scale-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Habit</span>
              </button>
            </div>

            {/* Search & Category Filter */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-60">
                <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[#48565C]" />
                <input
                  type="text"
                  placeholder="Search habits..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-2xl border border-[#E3DDD0] pl-10 pr-3 py-2 text-xs text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] outline-none bg-[#FAF7F0] transition"
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="rounded-2xl border border-[#E3DDD0] px-3 py-2 text-xs font-semibold text-[#263746] focus:border-[#174F4B] focus:outline-none bg-[#FAF7F0] shadow-xs"
              >
                <option value="All" className="bg-[#FAF7F0] text-[#263746]">All Categories</option>
                {HABIT_CATEGORIES.map((c) => (
                  <option key={c} value={c} className="bg-[#FAF7F0] text-[#263746]">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Inline Alarm Management Panel */}
          {isAlarmPanelOpen && (
            <AlarmPanel onClose={() => setIsAlarmPanelOpen(false)} />
          )}

          {/* Habit Content */}
          {loading && habits.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 shadow-card space-y-4 animate-pulse"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-4 w-24 bg-[#FAF7F0] rounded-full" />
                    <div className="h-6 w-16 bg-[#FAF7F0] rounded-full" />
                  </div>
                  <div className="h-5 w-3/4 bg-[#FAF7F0] rounded-lg" />
                  <div className="h-3 w-1/2 bg-[#FAF7F0] rounded-md" />
                  <div className="h-9 w-full bg-[#FAF7F0] rounded-xl mt-4" />
                </div>
              ))}
            </div>
          ) : habits.length === 0 ? (
            /* Friendly Empty State Without Rosie */
            <div className="rounded-2xl sm:rounded-3xl border-2 border-dashed border-[#E3DDD0] bg-[#FAF7F0] p-8 sm:p-12 text-center shadow-card">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] text-[#174F4B] mb-3 shadow-inner">
                <Sparkles className="h-7 w-7 text-[#174F4B]" />
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#263746] font-serif">
                Start Your Consistency Journey
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-[#48565C] max-w-md mx-auto leading-relaxed">
                Create your first daily habit and maintain your streaks with verified proofs.
              </p>
              <button
                onClick={handleOpenAddHabit}
                className="mt-4 inline-flex items-center space-x-2 rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] px-6 py-3 text-xs sm:text-sm font-bold text-white shadow-glow hover:opacity-90 transition transform active:scale-98 cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#263746]" />
                <span>Create Your First Habit</span>
              </button>
            </div>
          ) : (
            <div className="space-y-6 sm:space-y-7">
              {/* All Habits Section (Default view) */}
              {statusFilter === 'all' && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between pb-1">
                    <div className="flex items-center space-x-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] text-[#174F4B]">
                        <Layers className="h-4 w-4" />
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-[#263746]">
                        All Habits
                      </h2>
                      <span className="rounded-full bg-[#FAF7F0] border border-[#E3DDD0] text-[#174F4B] px-2.5 py-0.5 text-xs font-bold">
                        {habits.length}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-3.5">
                    {habits.map((habit) => (
                      <HabitCard
                        key={habit._id}
                        habit={habit}
                        onSubmitProof={(h) => handleOpenProofModal(h)}
                        onEdit={handleOpenEditHabit}
                        onDelete={handleDeleteHabit}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Pending Habits Section */}
              {statusFilter === 'pending' && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between pb-1">
                    <div className="flex items-center space-x-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#FFB547]/15 border border-[#FFB547]/30 text-[#FFB547]">
                        <Clock className="h-4 w-4" />
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-[#263746]">
                        Pending Habits
                      </h2>
                      <span className="rounded-full bg-[#FFB547]/15 border border-[#FFB547]/30 text-[#FFB547] px-2.5 py-0.5 text-xs font-bold">
                        {pendingHabits.length}
                      </span>
                    </div>
                  </div>

                  {pendingHabits.length > 0 ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-3.5">
                      {pendingHabits.map((habit) => (
                        <HabitCard
                          key={habit._id}
                          habit={habit}
                          onSubmitProof={(h) => handleOpenProofModal(h)}
                          onEdit={handleOpenEditHabit}
                          onDelete={handleDeleteHabit}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-6 text-center shadow-card">
                      <CheckCircle2 className="h-7 w-7 mx-auto text-[#174F4B] mb-1.5" />
                      <p className="text-xs sm:text-sm font-bold text-[#263746]">
                        All scheduled habits for today are completed!
                      </p>
                      <p className="text-xs text-[#48565C] mt-0.5">
                        Outstanding consistency. Keep up the great work.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Completed Habits Section */}
              {statusFilter === 'completed' && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between pb-1">
                    <div className="flex items-center space-x-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#174F4B]/15 border border-[#174F4B]/30 text-[#174F4B]">
                        <CheckCircle2 className="h-4 w-4" />
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-[#263746]">
                        Completed Habits
                      </h2>
                      <span className="rounded-full bg-[#174F4B]/15 border border-[#174F4B]/30 text-[#174F4B] px-2.5 py-0.5 text-xs font-bold">
                        {completedHabits.length}
                      </span>
                    </div>
                  </div>

                  {completedHabits.length > 0 ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-3.5">
                      {completedHabits.map((habit) => (
                        <HabitCard
                          key={habit._id}
                          habit={habit}
                          onSubmitProof={(h) => handleOpenProofModal(h)}
                          onEdit={handleOpenEditHabit}
                          onDelete={handleDeleteHabit}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-6 text-center shadow-card">
                      <Clock className="h-7 w-7 mx-auto text-[#48565C] mb-1.5 opacity-40" />
                      <p className="text-xs sm:text-sm font-bold text-[#263746]">
                        No habits completed yet today.
                      </p>
                      <p className="text-xs text-[#48565C] mt-0.5">
                        Complete your pending habits to build your daily streak!
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Past / Expired One-Day Habits History Section */}
              {statusFilter === 'history' && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between pb-1">
                    <div className="flex items-center space-x-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] text-[#48565C]">
                        <Clock className="h-4 w-4" />
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-[#263746]">
                        Past &amp; Expired One-Day Habits
                      </h2>
                      <span className="rounded-full bg-[#FAF7F0] border border-[#E3DDD0] text-[#48565C] px-2.5 py-0.5 text-xs font-bold">
                        {historyHabits.length}
                      </span>
                    </div>
                  </div>

                  {loadingHistory ? (
                    <div className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-6 text-center text-xs text-[#48565C]">
                      Loading habit history...
                    </div>
                  ) : historyHabits.length > 0 ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-3.5">
                      {historyHabits.map((habit) => (
                        <HabitCard
                          key={habit._id}
                          habit={habit}
                          onSubmitProof={() => {}}
                          onEdit={handleOpenEditHabit}
                          onDelete={handleDeleteHabit}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-6 text-center shadow-card">
                      <Clock className="h-7 w-7 mx-auto text-[#48565C] mb-1.5 opacity-40" />
                      <p className="text-xs sm:text-sm font-bold text-[#263746]">
                        No expired or past one-day habits yet.
                      </p>
                      <p className="text-xs text-[#48565C] mt-0.5">
                        One-day habits move here automatically after midnight IST while keeping all records.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Two-Step Create / Edit Habit Modal */}
      {isCreateModalOpen && (
        <CreateHabitModal
          isOpen={isCreateModalOpen}
          editingHabit={editingHabit}
          onClose={() => {
            setIsCreateModalOpen(false);
            setEditingHabit(null);
          }}
          onSubmit={handleSaveHabit}
        />
      )}

      {/* Proof Submission Modal */}
      {selectedHabitForProof && (
        <ProofModal
          isOpen={!!selectedHabitForProof}
          habitId={selectedHabitForProof._id}
          habitName={selectedHabitForProof.name}
          onClose={() => setSelectedHabitForProof(null)}
          onSubmit={handleProofSubmit}
          onSuccess={handleProofSuccess}
        />
      )}
    </div>
  );
}
