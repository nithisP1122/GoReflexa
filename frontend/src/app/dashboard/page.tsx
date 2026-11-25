'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import LoadingScreen from '../../components/LoadingScreen';
import { gamificationService } from '../../services/gamificationService';
import { habitService } from '../../services/habitService';
import { CreateHabitModal } from '../../components/CreateHabitModal';
import { ProofModal } from '../../components/ProofModal';
import { CharacterAnimation } from '../../components/companion/CharacterAnimation';
import { useCompanion } from '../../context/CompanionContext';
import { getCompanionAvatar, isCompanionActive } from '../../utils/companionUtils';
import { getISTTimeInfo, PROOF_SUBMISSION_MESSAGE_CLOSED } from '../../utils/timeUtils';
import {
  scheduleHabitReminder,
  scheduleDailyProofReminder,
  syncAllHabitReminders,
  cancelHabitReminders,
  requestNativeNotificationPermissions,
  setupNotificationTapListener,
} from '../../utils/nativeNotifications';
import { DashboardStats, Habit } from '../../types';
import { isSubscriptionBypassedUser } from '../../utils/roleUtils';
import {
  Flame,
  CheckCircle2,
  Clock,
  Plus,
  TrendingUp,
  Sparkles,
  Activity,
  Target,
  ChevronRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

/**
 * Circular Progress Ring for Daily Goals percentage indicator
 * Styled with Jet Black track and Cherry Red active stroke
 */
const CircularProgressRing: React.FC<{ percentage: number; size?: number }> = ({ percentage, size = 96 }) => {
  const strokeWidth = 7;
  const radius = 38;
  const circumference = 2 * Math.PI * radius; // ~238.76
  const clamped = Math.min(100, Math.max(0, percentage));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg className="w-full h-full -rotate-90" viewBox="0 0 96 96">
        {/* Background track - Jet Black elevated */}
        <circle
          cx="48"
          cy="48"
          r={radius}
          className="stroke-[#1A1A1D]"
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Progress stroke - Cherry Red */}
        <circle
          cx="48"
          cy="48"
          r={radius}
          className="stroke-[#A63D46] transition-all duration-700 ease-out"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      {/* Center percentage label */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none">
        <span className="text-xl font-black tracking-tight text-white leading-none">
          {Math.round(clamped)}%
        </span>
        <span className="text-[10px] font-bold text-[#8A8D93] mt-0.5">
          done
        </span>
      </div>
    </div>
  );
};

export default function DashboardPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { celebrateHabitCreated, showProofSubmitted } = useCompanion();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [dashboardData, setDashboardData] = useState<DashboardStats | null>(null);
  const [todayHabits, setTodayHabits] = useState<Habit[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedHabitForProof, setSelectedHabitForProof] = useState<Habit | null>(null);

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

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadData = async () => {
    try {
      setDataLoading(true);
      const [statsRes, habitsRes] = await Promise.all([
        gamificationService.getDashboardStats(),
        habitService.getMyHabits(),
      ]);

      if (statsRes.success) {
        setDashboardData(statsRes.data);
      }
      if (habitsRes.success) {
        const fetchedHabits = habitsRes.data.habits || [];
        setTodayHabits(fetchedHabits);
        syncAllHabitReminders(fetchedHabits).catch(() => {});
      }
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadData();
      requestNativeNotificationPermissions().then(() => {
        scheduleDailyProofReminder();
      });
      const cleanupListener = setupNotificationTapListener(router, () => {
        const ist = getISTTimeInfo();
        if (ist.isProofWindowOpen) {
          router.push('/habits?openProof=true');
        } else {
          showToast(PROOF_SUBMISSION_MESSAGE_CLOSED);
        }
      });
      return cleanupListener;
    }
  }, [isAuthenticated, router]);

  const handleCreateHabit = async (data: any) => {
    const res = await habitService.createHabit(data);
    celebrateHabitCreated(data.name);
    if (res?.data) {
      scheduleHabitReminder(res.data).catch(() => {});
    }
    await loadData();
  };

  const handleProofSubmit = async (formData: FormData) => {
    return await habitService.submitProof(formData);
  };

  const handleProofSuccess = async () => {
    if (selectedHabitForProof) {
      showProofSubmitted(selectedHabitForProof.name);
      cancelHabitReminders(selectedHabitForProof._id).catch(() => {});
    }
    await loadData();
  };

  // Initial application authentication loader
  if (isLoading) {
    return <LoadingScreen message="Loading GoReflexa..." />;
  }

  // Loading skeleton matching Jet Black reference palette
  if (!dashboardData && dataLoading) {
    return (
      <div className="min-h-screen bg-[#0B0B0C] flex flex-col font-sans text-white transition-colors">
        <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />
        <div className="flex flex-1">
          <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
          <main className="flex-1 p-3.5 sm:p-5 md:p-6 pb-24 md:pb-8 max-w-7xl mx-auto w-full space-y-4 sm:space-y-5">
            {/* 1. New Habit / Welcome Skeleton */}
            <div className="h-28 rounded-2xl sm:rounded-3xl bg-[#141416] p-4 sm:p-5 animate-pulse border border-[#2C2D31] flex items-center justify-between">
              <div className="space-y-2">
                <div className="h-6 w-48 rounded-lg bg-[#1A1A1D]" />
                <div className="h-3.5 w-64 rounded-md bg-[#1A1A1D]" />
              </div>
              <div className="h-9 w-28 rounded-xl bg-[#1A1A1D] hidden sm:block" />
            </div>

            {/* 2. My Habits Skeleton */}
            <div className="rounded-2xl sm:rounded-3xl border border-[#2C2D31] bg-[#141416] p-4 sm:p-5 shadow-xs animate-pulse space-y-3">
              <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
                <div className="h-5 w-36 bg-[#1A1A1D] rounded-lg" />
                <div className="h-5 w-24 bg-[#1A1A1D] rounded-lg" />
              </div>
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-2xl bg-[#1A1A1D] p-3 flex items-center justify-between">
                  <div className="h-4 w-32 bg-[#141416] rounded-md" />
                  <div className="h-7 w-16 bg-[#141416] rounded-xl" />
                </div>
              ))}
            </div>

            {/* 3. 7-Day Consistency Skeleton */}
            <div className="h-48 rounded-2xl sm:rounded-3xl border border-[#2C2D31] bg-[#141416] p-4 animate-pulse" />
          </main>
        </div>
      </div>
    );
  }

  const stats = dashboardData?.stats;
  const istInfo = getISTTimeInfo();
  const companionInfo = getCompanionAvatar(user);
  const totalHabitsCount = stats?.totalHabits || todayHabits.length || 0;
  const completedCount = stats?.completedTodayCount || 0;
  const pendingCount = stats?.pendingTodayCount ?? Math.max(0, totalHabitsCount - completedCount);
  const progressPercent = stats?.todayProgressPercent ?? (totalHabitsCount > 0 ? Math.round((completedCount / totalHabitsCount) * 100) : 0);

  return (
    <div className="min-h-screen bg-[#0B0B0C] flex flex-col font-sans text-white transition-colors">
      {/* Toast Alert Banner */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="bg-[#141416] text-white px-4 py-2.5 rounded-2xl shadow-xl border border-[#A63D46]/40 text-xs sm:text-sm font-medium flex items-center gap-2 max-w-md text-center">
            <Clock className="h-4 w-4 text-[#A63D46] shrink-0" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-3.5 sm:p-5 md:p-6 pb-24 md:pb-8 max-w-7xl mx-auto w-full space-y-4 sm:space-y-5">
          {/* 1. Compact Welcome Bar & Quick Actions */}
          <div className="rounded-2xl bg-[#141416] border border-[#2C2D31] px-4 py-3 sm:px-5 sm:py-3.5 text-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="min-w-0">
                  <h1 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
                    Welcome back, {user?.name}
                  </h1>
                  <p className="text-xs text-[#8A8D93]">
                    Daily proof submission window: 6:00 PM – 11:59 PM IST.
                  </p>
                </div>
              </div>

              {/* Quick Header Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="flex items-center space-x-1.5 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] px-3.5 py-2 text-xs font-bold text-white transition active:scale-95 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-white" />
                  <span>New Habit</span>
                </button>
                <Link
                  href="/habits"
                  className="flex items-center space-x-1.5 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] px-3 py-2 text-xs font-semibold text-[#8A8D93] hover:text-white hover:bg-[#141416] transition"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#A63D46]" />
                  <span>All Habits</span>
                </Link>
              </div>
            </div>
          </div>

          {/* 2. My Habits Section */}
          <div className="rounded-2xl sm:rounded-3xl border border-[#2C2D31] bg-[#141416] p-4 sm:p-5 shadow-card transition-colors space-y-3.5">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
              <div className="flex items-center space-x-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1A1A1D] text-[#A63D46] border border-[#2C2D31]">
                  <Activity className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-white">
                    My Habits
                  </h2>
                  <p className="text-[11px] text-[#8A8D93]">
                    {todayHabits.length} {todayHabits.length === 1 ? 'discipline' : 'disciplines'} scheduled
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                {/* Proof Window Status Pill */}
                <div
                  className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                    istInfo.isProofWindowOpen
                      ? 'border-[#A63D46]/40 bg-[#1A1A1D] text-[#A63D46]'
                      : 'border-[#2C2D31] bg-[#0B0B0C] text-[#5A5D64]'
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  <span>{istInfo.isProofWindowOpen ? 'Window Active' : 'Window 6–12 PM IST'}</span>
                </div>

                <Link
                  href="/habits"
                  className="flex items-center space-x-1 text-xs font-semibold text-[#A63D46] hover:text-[#B64B54] hover:underline"
                >
                  <span>View All</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* Compact Habits List */}
            <div className="space-y-2.5">
              {todayHabits.slice(0, 6).map((habit) => (
                <div
                  key={habit._id}
                  className="flex items-center justify-between rounded-xl sm:rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-2.5 sm:p-3 hover:border-[#8A8D93]/40 transition gap-3"
                >
                  {/* Left: Info */}
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#141416] text-[#A63D46] shrink-0 border border-[#2C2D31]">
                      <CheckCircle2 className="h-4 w-4 text-[#A63D46]" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs sm:text-sm font-bold text-white">
                        {habit.name}
                      </p>
                      <p className="text-[11px] text-[#8A8D93] truncate">
                        {habit.schedule.startTime || 'Daily'} • {habit.category}
                      </p>
                    </div>
                  </div>

                  {/* Right: Streak & Action */}
                  <div className="flex items-center space-x-2 shrink-0">
                    {habit.currentStreak > 0 && (
                      <span className="hidden sm:inline-flex items-center space-x-1 rounded-md bg-[#FFB547]/15 border border-[#FFB547]/30 px-2 py-0.5 text-[10px] font-bold text-[#FFB547]">
                        <Flame className="h-3 w-3 fill-[#FFB547] text-[#FFB547]" />
                        <span>{habit.currentStreak}d</span>
                      </span>
                    )}

                    {habit.isCompletedToday ? (
                      <span className="flex items-center space-x-1 rounded-xl bg-[#32D296]/15 border border-[#32D296]/30 px-2.5 sm:px-3 py-1 text-[11px] font-bold text-[#32D296]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#32D296]" />
                        <span>Done</span>
                      </span>
                    ) : (
                      <button
                        onClick={() => handleOpenProofModal(habit)}
                        className="rounded-xl bg-[#A63D46] hover:bg-[#B64B54] px-3 sm:px-3.5 py-1 text-[11px] font-bold text-white transition shadow-sm active:scale-95 cursor-pointer"
                      >
                        Submit
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {todayHabits.length === 0 && (
                <div className="py-6 text-center text-xs text-[#8A8D93]">
                  No habits found. Start your journey by creating a habit!
                </div>
              )}
            </div>

            {/* Clear Add Habit Action */}
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="w-full flex items-center justify-center space-x-1.5 rounded-xl sm:rounded-2xl border-2 border-dashed border-[#2C2D31] py-2.5 sm:py-3 text-xs font-bold text-[#A63D46] hover:bg-[#1A1A1D] hover:border-[#A63D46] hover:text-white transition active:scale-98 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add New Habit</span>
            </button>
          </div>

          {/* 3. Next 7 Days Consistency Section */}
          <div className="rounded-2xl sm:rounded-3xl border border-[#2C2D31] bg-[#141416] p-4 sm:p-5 shadow-card transition-colors">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3 mb-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-white">
                  7-Day Consistency Trend
                </h3>
                <p className="text-[10px] text-[#8A8D93]">
                  Weekly verified habit completions
                </p>
              </div>
              <div className="flex items-center space-x-1 rounded-lg bg-[#1A1A1D] border border-[#2C2D31] px-2.5 py-0.5 text-[11px] font-bold text-[#A63D46]">
                <TrendingUp className="h-3 w-3 mr-0.5" />
                <span>{stats?.weeklyCompletionsCount || 0} this week</span>
              </div>
            </div>

            <div className="h-44 w-full pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dashboardData?.chartData || []}>
                  <defs>
                    <linearGradient id="completionGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#A63D46" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#A63D46" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2C2D31" strokeOpacity={0.6} />
                  <XAxis dataKey="dayName" stroke="#8A8D93" fontSize={10} tickLine={false} />
                  <YAxis allowDecimals={false} stroke="#8A8D93" fontSize={10} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141416',
                      borderRadius: '12px',
                      border: '1px solid #2C2D31',
                      boxShadow: '0 8px 24px -2px rgba(0, 0, 0, 0.7)',
                      fontSize: '11px',
                      color: '#FFFFFF',
                    }}
                    itemStyle={{ color: '#A63D46' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Completions"
                    stroke="#A63D46"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#completionGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </main>
      </div>

      {/* Two-step Create Habit Modal */}
      <CreateHabitModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreateHabit}
      />

      {/* Proof Modal */}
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
