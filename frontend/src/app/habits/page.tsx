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
} from 'lucide-react';

export default function HabitsPage() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const { celebrateHabitCreated, showProofSubmitted } = useCompanion();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [habits, setHabits] = useState<Habit[]>([]);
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
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');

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

  useEffect(() => {
    if (isAuthenticated) {
      loadHabits();
    }
  }, [isAuthenticated, selectedCategory, debouncedSearchQuery]);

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

  return (
    <div className="min-h-screen bg-[#0B0B0C] flex flex-col font-sans text-white transition-colors selection:bg-[#A63D46] selection:text-white">
      {/* Toast Alert Banner */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="bg-[#141416] text-white px-4 py-2.5 rounded-2xl shadow-elevated border border-[#2C2D31] text-xs sm:text-sm font-medium flex items-center gap-2 max-w-md text-center">
            <Clock className="h-4 w-4 text-[#A63D46] shrink-0" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-3.5 sm:p-5 md:p-8 pb-24 md:pb-8 max-w-7xl mx-auto w-full space-y-5 sm:space-y-6">
          {/* 1. My Habits Page Heading */}
          <div>
            <div className="flex items-center space-x-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#141416] border border-[#2C2D31] text-[#A63D46]">
                <Sparkles className="h-4 w-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A63D46]">
                Disciplines &amp; Consistency
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-white mt-1 font-serif tracking-tight">
              My Habits
            </h1>
            <p className="text-xs sm:text-sm text-[#8A8D93] mt-0.5">
              Track daily disciplines and maintain your consistency streaks.
            </p>
          </div>

          {/* 2. Existing Habit Summary & Relevant Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 rounded-2xl sm:rounded-3xl border border-[#2C2D31] bg-[#141416] p-3.5 sm:p-4 shadow-card transition-colors">
            {/* 3 Interactive Filter Options: All (default), Pending, Completed */}
            <div className="flex items-center space-x-2 overflow-x-auto pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`inline-flex items-center space-x-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white shadow-glow'
                    : 'bg-[#141416] text-[#8A8D93] hover:text-white hover:bg-[#1A1A1D] border border-[#2C2D31]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>All ({habits.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('pending')}
                className={`inline-flex items-center space-x-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  statusFilter === 'pending'
                    ? 'bg-[#FFB547] text-[#0B0B0C] font-black shadow-sm'
                    : 'bg-[#141416] text-[#FFB547] hover:bg-[#1A1A1D] border border-[#2C2D31]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Pending ({pendingHabits.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('completed')}
                className={`inline-flex items-center space-x-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  statusFilter === 'completed'
                    ? 'bg-[#32D296] text-[#0B0B0C] font-black shadow-sm'
                    : 'bg-[#141416] text-[#32D296] hover:bg-[#1A1A1D] border border-[#2C2D31]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Completed ({completedHabits.length})</span>
              </button>
            </div>

            {/* Search & Category Filter */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-60">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8D93]" />
                <input
                  type="text"
                  placeholder="Search habits..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl sm:rounded-2xl border border-[#2C2D31] pl-9 pr-3 py-1.5 text-xs text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:bg-[#141416] outline-none bg-[#141416] transition"
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="rounded-xl sm:rounded-2xl border border-[#2C2D31] px-3 py-1.5 text-xs font-semibold text-white focus:border-[#A63D46] focus:outline-none bg-[#141416] shadow-xs"
              >
                <option value="All" className="bg-[#141416] text-white">All Categories</option>
                {HABIT_CATEGORIES.map((c) => (
                  <option key={c} value={c} className="bg-[#141416] text-white">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 3. Create Habit & Alarm Header Actions */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={handleOpenAddHabit}
              data-testid="habits-create-btn"
              className="inline-flex items-center space-x-2 rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-white shadow-glow hover:opacity-90 transition transform active:scale-98 cursor-pointer"
            >
              <Plus className="h-4 w-4 text-white" />
              <span>Create Habit</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAlarmPanelOpen((prev) => !prev)}
              data-testid="habits-alarm-btn"
              aria-expanded={isAlarmPanelOpen}
              className={`inline-flex items-center space-x-2 rounded-xl sm:rounded-2xl px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-bold transition transform active:scale-98 cursor-pointer border ${
                isAlarmPanelOpen
                  ? 'bg-[#A63D46]/15 border-[#A63D46] text-white'
                  : 'bg-[#141416] border-[#2C2D31] text-white hover:border-[#A63D46] hover:bg-[#1A1A1D]'
              }`}
            >
              <AlarmClock className="h-4 w-4 text-[#A63D46]" />
              <span>Alarm</span>
            </button>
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
                  className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-5 shadow-card space-y-4 animate-pulse"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-4 w-24 bg-[#141416] rounded-full" />
                    <div className="h-6 w-16 bg-[#141416] rounded-full" />
                  </div>
                  <div className="h-5 w-3/4 bg-[#141416] rounded-lg" />
                  <div className="h-3 w-1/2 bg-[#141416] rounded-md" />
                  <div className="h-9 w-full bg-[#141416] rounded-xl mt-4" />
                </div>
              ))}
            </div>
          ) : habits.length === 0 ? (
            /* Friendly Empty State Without Rosie */
            <div className="rounded-2xl sm:rounded-3xl border-2 border-dashed border-[#2C2D31] bg-[#141416] p-8 sm:p-12 text-center shadow-card">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#141416] border border-[#2C2D31] text-[#A63D46] mb-3 shadow-inner">
                <Sparkles className="h-7 w-7 text-[#A63D46]" />
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white font-serif">
                Start Your Consistency Journey
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-[#8A8D93] max-w-md mx-auto leading-relaxed">
                Create your first daily habit and maintain your streaks with verified proofs.
              </p>
              <button
                onClick={handleOpenAddHabit}
                className="mt-4 inline-flex items-center space-x-2 rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] px-6 py-3 text-xs sm:text-sm font-bold text-white shadow-glow hover:opacity-90 transition transform active:scale-98 cursor-pointer"
              >
                <Plus className="h-4 w-4 text-white" />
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
                      <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#141416] border border-[#2C2D31] text-[#A63D46]">
                        <Layers className="h-4 w-4" />
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-white">
                        All Habits
                      </h2>
                      <span className="rounded-full bg-[#141416] border border-[#2C2D31] text-[#A63D46] px-2.5 py-0.5 text-xs font-bold">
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
                      <h2 className="text-sm sm:text-base font-bold text-white">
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
                    <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-6 text-center shadow-card">
                      <CheckCircle2 className="h-7 w-7 mx-auto text-[#32D296] mb-1.5" />
                      <p className="text-xs sm:text-sm font-bold text-white">
                        All scheduled habits for today are completed!
                      </p>
                      <p className="text-xs text-[#8A8D93] mt-0.5">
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
                      <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#32D296]/15 border border-[#32D296]/30 text-[#32D296]">
                        <CheckCircle2 className="h-4 w-4" />
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-white">
                        Completed Habits
                      </h2>
                      <span className="rounded-full bg-[#32D296]/15 border border-[#32D296]/30 text-[#32D296] px-2.5 py-0.5 text-xs font-bold">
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
                    <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-6 text-center shadow-card">
                      <Clock className="h-7 w-7 mx-auto text-[#8A8D93] mb-1.5 opacity-40" />
                      <p className="text-xs sm:text-sm font-bold text-white">
                        No habits completed yet today.
                      </p>
                      <p className="text-xs text-[#8A8D93] mt-0.5">
                        Complete your pending habits to build your daily streak!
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
