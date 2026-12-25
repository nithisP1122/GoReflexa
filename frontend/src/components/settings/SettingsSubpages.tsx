'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Lock,
  ShieldCheck,
  Smartphone,
  Mail,
  CheckCircle2,
  Trash2,
  Bell,
  Clock,
  Calendar,
  MessageSquare,
  Heart,
  Sparkles,
  UserCheck,
  Activity,
  Radio,
  CheckCheck,
  Database,
  Ban,
  Sun,
  Moon,
  Laptop,
  Palette,
  AppWindow,
  Type,
  Sliders,
  EyeOff,
  Globe,
  Image as ImageIcon,
  PlayCircle,
  Wifi,
  ExternalLink,
  Volume2,
  Target,
  Flame,
  Award,
  HardDrive,
  RefreshCw,
  Download,
  FileDown,
  HelpCircle,
  Headphones,
  MessageSquarePlus,
  Bug,
  Info,
  X,
  Check,
  AlertCircle,
  Bookmark,
  BellRing,
} from 'lucide-react';
import {
  SettingsBanner,
  SettingsRow,
  SettingsSectionId,
  SettingsSwitch,
} from './SettingsPrimitives';
import { useTheme, ThemeMode, FontSizeScale } from '../../context/ThemeContext';
import { authService } from '../../services/authService';
import { notificationService } from '../../services/notificationService';
import { profileService } from '../../services/profileService';
import { PasswordInput } from '../common/PasswordInput';
import api from '../../services/api';
import { CLIENT_APP_VERSION, CLIENT_BUILD_ID } from '../../utils/appVersion';
import {
  isNativeNotificationSupported,
  isNativePushSupported,
  requestNativeNotificationPermissions,
  getDetailedNativePermissionStatus,
} from '../../utils/nativeNotifications';
import { subscribeToPush, getDetailedPushStatus } from '../../utils/pushManager';
import { getInstalledAppInfo } from '../../utils/appUpdateChecker';

export interface SettingsBundleState {
  account: {
    id: string;
    name: string;
    username: string;
    email: string;
    phone: string;
    recoveryEmail: string;
    avatar: string;
    honorPoints: number;
    xp: number;
    level: number;
    currentDayStreak: number;
    longestDayStreak: number;
    timezone: string;
    isActive: boolean;
    isEmailVerified: boolean;
    accountStatus: 'activated' | 'deactivated';
    subscriptionStatus: string;
    subscriptionEndDate: string | null;
    lastActiveAt: string;
  };
  security: {
    twoFactorEnabled: boolean;
    lastPasswordChangedAt: string | null;
    devices: Array<{ id: string; platform: string; userAgent: string; lastSeenAt: string }>;
  };
  notifications: {
    pushEnabled: boolean;
    habitReminders: boolean;
    taskAlerts: boolean;
    messages: boolean;
    activityMentions: boolean;
    productUpdates: boolean;
    habitReminderLeadMinutes: number;
    sound: boolean;
    alarmVibrate: boolean;
  };
  privacy: {
    profileVisibility: 'everyone' | 'friends' | 'private';
    activityVisibility: 'everyone' | 'friends' | 'private';
    showOnlineStatus: boolean;
    readReceipts: boolean;
    dataUsageConsent: {
      analytics: boolean;
      personalizedSuggestions: boolean;
      crashDiagnostics: boolean;
    };
    blockedCount: number;
  };
  appearance: {
    theme: ThemeMode;
    accentColor: string;
    appIcon: string;
    fontSize: FontSizeScale;
    animationsEnabled: boolean;
    reduceMotion: boolean;
  };
  preferences: {
    language: string;
    mediaQuality: 'high' | 'standard' | 'data_saver';
    autoPlayVideos: boolean;
    downloadOverWifiOnly: boolean;
    openLinksInApp: boolean;
    hapticsEnabled: boolean;
    focusModeEnabled: boolean;
    streaksEnabled: boolean;
    mediaAutoDeleteDays: number;
  };
  companion: {
    enabled: boolean;
    quietHoursStart: string;
    quietHoursEnd: string;
  };
  honorSummary: {
    score: number;
    totalHabits: number;
    completedCount: number;
    recentEvents: Array<{ title: string; description: string; badgeText?: string; occurredAt: string }>;
  };
}

interface SubpageProps {
  section: SettingsSectionId;
  bundle: SettingsBundleState;
  setBundle: React.Dispatch<React.SetStateAction<SettingsBundleState | null>>;
  showFeedback: (type: 'success' | 'error', message: string) => void;
  refreshBundle: () => Promise<void>;
  onLogout: () => void;
}

const CardGroup: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div
    className={`rounded-3xl border border-[#E3DDD0] dark:border-[#273437] bg-[#FAF7F0] dark:bg-[#172022] divide-y divide-[#EDE6D9] dark:divide-[#273437] overflow-hidden shadow-xs ${className}`}
  >
    {children}
  </div>
);

const ModalFrame: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, onClose, children }) => (
  <div
    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
    onClick={onClose}
  >
    <div
      className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E3DDD0] dark:border-[#273437] bg-[#FAF7F0] dark:bg-[#172022] p-5 sm:p-6 shadow-2xl max-h-[85vh] overflow-y-auto"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between pb-3 border-b border-[#EDE6D9] dark:border-[#273437]">
        <h3 className="text-base font-extrabold text-[#263746] dark:text-[#F2EEE6]">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="h-8 w-8 rounded-full flex items-center justify-center text-[#48565C] hover:bg-[#DCE7DF]/60 dark:hover:bg-[#1E2B2B] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="pt-4">{children}</div>
    </div>
  </div>
);

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const SettingsSubpageView: React.FC<SubpageProps> = ({
  section,
  bundle,
  setBundle,
  showFeedback,
  refreshBundle,
  onLogout,
}) => {
  const router = useRouter();
  const {
    theme,
    accentColor,
    appIcon,
    fontSize,
    animationsEnabled,
    reduceMotion,
    updateAppearance,
  } = useTheme();

  // Subpage modal states
  const [modal, setModal] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Account modals state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState(bundle.account.recoveryEmail || '');
  const [phone, setPhone] = useState(bundle.account.phone || '');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Blocked users state
  const [blockedUsers, setBlockedUsers] = useState<
    Array<{ _id: string; name: string; username: string; avatar?: string }>
  >([]);
  const [loadingBlocked, setLoadingBlocked] = useState(false);

  // Companion focus quiet hours state
  const [quietStart, setQuietStart] = useState(bundle.companion.quietHoursStart || '22:00');
  const [quietEnd, setQuietEnd] = useState(bundle.companion.quietHoursEnd || '07:00');

  // Support feedback / bug report state
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');

  // Real browser storage usage (Data & Storage)
  const [storageStats, setStorageStats] = useState<{
    usedBytes: number;
    quotaBytes: number;
    cacheBytes: number;
    localStorageBytes: number;
    supported: boolean;
  }>({
    usedBytes: 0,
    quotaBytes: 0,
    cacheBytes: 0,
    localStorageBytes: 0,
    supported: false,
  });

  // Native APK info for About GoReflexa
  const [nativeAppMeta, setNativeAppMeta] = useState<{ version: string; code: number } | null>(null);

  const measureRealStorage = async () => {
    if (typeof window === 'undefined') return;
    let localBytes = 0;
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i) || '';
        const v = window.localStorage.getItem(k) || '';
        localBytes += (k.length + v.length) * 2;
      }
    } catch {}

    let cacheBytes = 0;
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        for (const key of keys) {
          const cache = await caches.open(key);
          const reqs = await cache.keys();
          for (const req of reqs.slice(0, 60)) {
            const res = await cache.match(req);
            if (res) {
              const cl = res.headers.get('content-length');
              if (cl && !Number.isNaN(Number(cl))) {
                cacheBytes += Number(cl);
              } else {
                const blob = await res.clone().blob();
                cacheBytes += blob.size;
              }
            }
          }
        }
      }
    } catch {}

    let usedBytes = localBytes + cacheBytes;
    let quotaBytes = 0;
    let supported = false;
    try {
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        supported = true;
        usedBytes = typeof est.usage === 'number' ? Math.max(est.usage, localBytes + cacheBytes) : usedBytes;
        quotaBytes = typeof est.quota === 'number' ? est.quota : 0;
      }
    } catch {}

    setStorageStats({
      usedBytes,
      quotaBytes,
      cacheBytes,
      localStorageBytes: localBytes,
      supported,
    });
  };

  useEffect(() => {
    if (section === 'storage') {
      measureRealStorage();
    }
    if (section === 'support') {
      getInstalledAppInfo()
        .then((info) => {
          if (info.isNative && info.versionResolved) {
            setNativeAppMeta({ version: info.version, code: info.versionCode });
          }
        })
        .catch(() => {});
    }
  }, [section]);

  // Persistence helpers
  const savePreferencesPatch = async (patch: Record<string, any>, successMsg?: string) => {
    try {
      setBusyKey('prefs');
      await profileService.updatePreferences(patch);
      if (successMsg) showFeedback('success', successMsg);
    } catch (err: any) {
      showFeedback('error', err?.response?.data?.message || 'Failed to save preference.');
      await refreshBundle();
    } finally {
      setBusyKey(null);
    }
  };

  const saveNotificationsPatch = async (
    patch: Partial<SettingsBundleState['notifications']>,
    successMsg?: string
  ) => {
    setBundle((prev) =>
      prev ? { ...prev, notifications: { ...prev.notifications, ...patch } } : prev
    );
    try {
      await notificationService.updateSettings(patch);
      if (successMsg) showFeedback('success', successMsg);
    } catch (err: any) {
      showFeedback('error', err?.response?.data?.message || 'Failed to update notification settings.');
      await refreshBundle();
    }
  };

  const savePrivacyPatch = async (
    patch: Partial<SettingsBundleState['privacy']>,
    successMsg?: string
  ) => {
    setBundle((prev) =>
      prev ? { ...prev, privacy: { ...prev.privacy, ...patch } } : prev
    );
    try {
      await profileService.updatePrivacySettings(patch as any);
      if (successMsg) showFeedback('success', successMsg);
    } catch (err: any) {
      showFeedback('error', err?.response?.data?.message || 'Failed to update privacy settings.');
      await refreshBundle();
    }
  };

  // Notification Push Toggle handler (syncs permission + backend)
  const handleTogglePush = async (next: boolean) => {
    if (next) {
      try {
        if (isNativeNotificationSupported() || isNativePushSupported()) {
          await requestNativeNotificationPermissions();
          await getDetailedNativePermissionStatus();
        } else {
          await subscribeToPush();
          await getDetailedPushStatus(false);
        }
      } catch {}
    }
    await saveNotificationsPatch(
      { pushEnabled: next },
      next ? 'Push notifications enabled.' : 'Push notifications paused.'
    );
  };

  // Appearance update handler
  const handleAppearanceChange = async (
    patch: Partial<SettingsBundleState['appearance']>,
    toastText?: string
  ) => {
    updateAppearance(patch);
    setBundle((prev) =>
      prev ? { ...prev, appearance: { ...prev.appearance, ...patch } } : prev
    );
    await savePreferencesPatch({ appearanceSettings: { ...bundle.appearance, ...patch } }, toastText);
  };

  // App preference toggle/selector handler
  const handleAppPrefChange = async (
    patch: Partial<SettingsBundleState['preferences']>,
    toastText?: string
  ) => {
    const nextPrefs = { ...bundle.preferences, ...patch };
    setBundle((prev) => (prev ? { ...prev, preferences: nextPrefs } : prev));
    if (typeof window !== 'undefined' && typeof patch.autoPlayVideos === 'boolean') {
      try {
        window.localStorage.setItem('goreflexa_autoplay_videos', String(patch.autoPlayVideos));
      } catch {}
    }
    await savePreferencesPatch({ appPreferences: nextPrefs }, toastText);
  };

  // Load blocked list when modal opens
  const openBlockedUsersModal = async () => {
    setModal('blocked');
    setLoadingBlocked(true);
    try {
      const list = await profileService.getBlockedUsers();
      setBlockedUsers(list);
    } catch {
      showFeedback('error', 'Could not load blocked users.');
    } finally {
      setLoadingBlocked(false);
    }
  };

  const handleUnblockUser = async (uid: string) => {
    try {
      await profileService.unblockUser(uid);
      setBlockedUsers((prev) => prev.filter((u) => u._id !== uid));
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              privacy: {
                ...prev.privacy,
                blockedCount: Math.max(0, prev.privacy.blockedCount - 1),
              },
            }
          : prev
      );
      showFeedback('success', 'User unblocked.');
    } catch {
      showFeedback('error', 'Could not unblock user.');
    }
  };

  // Clear temporary caches safely without logging user out
  const handleClearCache = async () => {
    setBusyKey('clear-cache');
    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      await measureRealStorage();
      showFeedback('success', 'Temporary app cache cleared cleanly.');
    } catch {
      showFeedback('error', 'Failed to clear cache.');
    } finally {
      setBusyKey(null);
    }
  };

  // Real data export
  const handleExportData = async () => {
    setBusyKey('export');
    try {
      const blob = await profileService.exportMyData();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `goreflexa-data-${bundle.account.username || 'export'}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      showFeedback('success', 'Your GoReflexa data export downloaded.');
    } catch {
      showFeedback('error', 'Unable to export data right now.');
    } finally {
      setBusyKey(null);
    }
  };

  // Support / Feedback / Bug submission via existing ContactQuery backend
  const handleSubmitSupportForm = async (kind: 'feedback' | 'bug') => {
    if (!supportSubject.trim() || !supportMessage.trim()) {
      showFeedback('error', 'Please enter a subject and details.');
      return;
    }
    setBusyKey('support-submit');
    try {
      await api.post('/contact', {
        name: bundle.account.name || bundle.account.username,
        email: bundle.account.email,
        subject:
          kind === 'bug'
            ? `[Bug Report v${nativeAppMeta?.version || CLIENT_APP_VERSION}] ${supportSubject.trim()}`
            : `[App Feedback] ${supportSubject.trim()}`,
        message: supportMessage.trim(),
        source: kind === 'bug' ? 'App Bug Report' : 'App Feedback',
      });
      setSupportSubject('');
      setSupportMessage('');
      setModal(null);
      showFeedback(
        'success',
        kind === 'bug'
          ? 'Problem report sent to the GoReflexa team.'
          : 'Thank you! Your feedback has been shared.'
      );
    } catch (err: any) {
      showFeedback('error', err?.response?.data?.message || 'Submission failed. Please try again.');
    } finally {
      setBusyKey(null);
    }
  };

  const visibilityLabel = (v: 'everyone' | 'friends' | 'private') =>
    v === 'everyone' ? 'Everyone' : v === 'private' ? 'Private' : 'Friends Only';

  const mediaQualityLabel = (q: string) =>
    q === 'standard' ? 'Standard' : q === 'data_saver' ? 'Data Saver' : 'High (Auto)';

  const fontSizeLabel = (f: FontSizeScale) =>
    f === 'small' ? 'Small' : f === 'large' ? 'Large' : 'Medium';

  const ACCENT_SWATCHES = [
    { name: 'Deep Teal', hex: '#174F4B' },
    { name: 'Forest Sage', hex: '#1F635D' },
    { name: 'GoReflexa Slate', hex: '#263746' },
    { name: 'Warm Amber', hex: '#B45309' },
    { name: 'Indigo Dusk', hex: '#4338CA' },
    { name: 'Deep Coral', hex: '#B93844' },
  ];

  return (
    <div className="space-y-4">
      {/* 1. ACCOUNT & SECURITY */}
      {section === 'account' && (
        <>
          <SettingsBanner
            section="account"
            title="Keep Your Account Secure"
            description="Manage your login, password, and security preferences."
          />

          <CardGroup>
            <SettingsRow
              icon={<Lock className="h-4.5 w-4.5" />}
              title="Change Password"
              subtitle="Update your account password"
              onClick={() => setModal('password')}
              testId="setting-change-password"
            />
            <SettingsRow
              icon={<ShieldCheck className="h-4.5 w-4.5" />}
              title="Two-Factor Authentication"
              subtitle="Add an extra layer of security"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.security.twoFactorEnabled}
                  ariaLabel="Toggle Two-Factor Authentication"
                  testId="toggle-2fa"
                  onChange={(next) => {
                    setBundle((p) =>
                      p ? { ...p, security: { ...p.security, twoFactorEnabled: next } } : p
                    );
                    savePreferencesPatch(
                      { securitySettings: { twoFactorEnabled: next } },
                      next ? 'Two-factor protection enabled.' : 'Two-factor protection disabled.'
                    );
                  }}
                />
              }
            />
            <SettingsRow
              icon={<Smartphone className="h-4.5 w-4.5" />}
              title="Login Devices"
              subtitle="See and manage devices logged in"
              onClick={() => setModal('devices')}
              testId="setting-login-devices"
            />
            <SettingsRow
              icon={<Mail className="h-4.5 w-4.5" />}
              title="Email & Phone"
              subtitle="Update your recovery details"
              onClick={() => {
                setRecoveryEmail(bundle.account.recoveryEmail || '');
                setPhone(bundle.account.phone || '');
                setModal('recovery');
              }}
              testId="setting-email-phone"
            />
            <SettingsRow
              icon={<CheckCircle2 className="h-4.5 w-4.5" />}
              title="Account Status"
              subtitle={
                bundle.account.accountStatus === 'activated'
                  ? 'Your account is active and in good standing'
                  : 'Complete activation or review your account status'
              }
              badge={
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    bundle.account.accountStatus === 'activated'
                      ? 'bg-[#DCE7DF] text-[#174F4B] dark:bg-[#1E2E2E] dark:text-[#6EE7B7]'
                      : 'bg-amber-500/15 text-amber-700'
                  }`}
                >
                  {bundle.account.accountStatus === 'activated' ? 'Active' : 'Setup Needed'}
                </span>
              }
              onClick={() => setModal('status')}
              testId="setting-account-status"
            />
          </CardGroup>

          <CardGroup className="border-[#B93844]/25 dark:border-[#B93844]/40">
            <SettingsRow
              icon={<Trash2 className="h-4.5 w-4.5" />}
              title="Delete Account"
              subtitle="Permanently delete your GoReflexa account"
              destructive
              onClick={() => {
                setDeletePassword('');
                setDeleteConfirmText('');
                setModal('delete-account');
              }}
              testId="setting-delete-account"
            />
          </CardGroup>
        </>
      )}

      {/* 2. NOTIFICATIONS */}
      {section === 'notifications' && (
        <>
          <SettingsBanner
            section="notifications"
            title="Stay in the Loop"
            description="Get alerts, reminders, and updates that matter to you."
          />

          <CardGroup>
            <SettingsRow
              icon={<Bell className="h-4.5 w-4.5" />}
              title="Push Notifications"
              subtitle="Receive alerts on your device"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.notifications.pushEnabled}
                  ariaLabel="Toggle Push Notifications"
                  testId="toggle-push-notifications"
                  onChange={handleTogglePush}
                />
              }
            />
            <SettingsRow
              icon={<Clock className="h-4.5 w-4.5" />}
              title="Habit Reminders"
              subtitle="Get reminded for your scheduled habits"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.notifications.habitReminders}
                  ariaLabel="Toggle Habit Reminders"
                  testId="toggle-habit-reminders"
                  onChange={(next) => saveNotificationsPatch({ habitReminders: next })}
                />
              }
            />
            <SettingsRow
              icon={<Calendar className="h-4.5 w-4.5" />}
              title="Task & Schedule Alerts"
              subtitle="Updates for daily and weekly plans"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.notifications.taskAlerts}
                  ariaLabel="Toggle Task and Schedule Alerts"
                  testId="toggle-task-alerts"
                  onChange={(next) => saveNotificationsPatch({ taskAlerts: next })}
                />
              }
            />
            <SettingsRow
              icon={<MessageSquare className="h-4.5 w-4.5" />}
              title="Messages"
              subtitle="New messages from your friends"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.notifications.messages}
                  ariaLabel="Toggle Messages Notifications"
                  testId="toggle-message-notifications"
                  onChange={(next) => saveNotificationsPatch({ messages: next })}
                />
              }
            />
            <SettingsRow
              icon={<Heart className="h-4.5 w-4.5" />}
              title="Activity & Mentions"
              subtitle="Likes, comments, and tags"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.notifications.activityMentions}
                  ariaLabel="Toggle Activity and Mentions"
                  testId="toggle-activity-mentions"
                  onChange={(next) => saveNotificationsPatch({ activityMentions: next })}
                />
              }
            />
            <SettingsRow
              icon={<Sparkles className="h-4.5 w-4.5" />}
              title="Product Updates"
              subtitle="New features and important updates"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.notifications.productUpdates}
                  ariaLabel="Toggle Product Updates"
                  testId="toggle-product-updates"
                  onChange={(next) => saveNotificationsPatch({ productUpdates: next })}
                />
              }
            />
          </CardGroup>
        </>
      )}

      {/* 3. PRIVACY & VISIBILITY */}
      {section === 'privacy' && (
        <>
          <SettingsBanner
            section="privacy"
            title="Your Privacy, Your Control"
            description="Manage your data, visibility, and sharing preferences."
          />

          <CardGroup>
            <SettingsRow
              icon={<UserCheck className="h-4.5 w-4.5" />}
              title="Profile Visibility"
              subtitle="Who can view your profile"
              valueText={visibilityLabel(bundle.privacy.profileVisibility)}
              onClick={() => setModal('profile-visibility')}
              testId="setting-profile-visibility"
            />
            <SettingsRow
              icon={<Activity className="h-4.5 w-4.5" />}
              title="Activity Visibility"
              subtitle="Who can see your habits and activity"
              valueText={
                bundle.privacy.activityVisibility === 'friends'
                  ? 'Friends'
                  : visibilityLabel(bundle.privacy.activityVisibility)
              }
              onClick={() => setModal('activity-visibility')}
              testId="setting-activity-visibility"
            />
            <SettingsRow
              icon={<Radio className="h-4.5 w-4.5" />}
              title="Online Status"
              subtitle="Show when you're online"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.privacy.showOnlineStatus}
                  ariaLabel="Toggle Online Status"
                  testId="toggle-online-status"
                  onChange={(next) => savePrivacyPatch({ showOnlineStatus: next })}
                />
              }
            />
            <SettingsRow
              icon={<CheckCheck className="h-4.5 w-4.5" />}
              title="Read Receipts"
              subtitle="Let others know you've read messages"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.privacy.readReceipts}
                  ariaLabel="Toggle Read Receipts"
                  testId="toggle-read-receipts"
                  onChange={(next) => savePrivacyPatch({ readReceipts: next })}
                />
              }
            />
            <SettingsRow
              icon={<Database className="h-4.5 w-4.5" />}
              title="Data Usage"
              subtitle="Control how your data is used"
              onClick={() => setModal('data-usage')}
              testId="setting-data-usage"
            />
            <SettingsRow
              icon={<Ban className="h-4.5 w-4.5" />}
              title="Blocked Users"
              subtitle="Manage your blocked list"
              valueText={
                bundle.privacy.blockedCount > 0 ? String(bundle.privacy.blockedCount) : undefined
              }
              onClick={openBlockedUsersModal}
              testId="setting-blocked-users"
            />
          </CardGroup>
        </>
      )}

      {/* 4. APPEARANCE */}
      {section === 'appearance' && (
        <>
          <SettingsBanner
            section="appearance"
            title="Make It Yours"
            description="Choose a look and feel that matches your style."
          />

          {/* 3-Card Segmented Theme Selector matching reference */}
          <div className="grid grid-cols-3 gap-2.5" data-testid="appearance-theme-selector">
            {(
              [
                { id: 'light', label: 'Light', icon: <Sun className="h-5 w-5" /> },
                { id: 'dark', label: 'Dark', icon: <Moon className="h-5 w-5" /> },
                { id: 'system', label: 'System', icon: <Laptop className="h-5 w-5" /> },
              ] as const
            ).map((opt) => {
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`theme-option-${opt.id}`}
                  onClick={() => handleAppearanceChange({ theme: opt.id }, `${opt.label} theme applied.`)}
                  className={`relative flex flex-col items-center justify-center gap-1.5 rounded-2xl border py-3.5 px-2 transition cursor-pointer ${
                    active
                      ? 'border-[var(--gr-accent,#174F4B)] bg-[#FAF7F0] dark:bg-[#1E2B2B] text-[#174F4B] dark:text-[#6EE7B7] shadow-xs ring-1 ring-[var(--gr-accent,#174F4B)]/30'
                      : 'border-[#E3DDD0] dark:border-[#273437] bg-[#FAF7F0]/80 dark:bg-[#172022] text-[#48565C] dark:text-[#A7B5B7] hover:bg-[#DCE7DF]/40'
                  }`}
                >
                  {opt.icon}
                  <span className="text-xs font-bold">{opt.label}</span>
                  {active && (
                    <span className="mt-0.5 h-1.5 w-6 rounded-full bg-[var(--gr-accent,#174F4B)]" />
                  )}
                </button>
              );
            })}
          </div>

          <CardGroup>
            {/* Accent Color Swatch Card */}
            <div className="px-4 py-3.5 sm:px-5 sm:py-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCE7DF]/65 dark:bg-[#1E2B2B] text-[#174F4B] dark:text-[#6EE7B7] border border-[#E3DDD0] dark:border-[#273437]">
                    <Palette className="h-4.5 w-4.5" />
                  </div>
                  <h3 className="text-[14px] sm:text-[15px] font-bold text-[#263746] dark:text-[#F2EEE6]">
                    Accent Color
                  </h3>
                </div>
                <span className="text-xs font-semibold text-[#48565C] dark:text-[#A7B5B7]">
                  {ACCENT_SWATCHES.find((s) => s.hex.toLowerCase() === accentColor.toLowerCase())?.name ||
                    'Deep Teal'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pl-12">
                {ACCENT_SWATCHES.map((swatch) => {
                  const selected = swatch.hex.toLowerCase() === accentColor.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      aria-label={`Select ${swatch.name} accent color`}
                      onClick={() => handleAppearanceChange({ accentColor: swatch.hex })}
                      className={`h-7 w-7 sm:h-8 sm:w-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                        selected ? 'ring-2 ring-offset-2 ring-[#263746] dark:ring-[#F2EEE6]' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    >
                      {selected && <Check className="h-3.5 w-3.5 text-white stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <SettingsRow
              icon={<AppWindow className="h-4.5 w-4.5" />}
              title="App Icon"
              valueText={appIcon === 'sage' ? 'Soft Sage' : appIcon === 'slate' ? 'Midnight' : 'Classic'}
              onClick={() => setModal('app-icon')}
              testId="setting-app-icon"
            />

            <SettingsRow
              icon={<Type className="h-4.5 w-4.5" />}
              title="Font Size"
              valueText={fontSizeLabel(fontSize)}
              onClick={() => setModal('font-size')}
              testId="setting-font-size"
            />

            <SettingsRow
              icon={<Sparkles className="h-4.5 w-4.5" />}
              title="Animations"
              subtitle="Smooth and elegant transitions"
              rightSlot={
                <SettingsSwitch
                  checked={animationsEnabled}
                  ariaLabel="Toggle Animations"
                  testId="toggle-animations"
                  onChange={(next) => handleAppearanceChange({ animationsEnabled: next })}
                />
              }
            />

            <SettingsRow
              icon={<EyeOff className="h-4.5 w-4.5" />}
              title="Reduce Motion"
              subtitle="A simpler, minimal experience"
              rightSlot={
                <SettingsSwitch
                  checked={reduceMotion}
                  ariaLabel="Toggle Reduce Motion"
                  testId="toggle-reduce-motion"
                  onChange={(next) => handleAppearanceChange({ reduceMotion: next })}
                />
              }
            />
          </CardGroup>
        </>
      )}

      {/* 5. APP PREFERENCES */}
      {section === 'preferences' && (
        <>
          <SettingsBanner
            section="preferences"
            title="Tailor Your Experience"
            description="Customise how GoReflexa works for you."
          />

          <CardGroup>
            <SettingsRow
              icon={<Globe className="h-4.5 w-4.5" />}
              title="Language"
              valueText={bundle.preferences.language}
              onClick={() => setModal('language')}
              testId="setting-language"
            />
            <SettingsRow
              icon={<ImageIcon className="h-4.5 w-4.5" />}
              title="Media Quality"
              valueText={mediaQualityLabel(bundle.preferences.mediaQuality)}
              onClick={() => setModal('media-quality')}
              testId="setting-media-quality"
            />
            <SettingsRow
              icon={<PlayCircle className="h-4.5 w-4.5" />}
              title="Auto-Play Videos"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.preferences.autoPlayVideos}
                  ariaLabel="Toggle Auto-Play Videos"
                  testId="toggle-autoplay-videos"
                  onChange={(next) => handleAppPrefChange({ autoPlayVideos: next })}
                />
              }
            />
            <SettingsRow
              icon={<Wifi className="h-4.5 w-4.5" />}
              title="Download Over Wi-Fi Only"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.preferences.downloadOverWifiOnly}
                  ariaLabel="Toggle Download Over Wi-Fi Only"
                  testId="toggle-wifi-only"
                  onChange={(next) => handleAppPrefChange({ downloadOverWifiOnly: next })}
                />
              }
            />
            <SettingsRow
              icon={<ExternalLink className="h-4.5 w-4.5" />}
              title="Open Links In App"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.preferences.openLinksInApp}
                  ariaLabel="Toggle Open Links In App"
                  testId="toggle-open-links-in-app"
                  onChange={(next) => handleAppPrefChange({ openLinksInApp: next })}
                />
              }
            />
            <SettingsRow
              icon={<Volume2 className="h-4.5 w-4.5" />}
              title="Sound & Haptics"
              subtitle="Sounds, vibration, and ringtones"
              onClick={() => setModal('sound-haptics')}
              testId="setting-sound-haptics"
            />
          </CardGroup>
        </>
      )}

      {/* 6. HABIT & FOCUS */}
      {section === 'habits' && (
        <>
          <SettingsBanner
            section="habits"
            title="Build Better Habits"
            description="Stay consistent, focused, and productive."
          />

          <CardGroup>
            <SettingsRow
              icon={<Bell className="h-4.5 w-4.5" />}
              title="Habit Reminders"
              subtitle="Get notified for your habits"
              rightSlot={
                <SettingsSwitch
                  checked={bundle.notifications.habitReminders}
                  ariaLabel="Toggle Habit Reminders in Habit & Focus"
                  testId="toggle-habit-focus-reminders"
                  onChange={(next) => saveNotificationsPatch({ habitReminders: next })}
                />
              }
            />
            <SettingsRow
              icon={<Target className="h-4.5 w-4.5" />}
              title="Focus Mode"
              subtitle="Block distractions and stay deep"
              valueText={bundle.preferences.focusModeEnabled ? 'On' : 'Off'}
              onClick={() => setModal('focus-mode')}
              testId="setting-focus-mode"
            />
            <SettingsRow
              icon={<Calendar className="h-4.5 w-4.5" />}
              title="Daily Schedule"
              subtitle="Manage your lifestyle schedule"
              onClick={() => router.push('/habits')}
              testId="setting-daily-schedule"
            />
            <SettingsRow
              icon={<Flame className="h-4.5 w-4.5" />}
              title="Streaks"
              subtitle={`Current streak: ${bundle.account.currentDayStreak}d • Track your consistency`}
              rightSlot={
                <SettingsSwitch
                  checked={bundle.preferences.streaksEnabled}
                  ariaLabel="Toggle Streak Tracking Display"
                  testId="toggle-streaks"
                  onChange={(next) => handleAppPrefChange({ streaksEnabled: next })}
                />
              }
            />
            <SettingsRow
              icon={<Award className="h-4.5 w-4.5" />}
              title="Honor Score"
              subtitle="View how your score is calculated"
              valueText={String(bundle.honorSummary.score)}
              onClick={() => setModal('honor-score')}
              testId="setting-honor-score"
            />
            <SettingsRow
              icon={<Clock className="h-4.5 w-4.5" />}
              title="Habit Notifications Time"
              subtitle={`Remind me ${bundle.notifications.habitReminderLeadMinutes || 10} minutes before`}
              onClick={() => setModal('reminder-time')}
              testId="setting-habit-notif-time"
            />
          </CardGroup>
        </>
      )}

      {/* 7. DATA & STORAGE */}
      {section === 'storage' && (
        <>
          <SettingsBanner
            section="storage"
            title="Manage Your Space"
            description="Control your storage, downloads, and app data."
          />

          <CardGroup>
            {/* Storage Used card with real measured horizontal progress bar */}
            <div className="px-4 py-4 sm:px-5 space-y-2.5" data-testid="storage-usage-card">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-[#263746] dark:text-[#F2EEE6]">Storage Used</span>
                <span className="text-xs sm:text-sm font-semibold text-[#48565C] dark:text-[#A7B5B7] tabular-nums">
                  {storageStats.quotaBytes > 0
                    ? `${formatBytes(storageStats.usedBytes)} / ${formatBytes(storageStats.quotaBytes)}`
                    : formatBytes(storageStats.usedBytes)}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#DCE7DF] dark:bg-[#1E2B2B] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--gr-accent,#174F4B)] transition-all duration-300"
                  style={{
                    width: `${
                      storageStats.quotaBytes > 0
                        ? Math.max(
                            4,
                            Math.min(100, (storageStats.usedBytes / storageStats.quotaBytes) * 100)
                          )
                        : 10
                    }%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-[#48565C] dark:text-[#A7B5B7]">
                Offline cache: {formatBytes(storageStats.cacheBytes)} • App storage:{' '}
                {formatBytes(storageStats.localStorageBytes)}
              </p>
            </div>

            <SettingsRow
              icon={<RefreshCw className="h-4.5 w-4.5" />}
              title="Clear Cache"
              subtitle="Free up temporary files"
              valueText={busyKey === 'clear-cache' ? 'Clearing...' : formatBytes(storageStats.cacheBytes)}
              onClick={handleClearCache}
              testId="setting-clear-cache"
            />

            <SettingsRow
              icon={<Download className="h-4.5 w-4.5" />}
              title="Manage Downloads"
              subtitle="Photos, videos, and saved items"
              onClick={() => setModal('downloads')}
              testId="setting-manage-downloads"
            />

            <SettingsRow
              icon={<HardDrive className="h-4.5 w-4.5" />}
              title="Media Auto-Delete"
              subtitle={
                bundle.preferences.mediaAutoDeleteDays > 0
                  ? `Delete old cached media after ${bundle.preferences.mediaAutoDeleteDays} days`
                  : 'Keep cached media until cleared manually'
              }
              rightSlot={
                <SettingsSwitch
                  checked={bundle.preferences.mediaAutoDeleteDays > 0}
                  ariaLabel="Toggle Media Auto-Delete"
                  testId="toggle-media-auto-delete"
                  onChange={(next) =>
                    handleAppPrefChange(
                      { mediaAutoDeleteDays: next ? 30 : 0 },
                      next
                        ? 'Media auto-delete set to 30 days.'
                        : 'Media auto-delete turned off.'
                    )
                  }
                />
              }
            />

            <SettingsRow
              icon={<FileDown className="h-4.5 w-4.5" />}
              title="Export My Data"
              subtitle="Download a copy of your data"
              valueText={busyKey === 'export' ? 'Preparing...' : undefined}
              onClick={handleExportData}
              testId="setting-export-data"
            />
          </CardGroup>
        </>
      )}

      {/* 8. HELP & SUPPORT */}
      {section === 'support' && (
        <>
          <SettingsBanner
            section="support"
            title="We're Here to Help"
            description="Find answers, get support, and share feedback."
          />

          <CardGroup>
            <SettingsRow
              icon={<HelpCircle className="h-4.5 w-4.5" />}
              title="FAQs"
              subtitle="Common questions and answers"
              onClick={() => router.push('/faq')}
              testId="setting-faqs"
            />
            <SettingsRow
              icon={<Headphones className="h-4.5 w-4.5" />}
              title="Contact Support"
              subtitle="Get help from our team"
              onClick={() => router.push('/contact')}
              testId="setting-contact-support"
            />
            <SettingsRow
              icon={<MessageSquarePlus className="h-4.5 w-4.5" />}
              title="Share Feedback"
              subtitle="Tell us what you think"
              onClick={() => {
                setSupportSubject('');
                setSupportMessage('');
                setModal('feedback');
              }}
              testId="setting-share-feedback"
            />
            <SettingsRow
              icon={<Bug className="h-4.5 w-4.5" />}
              title="Report a Problem"
              subtitle="Found an issue? Let us know"
              onClick={() => {
                setSupportSubject('');
                setSupportMessage('');
                setModal('report-problem');
              }}
              testId="setting-report-problem"
            />
            <SettingsRow
              icon={<Info className="h-4.5 w-4.5" />}
              title="About GoReflexa"
              subtitle="App version, terms, and policies"
              onClick={() => setModal('about')}
              testId="setting-about"
            />
          </CardGroup>
        </>
      )}

      {/* INTERACTIVE DIALOGS & SHEETS */}
      {modal === 'password' && (
        <ModalFrame title="Change Password" onClose={() => setModal(null)}>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (newPassword !== confirmPassword) {
                showFeedback('error', 'New passwords do not match.');
                return;
              }
              setBusyKey('pwd');
              try {
                await authService.changePassword({ currentPassword, newPassword });
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
                setModal(null);
                showFeedback('success', 'Password updated and other sessions signed out.');
              } catch (err: any) {
                showFeedback(
                  'error',
                  err?.response?.data?.message || 'Unable to update password.'
                );
              } finally {
                setBusyKey(null);
              }
            }}
          >
            <div>
              <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                Current Password
              </label>
              <PasswordInput
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                New Password
              </label>
              <PasswordInput
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                Confirm New Password
              </label>
              <PasswordInput
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
              />
            </div>
            <button
              type="submit"
              disabled={busyKey === 'pwd'}
              className="w-full rounded-2xl bg-[var(--gr-accent,#174F4B)] py-2.5 text-sm font-bold text-white cursor-pointer disabled:opacity-60"
            >
              {busyKey === 'pwd' ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </ModalFrame>
      )}

      {modal === 'devices' && (
        <ModalFrame title="Login Devices & Sessions" onClose={() => setModal(null)}>
          <div className="space-y-3">
            {bundle.security.devices.length === 0 ? (
              <p className="text-xs text-[#48565C] dark:text-[#A7B5B7]">
                This current browser/app session is active. No secondary push devices are registered.
              </p>
            ) : (
              bundle.security.devices.map((d) => (
                <div
                  key={d.id}
                  className="rounded-2xl border border-[#E3DDD0] dark:border-[#273437] bg-[#F5F0E6] dark:bg-[#131B1D] p-3 text-xs"
                >
                  <div className="flex items-center justify-between font-bold text-[#263746] dark:text-[#F2EEE6]">
                    <span className="uppercase">{d.platform}</span>
                    <span className="text-[#174F4B] dark:text-[#6EE7B7]">
                      {new Date(d.lastSeenAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-1 text-[#48565C] dark:text-[#A7B5B7] line-clamp-1">{d.userAgent}</p>
                </div>
              ))
            )}
            <button
              type="button"
              disabled={busyKey === 'logout-all'}
              onClick={async () => {
                setBusyKey('logout-all');
                try {
                  await authService.logoutAllSessions();
                  setModal(null);
                  onLogout();
                } catch {
                  showFeedback('error', 'Failed to sign out all devices.');
                } finally {
                  setBusyKey(null);
                }
              }}
              className="w-full rounded-2xl bg-[#B93844] py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              {busyKey === 'logout-all' ? 'Signing Out...' : 'Sign Out From All Devices'}
            </button>
          </div>
        </ModalFrame>
      )}

      {modal === 'recovery' && (
        <ModalFrame title="Email & Recovery Details" onClose={() => setModal(null)}>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusyKey('recovery');
              try {
                await profileService.updatePreferences({ recoveryEmail, phone });
                setBundle((p) =>
                  p ? { ...p, account: { ...p.account, recoveryEmail, phone } } : p
                );
                setModal(null);
                showFeedback('success', 'Recovery contact details updated.');
              } catch {
                showFeedback('error', 'Could not update recovery details.');
              } finally {
                setBusyKey(null);
              }
            }}
          >
            <div className="rounded-xl bg-[#DCE7DF]/50 dark:bg-[#1E2B2B] p-3 text-xs">
              <span className="font-bold text-[#263746] dark:text-[#F2EEE6]">Primary Email: </span>
              <span className="text-[#48565C] dark:text-[#A7B5B7]">{bundle.account.email}</span>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                Recovery Email
              </label>
              <input
                type="email"
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="backup@example.com"
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                Recovery Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
              />
            </div>
            <button
              type="submit"
              disabled={busyKey === 'recovery'}
              className="w-full rounded-2xl bg-[var(--gr-accent,#174F4B)] py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              {busyKey === 'recovery' ? 'Saving...' : 'Save Recovery Details'}
            </button>
          </form>
        </ModalFrame>
      )}

      {modal === 'status' && (
        <ModalFrame title="Account Status & Standing" onClose={() => setModal(null)}>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F5F0E6] dark:bg-[#131B1D] border border-[#E3DDD0] dark:border-[#273437]">
              <span className="font-bold text-[#263746] dark:text-[#F2EEE6]">Email Verification</span>
              <span className="font-bold text-[#174F4B] dark:text-[#6EE7B7]">
                {bundle.account.isEmailVerified ? 'Verified' : 'Pending'}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F5F0E6] dark:bg-[#131B1D] border border-[#E3DDD0] dark:border-[#273437]">
              <span className="font-bold text-[#263746] dark:text-[#F2EEE6]">Account Standing</span>
              <span className="font-bold text-[#174F4B] dark:text-[#6EE7B7] capitalize">
                {bundle.account.accountStatus}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F5F0E6] dark:bg-[#131B1D] border border-[#E3DDD0] dark:border-[#273437]">
              <span className="font-bold text-[#263746] dark:text-[#F2EEE6]">Membership</span>
              <span className="font-bold text-[#263746] dark:text-[#F2EEE6] capitalize">
                {bundle.account.subscriptionStatus}
              </span>
            </div>
          </div>
        </ModalFrame>
      )}

      {modal === 'delete-account' && (
        <ModalFrame title="Delete Account Permanently" onClose={() => setModal(null)}>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusyKey('delete-acc');
              try {
                await profileService.deleteAccount(deletePassword, deleteConfirmText);
                setModal(null);
                onLogout();
              } catch (err: any) {
                showFeedback(
                  'error',
                  err?.response?.data?.message || 'Verification failed. Account was not deleted.'
                );
              } finally {
                setBusyKey(null);
              }
            }}
          >
            <div className="rounded-2xl bg-[#B93844]/10 border border-[#B93844]/25 p-3 text-xs text-[#B93844] flex gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                This permanently deactivates and anonymizes your GoReflexa account and signs out all sessions. This cannot be undone.
              </span>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                Enter your password
              </label>
              <PasswordInput
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                Type DELETE to confirm
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                required
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
              />
            </div>
            <button
              type="submit"
              disabled={busyKey === 'delete-acc' || deleteConfirmText !== 'DELETE'}
              className="w-full rounded-2xl bg-[#B93844] py-2.5 text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              {busyKey === 'delete-acc' ? 'Deleting...' : 'Permanently Delete Account'}
            </button>
          </form>
        </ModalFrame>
      )}

      {modal === 'profile-visibility' && (
        <ModalFrame title="Profile Visibility" onClose={() => setModal(null)}>
          <div className="space-y-2">
            {(
              [
                { id: 'everyone', label: 'Everyone', desc: 'Visible across GoReflexa search & circle' },
                { id: 'friends', label: 'Friends Only', desc: 'Only accepted friends can view your full profile' },
                { id: 'private', label: 'Private', desc: 'Hidden from other users except your username' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={async () => {
                  await savePrivacyPatch({ profileVisibility: opt.id }, `Profile visibility set to ${opt.label}.`);
                  setModal(null);
                }}
                className={`w-full text-left rounded-2xl border p-3.5 transition cursor-pointer ${
                  bundle.privacy.profileVisibility === opt.id
                    ? 'border-[var(--gr-accent,#174F4B)] bg-[#DCE7DF]/60 dark:bg-[#1E2E2E]'
                    : 'border-[#E3DDD0] dark:border-[#273437]'
                }`}
              >
                <div className="flex items-center justify-between text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">
                  <span>{opt.label}</span>
                  {bundle.privacy.profileVisibility === opt.id && <Check className="h-4 w-4 text-[#174F4B]" />}
                </div>
                <p className="text-xs text-[#48565C] dark:text-[#A7B5B7] mt-0.5">{opt.desc}</p>
              </button>
            ))}
          </div>
        </ModalFrame>
      )}

      {modal === 'activity-visibility' && (
        <ModalFrame title="Activity Visibility" onClose={() => setModal(null)}>
          <div className="space-y-2">
            {(
              [
                { id: 'everyone', label: 'Everyone', desc: 'All GoReflexa members can view habit highlights' },
                { id: 'friends', label: 'Friends', desc: 'Only accepted friends can view your habits & activity' },
                { id: 'private', label: 'Private', desc: 'Keep your habits and streak activity private' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={async () => {
                  await savePrivacyPatch({ activityVisibility: opt.id }, `Activity visibility set to ${opt.label}.`);
                  setModal(null);
                }}
                className={`w-full text-left rounded-2xl border p-3.5 transition cursor-pointer ${
                  bundle.privacy.activityVisibility === opt.id
                    ? 'border-[var(--gr-accent,#174F4B)] bg-[#DCE7DF]/60 dark:bg-[#1E2E2E]'
                    : 'border-[#E3DDD0] dark:border-[#273437]'
                }`}
              >
                <div className="flex items-center justify-between text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">
                  <span>{opt.label}</span>
                  {bundle.privacy.activityVisibility === opt.id && <Check className="h-4 w-4 text-[#174F4B]" />}
                </div>
                <p className="text-xs text-[#48565C] dark:text-[#A7B5B7] mt-0.5">{opt.desc}</p>
              </button>
            ))}
          </div>
        </ModalFrame>
      )}

      {modal === 'data-usage' && (
        <ModalFrame title="Data Usage Preferences" onClose={() => setModal(null)}>
          <div className="divide-y divide-[#EDE6D9] dark:divide-[#273437]">
            <div className="py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">Usage Analytics</p>
                <p className="text-xs text-[#48565C] dark:text-[#A7B5B7]">Improve performance & reliability</p>
              </div>
              <SettingsSwitch
                checked={bundle.privacy.dataUsageConsent.analytics}
                ariaLabel="Toggle Usage Analytics"
                onChange={(next) =>
                  savePrivacyPatch({
                    dataUsageConsent: { ...bundle.privacy.dataUsageConsent, analytics: next },
                  })
                }
              />
            </div>
            <div className="py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">Personalized Suggestions</p>
                <p className="text-xs text-[#48565C] dark:text-[#A7B5B7]">Habit & AI Coach recommendations</p>
              </div>
              <SettingsSwitch
                checked={bundle.privacy.dataUsageConsent.personalizedSuggestions}
                ariaLabel="Toggle Personalized Suggestions"
                onChange={(next) =>
                  savePrivacyPatch({
                    dataUsageConsent: {
                      ...bundle.privacy.dataUsageConsent,
                      personalizedSuggestions: next,
                    },
                  })
                }
              />
            </div>
            <div className="py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">Crash Diagnostics</p>
                <p className="text-xs text-[#48565C] dark:text-[#A7B5B7]">Automatic error reports</p>
              </div>
              <SettingsSwitch
                checked={bundle.privacy.dataUsageConsent.crashDiagnostics}
                ariaLabel="Toggle Crash Diagnostics"
                onChange={(next) =>
                  savePrivacyPatch({
                    dataUsageConsent: { ...bundle.privacy.dataUsageConsent, crashDiagnostics: next },
                  })
                }
              />
            </div>
          </div>
        </ModalFrame>
      )}

      {modal === 'blocked' && (
        <ModalFrame title="Blocked Users" onClose={() => setModal(null)}>
          {loadingBlocked ? (
            <p className="text-xs text-[#48565C]">Loading blocked accounts...</p>
          ) : blockedUsers.length === 0 ? (
            <p className="text-xs text-[#48565C] dark:text-[#A7B5B7]">
              You haven&apos;t blocked any users.
            </p>
          ) : (
            <div className="space-y-2.5">
              {blockedUsers.map((bu) => (
                <div
                  key={bu._id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#E3DDD0] dark:border-[#273437] p-3"
                >
                  <div>
                    <p className="text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">{bu.name}</p>
                    <p className="text-xs text-[#48565C] dark:text-[#A7B5B7]">@{bu.username}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUnblockUser(bu._id)}
                    className="rounded-xl bg-[#DCE7DF] px-3 py-1.5 text-xs font-bold text-[#174F4B] cursor-pointer"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          )}
        </ModalFrame>
      )}

      {modal === 'app-icon' && (
        <ModalFrame title="Choose App Icon Style" onClose={() => setModal(null)}>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { id: 'classic', label: 'Classic Teal', bg: '#174F4B' },
              { id: 'sage', label: 'Soft Sage', bg: '#2B6E68' },
              { id: 'slate', label: 'Midnight', bg: '#263746' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={async () => {
                  await handleAppearanceChange({ appIcon: item.id }, `App icon set to ${item.label}.`);
                  setModal(null);
                }}
                className={`rounded-2xl border p-3 flex flex-col items-center gap-2 cursor-pointer ${
                  appIcon === item.id ? 'border-[var(--gr-accent,#174F4B)] bg-[#DCE7DF]/50' : 'border-[#E3DDD0]'
                }`}
              >
                <div
                  className="h-11 w-11 rounded-2xl flex items-center justify-center text-white font-extrabold text-lg"
                  style={{ backgroundColor: item.bg }}
                >
                  G
                </div>
                <span className="text-xs font-bold text-[#263746] dark:text-[#F2EEE6]">{item.label}</span>
              </button>
            ))}
          </div>
        </ModalFrame>
      )}

      {modal === 'font-size' && (
        <ModalFrame title="Text & Font Size" onClose={() => setModal(null)}>
          <div className="space-y-2">
            {(['small', 'medium', 'large'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={async () => {
                  await handleAppearanceChange({ fontSize: sz }, `Font size set to ${fontSizeLabel(sz)}.`);
                  setModal(null);
                }}
                className={`w-full flex items-center justify-between rounded-2xl border p-3.5 cursor-pointer ${
                  fontSize === sz ? 'border-[var(--gr-accent,#174F4B)] bg-[#DCE7DF]/50 dark:bg-[#1E2E2E]' : 'border-[#E3DDD0]'
                }`}
              >
                <span className="text-sm font-bold text-[#263746] dark:text-[#F2EEE6] capitalize">
                  {sz}
                </span>
                {fontSize === sz && <Check className="h-4 w-4 text-[#174F4B]" />}
              </button>
            ))}
          </div>
        </ModalFrame>
      )}

      {modal === 'language' && (
        <ModalFrame title="Application Language" onClose={() => setModal(null)}>
          <div className="space-y-2">
            {['English', 'English (India)', 'Hindi'].map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={async () => {
                  await handleAppPrefChange({ language: lang }, `Language set to ${lang}.`);
                  setModal(null);
                }}
                className={`w-full flex items-center justify-between rounded-2xl border p-3.5 cursor-pointer ${
                  bundle.preferences.language === lang ? 'border-[var(--gr-accent,#174F4B)] bg-[#DCE7DF]/50 dark:bg-[#1E2E2E]' : 'border-[#E3DDD0]'
                }`}
              >
                <span className="text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">{lang}</span>
                {bundle.preferences.language === lang && <Check className="h-4 w-4 text-[#174F4B]" />}
              </button>
            ))}
          </div>
        </ModalFrame>
      )}

      {modal === 'media-quality' && (
        <ModalFrame title="Media Quality" onClose={() => setModal(null)}>
          <div className="space-y-2">
            {(
              [
                { id: 'high', label: 'High (Auto)', desc: 'Best clarity on Wi-Fi and fast connections' },
                { id: 'standard', label: 'Standard', desc: 'Balanced speed and data consumption' },
                { id: 'data_saver', label: 'Data Saver', desc: 'Optimized smaller media payloads' },
              ] as const
            ).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={async () => {
                  await handleAppPrefChange({ mediaQuality: q.id }, `Media quality set to ${q.label}.`);
                  setModal(null);
                }}
                className={`w-full text-left rounded-2xl border p-3.5 cursor-pointer ${
                  bundle.preferences.mediaQuality === q.id
                    ? 'border-[var(--gr-accent,#174F4B)] bg-[#DCE7DF]/50 dark:bg-[#1E2E2E]'
                    : 'border-[#E3DDD0]'
                }`}
              >
                <div className="flex items-center justify-between text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">
                  <span>{q.label}</span>
                  {bundle.preferences.mediaQuality === q.id && <Check className="h-4 w-4 text-[#174F4B]" />}
                </div>
                <p className="text-xs text-[#48565C] dark:text-[#A7B5B7] mt-0.5">{q.desc}</p>
              </button>
            ))}
          </div>
        </ModalFrame>
      )}

      {modal === 'sound-haptics' && (
        <ModalFrame title="Sound & Haptics" onClose={() => setModal(null)}>
          <div className="space-y-3">
            <div className="flex items-center justify-between py-2">
              <span className="text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">In-App Sounds</span>
              <SettingsSwitch
                checked={bundle.notifications.sound}
                ariaLabel="Toggle In-App Sounds"
                onChange={(next) => saveNotificationsPatch({ sound: next })}
              />
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">Haptic Feedback & Vibration</span>
              <SettingsSwitch
                checked={bundle.preferences.hapticsEnabled}
                ariaLabel="Toggle Haptics"
                onChange={(next) => handleAppPrefChange({ hapticsEnabled: next })}
              />
            </div>
            <Link
              href="/settings/ringtones"
              className="flex items-center justify-between rounded-2xl border border-[#E3DDD0] dark:border-[#273437] p-3.5 text-sm font-bold text-[#174F4B] dark:text-[#6EE7B7]"
            >
              <span className="flex items-center gap-2">
                <BellRing className="h-4 w-4" />
                <span>Call Ringtones &amp; Alarm Tones</span>
              </span>
              <span>Open &rarr;</span>
            </Link>
          </div>
        </ModalFrame>
      )}

      {modal === 'focus-mode' && (
        <ModalFrame title="Focus Mode & Quiet Hours" onClose={() => setModal(null)}>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">Enable Focus Mode</p>
                <p className="text-xs text-[#48565C] dark:text-[#A7B5B7]">Minimize non-essential interruptions</p>
              </div>
              <SettingsSwitch
                checked={bundle.preferences.focusModeEnabled}
                ariaLabel="Toggle Focus Mode"
                onChange={(next) => handleAppPrefChange({ focusModeEnabled: next })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                  Quiet Start
                </label>
                <input
                  type="time"
                  value={quietStart}
                  onChange={(e) => setQuietStart(e.target.value)}
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                  Quiet End
                </label>
                <input
                  type="time"
                  value={quietEnd}
                  onChange={(e) => setQuietEnd(e.target.value)}
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await savePreferencesPatch(
                  {
                    companionSettings: {
                      enabled: bundle.companion.enabled,
                      quietHoursStart: quietStart,
                      quietHoursEnd: quietEnd,
                    },
                  },
                  'Focus quiet hours saved.'
                );
                setModal(null);
              }}
              className="w-full rounded-2xl bg-[var(--gr-accent,#174F4B)] py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              Save Focus Schedule
            </button>
          </div>
        </ModalFrame>
      )}

      {modal === 'honor-score' && (
        <ModalFrame title="Honor Score Breakdown" onClose={() => setModal(null)}>
          <div className="space-y-3 text-xs">
            <div className="rounded-2xl bg-[#DCE7DF]/60 dark:bg-[#1E2E2E] p-4 flex items-center justify-between">
              <div>
                <span className="text-[#48565C] dark:text-[#A7B5B7] font-semibold">Current Honor Score</span>
                <p className="text-2xl font-extrabold text-[#174F4B] dark:text-[#6EE7B7]">
                  {bundle.honorSummary.score}
                </p>
              </div>
              <Award className="h-9 w-9 text-[#174F4B] dark:text-[#6EE7B7]" />
            </div>
            <p className="text-[#48565C] dark:text-[#A7B5B7] leading-relaxed">
              Every verified habit proof earns <strong>+10 Honor Points</strong>. A Daily Streak increases only after completing <strong>all</strong> scheduled habits for the day in Asia/Kolkata.
            </p>
            <div className="space-y-1.5">
              {bundle.honorSummary.recentEvents.slice(0, 4).map((ev, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-xl border border-[#E3DDD0] dark:border-[#273437] p-2.5"
                >
                  <span className="font-semibold text-[#263746] dark:text-[#F2EEE6]">{ev.description}</span>
                  {ev.badgeText && <span className="font-bold text-[#174F4B]">{ev.badgeText}</span>}
                </div>
              ))}
            </div>
          </div>
        </ModalFrame>
      )}

      {modal === 'reminder-time' && (
        <ModalFrame title="Habit Reminder Timing" onClose={() => setModal(null)}>
          <div className="space-y-2">
            {[
              { mins: 10, label: '10 minutes before (+ 1h smart check)' },
              { mins: 30, label: '30 minutes before' },
              { mins: 60, label: '1 hour before' },
            ].map((opt) => (
              <button
                key={opt.mins}
                type="button"
                onClick={async () => {
                  await saveNotificationsPatch(
                    { habitReminderLeadMinutes: opt.mins },
                    `Habit notification timing set to ${opt.mins} minutes before.`
                  );
                  setModal(null);
                }}
                className={`w-full flex items-center justify-between rounded-2xl border p-3.5 cursor-pointer ${
                  bundle.notifications.habitReminderLeadMinutes === opt.mins
                    ? 'border-[var(--gr-accent,#174F4B)] bg-[#DCE7DF]/50 dark:bg-[#1E2E2E]'
                    : 'border-[#E3DDD0]'
                }`}
              >
                <span className="text-sm font-bold text-[#263746] dark:text-[#F2EEE6]">{opt.label}</span>
                {bundle.notifications.habitReminderLeadMinutes === opt.mins && (
                  <Check className="h-4 w-4 text-[#174F4B]" />
                )}
              </button>
            ))}
          </div>
        </ModalFrame>
      )}

      {modal === 'downloads' && (
        <ModalFrame title="Manage Downloads & Saved Media" onClose={() => setModal(null)}>
          <div className="space-y-3 text-xs">
            <div className="rounded-2xl border border-[#E3DDD0] dark:border-[#273437] p-3.5 flex items-center justify-between">
              <span className="font-bold text-[#263746] dark:text-[#F2EEE6]">Cached Assets</span>
              <span className="font-semibold text-[#48565C] dark:text-[#A7B5B7]">
                {formatBytes(storageStats.cacheBytes)}
              </span>
            </div>
            <Link
              href="/settings/saved-posts"
              className="flex items-center justify-between rounded-2xl border border-[#E3DDD0] dark:border-[#273437] p-3.5 text-sm font-bold text-[#174F4B] dark:text-[#6EE7B7]"
            >
              <span className="flex items-center gap-2">
                <Bookmark className="h-4 w-4" />
                <span>View Saved Posts &amp; Media</span>
              </span>
              <span>Open &rarr;</span>
            </Link>
          </div>
        </ModalFrame>
      )}

      {(modal === 'feedback' || modal === 'report-problem') && (
        <ModalFrame
          title={modal === 'feedback' ? 'Share Feedback' : 'Report a Problem'}
          onClose={() => setModal(null)}
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmitSupportForm(modal === 'feedback' ? 'feedback' : 'bug');
            }}
          >
            <div>
              <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                Subject
              </label>
              <input
                type="text"
                value={supportSubject}
                onChange={(e) => setSupportSubject(e.target.value)}
                required
                placeholder={
                  modal === 'feedback' ? 'Feature suggestion or experience' : 'Describe the issue briefly'
                }
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263746] dark:text-[#F2EEE6] mb-1">
                Details
              </label>
              <textarea
                rows={4}
                value={supportMessage}
                onChange={(e) => setSupportMessage(e.target.value)}
                required
                placeholder="Share steps or feedback for the GoReflexa team..."
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-sm text-[#263746]"
              />
            </div>
            <button
              type="submit"
              disabled={busyKey === 'support-submit'}
              className="w-full rounded-2xl bg-[var(--gr-accent,#174F4B)] py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              {busyKey === 'support-submit' ? 'Sending...' : 'Submit'}
            </button>
          </form>
        </ModalFrame>
      )}

      {modal === 'about' && (
        <ModalFrame title="About GoReflexa" onClose={() => setModal(null)}>
          <div className="space-y-3 text-xs">
            <div className="rounded-2xl border border-[#E3DDD0] dark:border-[#273437] p-3.5 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#48565C] dark:text-[#A7B5B7]">App Version</span>
                <span className="font-bold text-[#263746] dark:text-[#F2EEE6]">
                  v{nativeAppMeta?.version || CLIENT_APP_VERSION}
                  {nativeAppMeta?.code ? ` (${nativeAppMeta.code})` : ''}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#48565C] dark:text-[#A7B5B7]">Web Build</span>
                <span className="font-mono text-[#263746] dark:text-[#F2EEE6]">{CLIENT_BUILD_ID}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/terms" className="rounded-xl border border-[#E3DDD0] p-2.5 text-center font-bold text-[#263746] dark:text-[#F2EEE6]">
                Terms &amp; Conditions
              </Link>
              <Link href="/privacy" className="rounded-xl border border-[#E3DDD0] p-2.5 text-center font-bold text-[#263746] dark:text-[#F2EEE6]">
                Privacy Policy
              </Link>
              <Link href="/refund-policy" className="rounded-xl border border-[#E3DDD0] p-2.5 text-center font-bold text-[#263746] dark:text-[#F2EEE6]">
                Refund Policy
              </Link>
              <Link href="/about" className="rounded-xl border border-[#E3DDD0] p-2.5 text-center font-bold text-[#263746] dark:text-[#F2EEE6]">
                About Us
              </Link>
            </div>
          </div>
        </ModalFrame>
      )}
    </div>
  );
};
