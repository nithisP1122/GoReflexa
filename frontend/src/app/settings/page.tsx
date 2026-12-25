'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  ShieldCheck,
  Lock,
  Palette,
  SlidersHorizontal,
  Target,
  Database,
  Headphones,
  Star,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import { BrandLogo } from '../../components/BrandLogo';
import { profileService } from '../../services/profileService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';
import {
  SettingsRow,
  SettingsSectionId,
} from '../../components/settings/SettingsPrimitives';
import {
  SettingsBundleState,
  SettingsSubpageView,
} from '../../components/settings/SettingsSubpages';

const SECTION_TITLES: Record<SettingsSectionId, string> = {
  account: 'Account & Security',
  notifications: 'Notifications',
  privacy: 'Privacy & Visibility',
  appearance: 'Appearance',
  preferences: 'App Preferences',
  habits: 'Habit & Focus',
  storage: 'Data & Storage',
  support: 'Help & Support',
};

const VALID_SECTIONS = new Set<SettingsSectionId>([
  'account',
  'notifications',
  'privacy',
  'appearance',
  'preferences',
  'habits',
  'storage',
  'support',
]);

export default function SettingsPage() {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<SettingsSectionId | null>(null);
  const [bundle, setBundle] = useState<SettingsBundleState | null>(null);
  const [loadingBundle, setLoadingBundle] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const showFeedback = useCallback((type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const refreshBundle = useCallback(async () => {
    try {
      setLoadingBundle(true);
      const data = await profileService.getSettingsBundle();
      if (data) setBundle(data);
    } catch (err) {
      console.warn('Could not load settings bundle:', err);
    } finally {
      setLoadingBundle(false);
    }
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (isAuthenticated) {
      refreshBundle();
    }
  }, [isAuthenticated, refreshBundle]);

  // Keep ?section= synchronized with browser/Android back navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      const sec = new URLSearchParams(window.location.search).get('section') as SettingsSectionId | null;
      setActiveSection(sec && VALID_SECTIONS.has(sec) ? sec : null);
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const openSection = (sec: SettingsSectionId | null) => {
    setActiveSection(sec);
    if (typeof window !== 'undefined') {
      const url = sec ? `/settings?section=${sec}` : '/settings';
      window.history.pushState({ section: sec }, '', url);
    }
  };

  const fallbackBundle: SettingsBundleState = bundle || {
    account: {
      id: user?.id || '',
      name: user?.name || 'GoReflexa User',
      username: user?.username || 'member',
      email: user?.email || '',
      phone: '',
      recoveryEmail: '',
      avatar: user?.avatar || '',
      honorPoints: user?.honorPoints ?? user?.hpPoints ?? 0,
      xp: user?.xp || 0,
      level: user?.level || 1,
      currentDayStreak: 0,
      longestDayStreak: 0,
      timezone: 'Asia/Kolkata',
      isActive: true,
      isEmailVerified: true,
      accountStatus: user?.accountStatus || 'activated',
      subscriptionStatus: user?.subscriptionStatus || 'active',
      subscriptionEndDate: null,
      lastActiveAt: new Date().toISOString(),
    },
    security: { twoFactorEnabled: false, lastPasswordChangedAt: null, devices: [] },
    notifications: {
      pushEnabled: true,
      habitReminders: true,
      taskAlerts: true,
      messages: true,
      activityMentions: true,
      productUpdates: true,
      habitReminderLeadMinutes: 10,
      sound: true,
      alarmVibrate: true,
    },
    privacy: {
      profileVisibility: 'friends',
      activityVisibility: 'friends',
      showOnlineStatus: true,
      readReceipts: true,
      dataUsageConsent: {
        analytics: true,
        personalizedSuggestions: true,
        crashDiagnostics: true,
      },
      blockedCount: 0,
    },
    appearance: {
      theme: 'light',
      accentColor: '#174F4B',
      appIcon: 'classic',
      fontSize: 'medium',
      animationsEnabled: true,
      reduceMotion: false,
    },
    preferences: {
      language: 'English',
      mediaQuality: 'high',
      autoPlayVideos: true,
      downloadOverWifiOnly: false,
      openLinksInApp: true,
      hapticsEnabled: true,
      focusModeEnabled: false,
      streaksEnabled: true,
      mediaAutoDeleteDays: 30,
    },
    companion: { enabled: true, quietHoursStart: '', quietHoursEnd: '' },
    honorSummary: {
      score: user?.honorPoints ?? user?.hpPoints ?? 0,
      totalHabits: 0,
      completedCount: 0,
      recentEvents: [],
    },
  };

  const avatarSrc = fallbackBundle.account.avatar
    ? getMediaUrl(fallbackBundle.account.avatar)
    : getDefaultAvatar(fallbackBundle.account.name);

  return (
    <div
      data-testid="settings-page-root"
      className="relative min-h-screen bg-[#F5F0E6] dark:bg-[#0E1415] text-[#263746] dark:text-[#F2EEE6] flex flex-col font-sans transition-colors duration-150 overflow-x-clip"
    >
      {/* Desktop Navbar (Hidden on mobile so mobile header matches reference layout 1:1, sticky at top on md+) */}
      <Navbar
        hideOnMobile
        onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)}
        isSidebarOpen={isSidebarOpen}
      />

      {/* Subtle Bottom Mountain Horizon Silhouette in GoReflexa Soft Sage */}
      <svg
        viewBox="0 0 1200 220"
        preserveAspectRatio="none"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-44 w-full opacity-55 dark:opacity-15 z-0"
        aria-hidden="true"
      >
        <path
          d="M0 220V145c140-52 290-28 430 10 155 42 300-18 465-55 110-25 215-12 305 18v102H0z"
          fill="#DCE7DF"
        />
        <path
          d="M0 220V172c180-32 340 16 540-18 190-33 390-45 660-12v78H0z"
          fill="#D0DFD5"
        />
      </svg>

      <div className="relative z-10 flex flex-1 min-w-0">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 min-w-0 w-full max-w-[520px] md:max-w-2xl mx-auto px-4 pt-0 md:pt-6 pb-28 md:pb-10 space-y-4">
          {/* Feedback Toast */}
          {feedback && (
            <div
              data-testid="settings-feedback-toast"
              className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-bold shadow-sm ${
                feedback.type === 'success'
                  ? 'bg-[#DCE7DF] border-[#174F4B]/30 text-[#174F4B] dark:bg-[#1E2E2E] dark:text-[#6EE7B7]'
                  : 'bg-[#B93844]/10 border-[#B93844]/30 text-[#B93844]'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {activeSection === null ? (
            <>
              {/* Sticky Mobile Top Bar matching Reference Left Phone Header */}
              <div
                data-testid="settings-sticky-header"
                className="md:hidden sticky top-0 z-20 -mx-4 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2.5 flex items-center justify-between bg-[#F5F0E6]/95 dark:bg-[#0E1415]/95 backdrop-blur-md border-b border-[#E3DDD0]/50 dark:border-[#273437]/60"
              >
                <button
                  type="button"
                  onClick={() => router.back()}
                  aria-label="Go Back"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#263746] dark:text-[#F2EEE6] hover:bg-[#DCE7DF]/55 transition cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>

                <BrandLogo size="md" linkHref="/dashboard" />

                <Link
                  href="/notifications"
                  aria-label="Notifications"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#263746] dark:text-[#F2EEE6] hover:bg-[#DCE7DF]/55 transition"
                >
                  <Bell className="h-5 w-5" />
                </Link>
              </div>

              {/* Title + Subtitle */}
              <div className="pt-1">
                <h1 className="text-[28px] font-extrabold tracking-tight text-[#263746] dark:text-[#F2EEE6] leading-tight">
                  Settings
                </h1>
                <p className="text-[13px] text-[#48565C] dark:text-[#A7B5B7] mt-0.5">
                  Manage your account, privacy, and app experience.
                </p>
              </div>

              {/* Profile Card matching Reference Dimensions & Placement */}
              <Link
                href="/profile"
                data-testid="settings-profile-card"
                className="flex items-center justify-between gap-3.5 rounded-3xl border border-[#E3DDD0] dark:border-[#273437] bg-[#FAF7F0] dark:bg-[#172022] p-4 shadow-xs hover:border-[#174F4B]/40 transition"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={avatarSrc}
                    alt={fallbackBundle.account.name}
                    className="h-14 w-14 rounded-full object-cover border border-[#E3DDD0] dark:border-[#273437] shrink-0 bg-[#DCE7DF]"
                  />
                  <div className="min-w-0">
                    <h2 className="text-[16px] font-extrabold text-[#263746] dark:text-[#F2EEE6] truncate">
                      {fallbackBundle.account.name}
                    </h2>
                    <p className="text-[12px] text-[#48565C] dark:text-[#A7B5B7] truncate">
                      @{fallbackBundle.account.username}
                    </p>
                    <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#DCE7DF]/80 dark:bg-[#1E2E2E] px-2.5 py-0.5 text-[11px] font-bold text-[#174F4B] dark:text-[#6EE7B7]">
                      <Star className="h-3 w-3 fill-current" />
                      <span>Honor Score {fallbackBundle.account.honorPoints}</span>
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-[#174F4B] dark:text-[#7AC4BC] shrink-0" />
              </Link>

              {/* Eight Settings Category Cards in Exact Reference Order */}
              <div
                data-testid="settings-menu-list"
                className="rounded-3xl border border-[#E3DDD0] dark:border-[#273437] bg-[#FAF7F0] dark:bg-[#172022] divide-y divide-[#EDE6D9] dark:divide-[#273437] overflow-hidden shadow-xs"
              >
                <SettingsRow
                  icon={<ShieldCheck className="h-4.5 w-4.5" />}
                  title="Account & Security"
                  subtitle="Password, login, and account safety"
                  onClick={() => openSection('account')}
                  testId="settings-row-account"
                />
                <SettingsRow
                  icon={<Bell className="h-4.5 w-4.5" />}
                  title="Notifications"
                  subtitle="Alerts, reminders, and updates"
                  onClick={() => openSection('notifications')}
                  testId="settings-row-notifications"
                />
                <SettingsRow
                  icon={<Lock className="h-4.5 w-4.5" />}
                  title="Privacy & Visibility"
                  subtitle="Control your data and who can see you"
                  onClick={() => openSection('privacy')}
                  testId="settings-row-privacy"
                />
                <SettingsRow
                  icon={<Palette className="h-4.5 w-4.5" />}
                  title="Appearance"
                  subtitle="Light, dark, and theme settings"
                  onClick={() => openSection('appearance')}
                  testId="settings-row-appearance"
                />
                <SettingsRow
                  icon={<SlidersHorizontal className="h-4.5 w-4.5" />}
                  title="App Preferences"
                  subtitle="Language, media quality, and more"
                  onClick={() => openSection('preferences')}
                  testId="settings-row-preferences"
                />
                <SettingsRow
                  icon={<Target className="h-4.5 w-4.5" />}
                  title="Habit & Focus"
                  subtitle="Reminders, streaks, and focus mode"
                  onClick={() => openSection('habits')}
                  testId="settings-row-habits"
                />
                <SettingsRow
                  icon={<Database className="h-4.5 w-4.5" />}
                  title="Data & Storage"
                  subtitle="Downloads, cache, and storage"
                  onClick={() => openSection('storage')}
                  testId="settings-row-storage"
                />
                <SettingsRow
                  icon={<Headphones className="h-4.5 w-4.5" />}
                  title="Help & Support"
                  subtitle="FAQs, contact, and feedback"
                  onClick={() => openSection('support')}
                  testId="settings-row-support"
                />
              </div>

              {loadingBundle && !bundle && (
                <p className="text-center text-[11px] text-[#48565C] dark:text-[#A7B5B7]">
                  Syncing preferences...
                </p>
              )}
            </>
          ) : (
            <div data-testid={`settings-detail-${activeSection}`} className="space-y-4">
              {/* Sticky Subpage Header matching Reference Subpages (Back arrow left + Centered Title) */}
              <div
                data-testid="settings-subpage-sticky-header"
                className="sticky top-0 md:top-16 z-20 -mx-4 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2.5 md:pt-3 flex items-center justify-center bg-[#F5F0E6]/95 dark:bg-[#0E1415]/95 backdrop-blur-md border-b border-[#E3DDD0]/50 dark:border-[#273437]/60"
              >
                <button
                  type="button"
                  data-testid="settings-back-btn"
                  onClick={() => openSection(null)}
                  aria-label="Back to Settings"
                  className="absolute left-4 flex h-9 w-9 items-center justify-center rounded-full text-[#263746] dark:text-[#F2EEE6] hover:bg-[#DCE7DF]/55 transition cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h1 className="text-[17px] sm:text-lg font-extrabold text-[#263746] dark:text-[#F2EEE6]">
                  {SECTION_TITLES[activeSection]}
                </h1>
              </div>

              <SettingsSubpageView
                section={activeSection}
                bundle={fallbackBundle}
                setBundle={setBundle}
                showFeedback={showFeedback}
                refreshBundle={refreshBundle}
                onLogout={logout}
              />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
