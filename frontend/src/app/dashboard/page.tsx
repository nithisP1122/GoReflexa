'use client';

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import LoadingScreen from '../../components/LoadingScreen';
import { gamificationService } from '../../services/gamificationService';
import { habitService } from '../../services/habitService';
import { useCompanion } from '../../context/CompanionContext';
import { getISTTimeInfo, PROOF_SUBMISSION_MESSAGE_CLOSED } from '../../utils/timeUtils';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';
import {
  scheduleHabitReminder,
  scheduleDailyProofReminder,
  syncAllHabitReminders,
  cancelHabitReminders,
  checkNativeNotificationPermission,
  initNativePush,
  setupNotificationTapListener,
} from '../../utils/nativeNotifications';
import { DashboardStats, Habit } from '../../types';
import { isAccountActivatedUser } from '../../utils/roleUtils';
import {
  Check,
  Clock,
  Plus,
  TrendingUp,
  Camera,
  ArrowRight,
  CheckSquare,
  Compass,
  ChevronRight,
} from 'lucide-react';

const DashboardWeeklyChart = dynamic(
  () => import('../../components/dashboard/DashboardWeeklyChart'),
  {
    ssr: false,
    loading: () => <div className="h-44 w-full rounded-2xl bg-[#DCE7DF]/40 animate-pulse" />,
  }
);

const CreateHabitModal = dynamic(
  () => import('../../components/CreateHabitModal').then((m) => m.CreateHabitModal),
  { ssr: false }
);

const ProofModal = dynamic(
  () => import('../../components/ProofModal').then((m) => m.ProofModal),
  { ssr: false }
);

const CaptureMomentModal = dynamic(
  () => import('../../components/moments/CaptureMomentModal').then((m) => m.CaptureMomentModal),
  { ssr: false }
);

/**
 * Circular Progress Ring styled with Soft Sage track and Deep Teal arc (matches Reference Image 1)
 */
const CircularProgressRing: React.FC<{ percentage: number; size?: number }> = React.memo(
  ({ percentage, size = 96 }) => {
    const strokeWidth = 8.5;
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    const clamped = Math.min(100, Math.max(0, percentage));
    const offset = circumference - (clamped / 100) * circumference;

    return (
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
      >
        <svg className="w-full h-full -rotate-90" viewBox="0 0 96 96">
          <circle
            cx="48"
            cy="48"
            r={radius}
            stroke="#9BD2BE"
            strokeOpacity="0.55"
            strokeWidth={strokeWidth}
            fill="none"
          />
          <circle
            cx="48"
            cy="48"
            r={radius}
            stroke="#174F4B"
            className="transition-all duration-700 ease-out"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            fill="none"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none">
          <span className="text-[22px] font-extrabold tracking-tight text-[#263746] leading-none">
            {Math.round(clamped)}%
          </span>
        </div>
      </div>
    );
  }
);
CircularProgressRing.displayName = 'CircularProgressRing';

/**
 * Deep Teal Honor Score Shield with Star emblem matching Reference Image 1
 */
const HonorScoreShield: React.FC = () => (
  <svg
    viewBox="0 0 36 40"
    fill="none"
    className="h-9 w-8 shrink-0"
    aria-hidden="true"
  >
    <path
      d="M18 2L4 7.5v10.8c0 9.1 5.9 17.5 14 20.2 8.1-2.7 14-11.1 14-20.2V7.5L18 2z"
      fill="#174F4B"
    />
    <path
      d="M18 11.4l2.2 4.5 5 .7-3.6 3.5.9 4.9-4.5-2.4-4.5 2.4.9-4.9-3.6-3.5 5-.7 2.2-4.5z"
      fill="#FAF7F0"
    />
  </svg>
);

export default function DashboardPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { celebrateHabitCreated, showProofSubmitted } = useCompanion();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [dashboardData, setDashboardData] = useState<DashboardStats | null>(null);
  const [todayHabits, setTodayHabits] = useState<Habit[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isCaptureMomentOpen, setIsCaptureMomentOpen] = useState(false);
  const [selectedHabitForProof, setSelectedHabitForProof] = useState<Habit | null>(null);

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
    if (habit.isCompletedToday || habit.occurrenceStatus === 'approved') {
      router.push('/habits');
      return;
    }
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
      checkNativeNotificationPermission().then((granted) => {
        if (granted) {
          initNativePush(router).catch(() => {});
          scheduleDailyProofReminder();
        }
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

  const handleOpenAddHabit = () => {
    if (!isAccountActivatedUser(user)) {
      const reason = user?.subscriptionStatus === 'expired' ? 'expired' : 'add_habit';
      router.push(`/payment?reason=${reason}&next=/dashboard`);
      return;
    }
    setIsCreateModalOpen(true);
  };

  const handleOpenCaptureMoment = () => {
    if (!isAccountActivatedUser(user)) {
      const reason = user?.subscriptionStatus === 'expired' ? 'expired' : 'feed';
      router.push(`/payment?reason=${reason}&next=/dashboard`);
      return;
    }
    setIsCaptureMomentOpen(true);
  };

  const handleCreateHabit = async (data: any) => {
    try {
      const res = await habitService.createHabit(data);
      celebrateHabitCreated(data.name);
      if (res?.data) {
        scheduleHabitReminder(res.data).catch(() => {});
      }
      await loadData();
    } catch (err: any) {
      const code = err?.response?.data?.code;
      if (
        err?.response?.status === 403 &&
        (code === 'SUBSCRIPTION_REQUIRED' || code === 'SUBSCRIPTION_EXPIRED')
      ) {
        setIsCreateModalOpen(false);
        router.push(
          `/payment?reason=${code === 'SUBSCRIPTION_EXPIRED' ? 'expired' : 'add_habit'}&next=/dashboard`
        );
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
    await loadData();
  };

  if (isLoading) {
    return <LoadingScreen message="Loading GoReflexa..." />;
  }

  if (!dashboardData && dataLoading) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] flex flex-col font-sans text-[#263746]">
        <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />
        <div className="flex flex-1">
          <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
          <main className="flex-1 p-4 sm:p-6 pb-28 md:pb-8 max-w-3xl mx-auto w-full space-y-5">
            <div className="h-36 rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] animate-pulse" />
            <div className="h-36 rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] animate-pulse" />
            <div className="h-64 rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] animate-pulse" />
          </main>
        </div>
      </div>
    );
  }

  const stats = dashboardData?.stats;
  const totalHabitsCount = stats?.totalHabits || todayHabits.length || 0;
  const completedCount =
    stats?.completedTodayCount ??
    todayHabits.filter((h) => h.isCompletedToday || h.occurrenceStatus === 'approved').length;
  const progressPercent =
    stats?.todayProgressPercent ??
    (totalHabitsCount > 0 ? Math.round((completedCount / totalHabitsCount) * 100) : 0);
  const honorScore = user?.hpPoints ?? user?.honorPoints ?? user?.xp ?? 0;
  const firstName = (user?.name || 'Friend').trim().split(' ')[0];

  return (
    <div
      data-testid="home-dashboard-page"
      className="min-h-screen bg-[#F5F0E6] flex flex-col font-sans text-[#263746]"
    >
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="bg-[#FAF7F0] text-[#263746] px-4 py-2.5 rounded-2xl shadow-elevated border border-[#174F4B]/30 text-xs sm:text-sm font-medium flex items-center gap-2 max-w-md text-center">
            <Clock className="h-4 w-4 text-[#174F4B] shrink-0" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      <Navbar
        onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)}
        isSidebarOpen={isSidebarOpen}
        transparent
      />

      <div className="flex flex-1 min-w-0">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 min-w-0 pb-28 md:pb-10">
          {/* Scenic Mountain Sunrise Hero + Overlapping Progress Card (Matches Reference Image 1) */}
          <section className="relative overflow-hidden">
            {/* Background Mountain Sunrise Image */}
            <div
              className="absolute inset-x-0 top-0 h-[250px] sm:h-[275px] bg-cover bg-center pointer-events-none select-none"
              style={{ backgroundImage: "url('/images/hero-mountain-sunrise.jpg')" }}
              aria-hidden="true"
            />
            {/* Soft Cream Top & Bottom Fade Overlays for Crisp Text Readability */}
            <div
              className="absolute inset-x-0 top-0 h-[255px] sm:h-[280px] bg-gradient-to-b from-[#FAF7F0]/90 via-[#FAF7F0]/35 to-[#F5F0E6] pointer-events-none"
              aria-hidden="true"
            />

            <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-5">
              {/* 1. Personal Greeting Row */}
              <div className="flex items-center gap-3.5 sm:gap-4 px-1">
                <Link
                  href="/profile"
                  className="h-14 w-14 sm:h-16 sm:w-16 rounded-full overflow-hidden border-[2.5px] border-[#FAF7F0] shadow-card bg-[#DCE7DF] shrink-0"
                >
                  <img
                    src={getMediaUrl(user?.avatar) || getDefaultAvatar(user?.name || 'GoReflexa')}
                    alt={user?.name || 'Profile'}
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(
                        user?.name || 'GoReflexa'
                      );
                    }}
                  />
                </Link>
                <div className="min-w-0">
                  <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[#263746] leading-tight truncate">
                    Hey {firstName} <span aria-hidden="true">👋</span>
                  </h1>
                  <p className="text-xs sm:text-sm font-medium text-[#263746]/80 mt-0.5">
                    What&apos;s the one thing today?
                  </p>
                </div>
              </div>

              {/* 2. Combined Progress & Honor Score Card */}
              <div
                data-testid="home-progress-honor-card"
                className="rounded-3xl bg-[#FAF7F0]/95 backdrop-blur-md border border-[#E3DDD0] shadow-card px-4 py-5 sm:px-7 sm:py-6"
              >
                <div className="grid grid-cols-2 items-center">
                  {/* Left: Circular Progress */}
                  <div className="flex flex-col items-center justify-center pr-3 sm:pr-6 border-r border-[#E3DDD0]">
                    <CircularProgressRing percentage={progressPercent} size={92} />
                    <span className="mt-2.5 text-xs sm:text-sm font-semibold text-[#48565C]">
                      Today&apos;s Progress
                    </span>
                  </div>

                  {/* Right: Honor Score */}
                  <div className="flex flex-col items-center justify-center pl-3 sm:pl-6 text-center">
                    <div className="flex items-center justify-center gap-2.5">
                      <HonorScoreShield />
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#263746] tabular-nums leading-none">
                        {honorScore}
                      </span>
                    </div>
                    <span className="mt-3 text-xs sm:text-sm font-semibold text-[#48565C]">
                      Honor Score
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Main Card Stack */}
          <div className="max-w-3xl mx-auto px-4 sm:px-6 mt-4 space-y-4">
            {/* 3. Today's Tasks Card (Matches Reference Image 1) */}
            <section
              data-testid="home-todays-tasks-card"
              className="rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-card p-5 sm:p-6"
            >
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#174F4B] text-[#174F4B]">
                    <Check className="h-4 w-4 stroke-[2.5px]" />
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#263746]">
                    Today&apos;s Tasks
                  </h2>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="text-xs sm:text-sm font-semibold text-[#48565C] tabular-nums">
                    {completedCount} of {totalHabitsCount}
                  </span>
                  <button
                    type="button"
                    onClick={handleOpenAddHabit}
                    aria-label="Add new task"
                    title="Add new habit task"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-[#DCE7DF] text-[#174F4B] hover:bg-[#174F4B] hover:text-[#FAF7F0] transition cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {todayHabits.length > 0 ? (
                <ul className="space-y-3">
                  {todayHabits.slice(0, 6).map((habit) => {
                    const isCompleted = Boolean(
                      habit.isCompletedToday || habit.occurrenceStatus === 'approved'
                    );
                    const isPendingReview = habit.occurrenceStatus === 'pending';

                    return (
                      <li key={habit._id}>
                        <button
                          type="button"
                          onClick={() => handleOpenProofModal(habit)}
                          className="w-full flex items-center justify-between gap-3 rounded-2xl px-2 py-1.5 hover:bg-[#DCE7DF]/40 transition text-left cursor-pointer group"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            {isCompleted ? (
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#174F4B] text-[#FAF7F0] shrink-0 shadow-xs">
                                <Check className="h-3.5 w-3.5 stroke-[2.8px]" />
                              </span>
                            ) : isPendingReview ? (
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#DCE7DF] border-2 border-[#174F4B]/50 text-[#174F4B] shrink-0">
                                <Clock className="h-3 w-3" />
                              </span>
                            ) : (
                              <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#C8C3B8] group-hover:border-[#174F4B] bg-[#FAF7F0] shrink-0 transition" />
                            )}

                            <span
                              className={`text-sm sm:text-[15px] truncate transition ${
                                isCompleted
                                  ? 'line-through text-[#48565C] font-medium'
                                  : 'text-[#263746] font-semibold'
                              }`}
                            >
                              {habit.name}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {habit.schedule?.startTime && (
                              <span className="text-[11px] font-medium text-[#48565C]">
                                {habit.schedule.startTime}
                              </span>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="rounded-2xl bg-[#F5F0E6] border border-[#E3DDD0] p-4 text-center space-y-2.5">
                  <p className="text-xs sm:text-sm text-[#48565C]">
                    No habits scheduled yet. Create your first daily task to track today&apos;s progress.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenAddHabit}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#174F4B] hover:bg-[#1F635D] px-4 py-2 text-xs font-bold text-[#FAF7F0] transition cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create First Task</span>
                  </button>
                </div>
              )}

              {todayHabits.length > 6 && (
                <div className="mt-4 pt-3 border-t border-[#E3DDD0] flex justify-end">
                  <Link
                    href="/habits"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#174F4B] hover:underline"
                  >
                    <span>View all {todayHabits.length} tasks</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </section>

            {/* 4. Capture the Moment Full-Width Deep Teal Card (Matches Reference Image 1) */}
            <button
              type="button"
              data-testid="home-capture-moment-card"
              onClick={handleOpenCaptureMoment}
              className="w-full relative overflow-hidden rounded-3xl bg-[#174F4B] text-[#FAF7F0] p-4 sm:p-5 shadow-elevated flex items-center justify-between gap-4 text-left group cursor-pointer active:scale-[0.99] transition"
            >
              <div
                className="absolute inset-0 bg-cover bg-center opacity-55 group-hover:scale-105 transition-transform duration-500 pointer-events-none"
                style={{ backgroundImage: "url('/images/moment-forest-card.jpg')" }}
                aria-hidden="true"
              />
              <div
                className="absolute inset-0 bg-gradient-to-r from-[#174F4B]/95 via-[#174F4B]/80 to-[#1F635D]/70 pointer-events-none"
                aria-hidden="true"
              />

              <div className="relative z-10 flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl bg-[#FAF7F0]/18 border border-[#FAF7F0]/20 backdrop-blur-sm shrink-0">
                  <Camera className="h-6 w-6 text-[#FAF7F0]" />
                </div>
                <div className="min-w-0">
                  <p className="text-base sm:text-lg font-extrabold tracking-tight text-[#FAF7F0] truncate">
                    Capture the Moment
                  </p>
                  <p className="text-xs sm:text-sm text-[#DCE7DF] truncate">
                    Share a quick moment from your day
                  </p>
                </div>
              </div>

              <ArrowRight className="relative z-10 h-5 w-5 text-[#FAF7F0] shrink-0 group-hover:translate-x-1 transition-transform" />
            </button>

            {/* Quick Social Feed & 7-Day Consistency Cards below */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <Link
                href="/feed"
                className="rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-subtle p-4 flex items-center justify-between gap-3 hover:border-[#174F4B]/35 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#DCE7DF] text-[#174F4B] shrink-0">
                    <Compass className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#263746]">Social Feed</p>
                    <p className="text-xs text-[#48565C] truncate">
                      Friends-only photos &amp; check-ins
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#48565C] shrink-0" />
              </Link>

              <Link
                href="/habits"
                className="rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-subtle p-4 flex items-center justify-between gap-3 hover:border-[#174F4B]/35 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#DCE7DF] text-[#174F4B] shrink-0">
                    <CheckSquare className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#263746]">Manage Tasks</p>
                    <p className="text-xs text-[#48565C] truncate">
                      Alarms, schedules &amp; habit proofs
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#48565C] shrink-0" />
              </Link>
            </div>

            {/* 7-Day Consistency Chart */}
            <section className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 shadow-card">
              <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3 mb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#263746]">7-Day Consistency Trend</h3>
                  <p className="text-[11px] text-[#48565C]">Weekly verified habit completions</p>
                </div>
                <div className="flex items-center gap-1 rounded-full bg-[#DCE7DF] px-3 py-1 text-[11px] font-bold text-[#174F4B]">
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>{stats?.weeklyCompletionsCount || 0} this week</span>
                </div>
              </div>

              <DashboardWeeklyChart data={dashboardData?.chartData || []} />
            </section>
          </div>
        </main>
      </div>

      {/* Create Habit Modal */}
      {isCreateModalOpen && (
        <CreateHabitModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onSubmit={handleCreateHabit}
        />
      )}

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

      {/* Capture the Moment Camera Flow */}
      {isCaptureMomentOpen && (
        <CaptureMomentModal
          isOpen={isCaptureMomentOpen}
          onClose={() => setIsCaptureMomentOpen(false)}
          onMomentCreated={() => {
            setIsCaptureMomentOpen(false);
            showToast('Moment shared with your circle!');
          }}
        />
      )}
    </div>
  );
}
