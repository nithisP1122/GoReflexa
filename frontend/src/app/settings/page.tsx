'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import { authService } from '../../services/authService';
import { profileService } from '../../services/profileService';
import { notificationService } from '../../services/notificationService';
import { NotificationSettings } from '../../types';
import { PasswordInput } from '../../components/common/PasswordInput';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useTheme } from '../../context/ThemeContext';
import { COMPANION_AVATARS, getCompanionAvatar } from '../../utils/companionUtils';
import { paymentService, SubscriptionStatus, PaymentHistoryItem } from '../../services/paymentService';
import { isSubscriptionBypassedUser } from '../../utils/roleUtils';
import { Lock, KeyRound, Palette, CheckCircle2, Sparkles, Moon, Sun, Laptop, Heart, BellRing, Save, Bell, ShieldCheck, AlertCircle, Bookmark, ChevronRight, ArrowLeft, Settings as SettingsIcon, CreditCard, Calendar, Receipt, MessageSquare, Phone, Video, Volume2, EyeOff } from 'lucide-react';
import {
  isNativeNotificationSupported,
  isNativePushSupported,
  requestNativeNotificationPermissions,
  getDetailedNativePermissionStatus,
  openDeviceNotificationSettings,
  NativePermissionStatus,
} from '../../utils/nativeNotifications';
import { AndroidAlarmReadinessCard } from '../../components/AndroidAlarmReadinessCard';
import {
  isPushSupported,
  getNotificationPermission,
  subscribeToPush,
  unsubscribeFromPush,
  isIosSafariNotStandalone,
  getDetailedPushStatus,
  DetailedPushStatus,
} from '../../utils/pushManager';

export default function SettingsPage() {
  const { user, isAuthenticated, isLoading, updateUserLocal, refreshUser } = useAuth();
  const { theme, resolvedTheme } = useTheme();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<
    null | 'messages' | 'notifications' | 'appearance' | 'companion' | 'password'
  >(null);

  // Companion settings state
  const [avatarPreference, setAvatarPreference] = useState<'girl' | 'boy'>('girl');
  const [companionEnabled, setCompanionEnabled] = useState<boolean>(true);
  const [isSavingCompanion, setIsSavingCompanion] = useState(false);
  const [companionMsg, setCompanionMsg] = useState<string | null>(null);

  // Notification settings state
  const [nativePerm, setNativePerm] = useState<NativePermissionStatus | null>(null);
  const [webPushPerm, setWebPushPerm] = useState<string>('default');
  const [pushStatus, setPushStatus] = useState<DetailedPushStatus | null>(null);
  const [deliveryVerified, setDeliveryVerified] = useState(false);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [showIosPwaHint, setShowIosPwaHint] = useState(false);

  // Integrated Messages settings state (migrated from standalone Messages settings modal)
  const [messagePrefs, setMessagePrefs] = useState<NotificationSettings>({
    messages: true,
    voiceCalls: true,
    videoCalls: true,
    sound: true,
    messagePreview: true,
    mutedConversations: [],
  });
  const [messagePrefsLoading, setMessagePrefsLoading] = useState(false);
  const [messagePrefsSaving, setMessagePrefsSaving] = useState(false);
  const [messagePrefsFeedback, setMessagePrefsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadMessagePreferences = async () => {
    try {
      setMessagePrefsLoading(true);
      const saved = await notificationService.getSettings();
      if (saved) {
        setMessagePrefs(saved);
      }
    } catch (err) {
      console.warn('Failed to load message preferences:', err);
    } finally {
      setMessagePrefsLoading(false);
    }
  };

  const handleSaveMessagePreferences = async () => {
    try {
      setMessagePrefsSaving(true);
      setMessagePrefsFeedback(null);
      const updated = await notificationService.updateSettings({
        messages: messagePrefs.messages,
        voiceCalls: messagePrefs.voiceCalls,
        videoCalls: messagePrefs.videoCalls,
        sound: messagePrefs.sound,
        messagePreview: messagePrefs.messagePreview,
      });
      if (updated) {
        setMessagePrefs(updated);
      }
      setMessagePrefsFeedback({ type: 'success', text: 'Messages settings saved successfully.' });
      setTimeout(() => setMessagePrefsFeedback(null), 3500);
    } catch (err: any) {
      setMessagePrefsFeedback({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to save Messages settings.',
      });
    } finally {
      setMessagePrefsSaving(false);
    }
  };

  const refreshNotificationStatus = async (
    verifiedOverride?: boolean,
    knownEndpoint?: string
  ) => {
    if (typeof window === 'undefined') return;
    setShowIosPwaHint(isIosSafariNotStandalone());
    const isVerified = verifiedOverride !== undefined ? verifiedOverride : deliveryVerified;
    if (isNativeNotificationSupported() || isNativePushSupported()) {
      const status = await getDetailedNativePermissionStatus();
      setNativePerm(status);
    } else {
      setWebPushPerm(getNotificationPermission());
      const detailed = await getDetailedPushStatus(isVerified, knownEndpoint);
      setPushStatus(detailed);
    }
  };

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      refreshNotificationStatus();
      loadMessagePreferences();
    }
    const handleFocus = () => {
      if (isAuthenticated) refreshNotificationStatus();
    };
    const handleNativePermChanged = () => {
      if (isAuthenticated) refreshNotificationStatus();
    };
    window.addEventListener('focus', handleFocus);
    window.addEventListener('goreflexa_native_notif_permission_changed', handleNativePermChanged);
    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('goreflexa_native_notif_permission_changed', handleNativePermChanged);
    };
  }, [isAuthenticated, isLoading]);

  const handleEnableNotifications = async () => {
    setNotifLoading(true);
    setNotifFeedback(null);
    setDeliveryVerified(false);
    try {
      if (isNativeNotificationSupported() || isNativePushSupported()) {
        const granted = await requestNativeNotificationPermissions();
        await refreshNotificationStatus(false);
        if (granted) {
          setNotifFeedback('Native notifications enabled successfully!');
        } else {
          setNotifFeedback('Notification permission not granted.');
        }
      } else {
        const res = await subscribeToPush();
        await refreshNotificationStatus(false, res.endpoint);
        setNotifFeedback(res.message);
      }
    } catch (e: any) {
      setNotifFeedback(e?.message || 'Failed to update notification setting');
    } finally {
      setNotifLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      if (user.avatarPreference === 'boy' || user.avatarPreference === 'girl') {
        setAvatarPreference(user.avatarPreference);
      } else {
        const cached = typeof window !== 'undefined' ? localStorage.getItem('goreflexa_avatar_preference') : null;
        if (cached === 'boy' || cached === 'girl') {
          setAvatarPreference(cached);
        } else {
          setAvatarPreference('girl');
        }
      }
      setCompanionEnabled(user.companionSettings?.enabled ?? true);
    }
  }, [user]);

  const handleSaveCompanion = async () => {
    try {
      setIsSavingCompanion(true);
      setCompanionMsg(null);
      await profileService.updateProfile({
        avatarPreference,
        companionSettings: {
          enabled: companionEnabled,
        },
      });
      updateUserLocal({
        avatarPreference,
        companionSettings: {
          enabled: companionEnabled,
        },
      });
      await refreshUser();
      setCompanionMsg('Companion settings updated successfully.');
      setTimeout(() => setCompanionMsg(null), 4000);
    } catch (err: any) {
      console.error('Failed to update companion settings', err);
    } finally {
      setIsSavingCompanion(false);
    }
  };

  // Change Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    if (newPassword !== confirmPassword) {
      setErrorMsg('New passwords do not match');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters');
      return;
    }

    try {
      setIsUpdating(true);
      const res = await authService.changePassword({ currentPassword, newPassword });
      if (res.success) {
        setSuccessMsg('Your password has been changed successfully!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setErrorMsg(res.message || 'Failed to update password');
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Current password incorrect or update failed');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white selection:bg-[#A63D46] selection:text-white text-white flex flex-col font-sans transition-colors duration-150">
      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8 max-w-4xl mx-auto w-full space-y-5">
          {activeSection === null ? (
            <>
              <div className="border-b border-[#2C2D31] pb-4">
                <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-white">
                  Settings
                </h1>
                <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
                  Tap any category below to view and manage its full settings.
                </p>
              </div>

              {/* Clean Click-to-View-Details Settings Menu */}
              <div
                data-testid="settings-menu-list"
                className="rounded-3xl border border-[#2C2D31] bg-[#141416] divide-y divide-[#2C2D31] overflow-hidden shadow-xs"
              >
                {/* 1. Message & Call Notifications */}
                <button
                  type="button"
                  data-testid="settings-row-messages"
                  onClick={() => setActiveSection('messages')}
                  className="w-full text-left px-4 sm:px-6 py-4 flex items-center justify-between gap-3 hover:bg-[#1A1A1D] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B0B0C] text-[#A63D46] border border-[#2C2D31] shrink-0">
                      <MessageSquare className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        Message &amp; Call Notifications
                      </h3>
                      <p className="text-xs text-[#8A8D93] truncate">
                        Message alerts, voice &amp; video calls, sounds, and lock-screen previews
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#0B0B0C] text-[#C8CACF] border border-[#2C2D31]">
                      {messagePrefs.messages ? 'On' : 'Off'}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#8A8D93]" />
                  </div>
                </button>

                {/* 2. Notifications & Reminders */}
                <button
                  type="button"
                  data-testid="settings-row-notifications"
                  onClick={() => setActiveSection('notifications')}
                  className="w-full text-left px-4 sm:px-6 py-4 flex items-center justify-between gap-3 hover:bg-[#1A1A1D] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B0B0C] text-[#A63D46] border border-[#2C2D31] shrink-0">
                      <Bell className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        Notifications &amp; Reminders
                      </h3>
                      <p className="text-xs text-[#8A8D93] truncate">
                        Device permission, habit alarms, and proof reminders
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        nativePerm?.isGranted ||
                        pushStatus?.state === 'device_subscribed' ||
                        pushStatus?.state === 'delivery_verified'
                          ? 'bg-[#A63D46]/20 text-[#E5A3A9] border-[#A63D46]/40'
                          : 'bg-[#0B0B0C] text-[#8A8D93] border-[#2C2D31]'
                      }`}
                    >
                      {nativePerm?.isGranted ||
                      pushStatus?.state === 'device_subscribed' ||
                      pushStatus?.state === 'delivery_verified'
                        ? 'Enabled'
                        : 'Off'}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#8A8D93]" />
                  </div>
                </button>

                {/* 3. Call Ringtones & Alarm Sounds */}
                <Link
                  href="/settings/ringtones"
                  data-testid="settings-ringtones-link"
                  className="w-full text-left px-4 sm:px-6 py-4 flex items-center justify-between gap-3 hover:bg-[#1A1A1D] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B0B0C] text-[#A63D46] border border-[#2C2D31] shrink-0">
                      <BellRing className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        Call Ringtones &amp; Alarm Sounds
                      </h3>
                      <p className="text-xs text-[#8A8D93] truncate">
                        Preview and choose ringtones for audio calls, video calls, and habit alarms
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#8A8D93] shrink-0" />
                </Link>

                {/* 4. Appearance & Theme */}
                <button
                  type="button"
                  data-testid="settings-row-appearance"
                  onClick={() => setActiveSection('appearance')}
                  className="w-full text-left px-4 sm:px-6 py-4 flex items-center justify-between gap-3 hover:bg-[#1A1A1D] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B0B0C] text-[#A63D46] border border-[#2C2D31] shrink-0">
                      <Palette className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        Appearance &amp; Theme
                      </h3>
                      <p className="text-xs text-[#8A8D93] truncate">
                        Light Mode, Dark Mode, or System preference &amp; palette
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline-flex capitalize px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#0B0B0C] text-[#C8CACF] border border-[#2C2D31]">
                      {theme}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#8A8D93]" />
                  </div>
                </button>

                {/* 5. Interactive Companion Avatar */}
                <button
                  type="button"
                  data-testid="settings-row-companion"
                  onClick={() => setActiveSection('companion')}
                  className="w-full text-left px-4 sm:px-6 py-4 flex items-center justify-between gap-3 hover:bg-[#1A1A1D] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B0B0C] text-[#A63D46] border border-[#2C2D31] shrink-0">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        Companion Avatar
                      </h3>
                      <p className="text-xs text-[#8A8D93] truncate">
                        Choose Rosie or Leo &amp; configure habit celebrations
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#0B0B0C] text-[#C8CACF] border border-[#2C2D31]">
                      {avatarPreference === 'boy' ? 'Leo' : 'Rosie'}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#8A8D93]" />
                  </div>
                </button>

                {/* 6. Saved Posts */}
                <Link
                  href="/settings/saved-posts"
                  data-testid="settings-saved-posts-link"
                  className="w-full text-left px-4 sm:px-6 py-4 flex items-center justify-between gap-3 hover:bg-[#1A1A1D] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B0B0C] text-[#A63D46] border border-[#2C2D31] shrink-0">
                      <Bookmark className="h-5 w-5 fill-[#A63D46]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        Saved Posts
                      </h3>
                      <p className="text-xs text-[#8A8D93] truncate">
                        Bookmarked community updates, habit proof moments &amp; inspirations
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#8A8D93] shrink-0" />
                </Link>

                {/* 7. Change Password & Security */}
                <button
                  type="button"
                  data-testid="settings-row-password"
                  onClick={() => setActiveSection('password')}
                  className="w-full text-left px-4 sm:px-6 py-4 flex items-center justify-between gap-3 hover:bg-[#1A1A1D] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B0B0C] text-[#A63D46] border border-[#2C2D31] shrink-0">
                      <KeyRound className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        Change Password &amp; Security
                      </h3>
                      <p className="text-xs text-[#8A8D93] truncate">
                        Update your account password and keep your profile protected
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#8A8D93] shrink-0" />
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-5" data-testid={`settings-detail-${activeSection}`}>
              {/* Detail Header with Back Button */}
              <div className="flex items-center gap-3 border-b border-[#2C2D31] pb-4">
                <button
                  type="button"
                  data-testid="settings-back-btn"
                  onClick={() => setActiveSection(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#2C2D31] bg-[#141416] hover:border-[#A63D46] text-xs font-bold text-white transition cursor-pointer shrink-0"
                >
                  <ArrowLeft className="h-4 w-4 text-[#A63D46]" />
                  <span>Back</span>
                </button>
                <div className="min-w-0">
                  <h1 className="text-xl md:text-2xl font-extrabold font-serif text-white truncate">
                    {activeSection === 'messages'
                      ? 'Message & Call Notifications'
                      : activeSection === 'notifications'
                      ? 'Notifications & Reminders'
                      : activeSection === 'appearance'
                      ? 'Appearance & Theme'
                      : activeSection === 'companion'
                      ? 'Companion Avatar'
                      : 'Change Password & Security'}
                  </h1>
                </div>
              </div>

          {activeSection === 'password' && successMsg && (
            <div className="rounded-xl border border-[#CBE0F8] dark:border-[#2C2D31] bg-[#141416] p-4 text-xs font-bold text-[#A63D46] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              <span>{successMsg}</span>
            </div>
          )}

          {activeSection === 'password' && errorMsg && (
            <div className="rounded-xl border border-[#F5D5D0] dark:border-[#522] bg-[#FDF4F2] dark:bg-[#2D1B1B] p-4 text-xs font-bold text-[#C25447] dark:text-[#E88]">
              {errorMsg}
            </div>
          )}

          {/* Theme & Appearance Detail */}
          {activeSection === 'appearance' && (
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 md:p-8 shadow-xs space-y-6 transition-colors duration-150">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2C2D31] pb-4">
              <div className="flex items-center space-x-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#141416] dark:bg-[#141416] text-[#A63D46] border border-[#2C2D31]">
                  <Palette className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-serif text-white">Appearance &amp; Theme</h3>
                  <p className="text-xs text-[#8A8D93]">
                    Choose between Light Mode, Dark Mode, or sync automatically with your system preference.
                  </p>
                </div>
              </div>

              <ThemeToggle variant="buttons" />
            </div>

            {/* Theme Description & Color Palette Preview */}
            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">Active Mode:</span>
                <span className="capitalize px-2.5 py-0.5 rounded-full font-bold bg-[#141416] dark:bg-[#1A1A1D] text-[#A63D46] border border-[#2C2D31]">
                  {theme} ({resolvedTheme})
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px] font-mono pt-1">
                <div className="p-2.5 rounded-xl border border-[#2C2D31] bg-[#141416]">
                  <div className="h-4 w-full rounded bg-[#A63D46] dark:bg-[#A63D46] mb-1.5" />
                  <span className="text-[#8A8D93]">Primary Brand</span>
                </div>
                <div className="p-2.5 rounded-xl border border-[#2C2D31] bg-[#141416]">
                  <div className="h-4 w-full rounded bg-[#A63D46] mb-1.5" />
                  <span className="text-[#8A8D93]">Matte Cherry</span>
                </div>
                <div className="p-2.5 rounded-xl border border-[#2C2D31] bg-[#141416]">
                  <div className="h-4 w-full rounded bg-[#0B0B0C] dark:bg-[#0B0B0C] border border-[#2C2D31] mb-1.5" />
                  <span className="text-[#8A8D93]">Background</span>
                </div>
                <div className="p-2.5 rounded-xl border border-[#2C2D31] bg-[#141416]">
                  <div className="h-4 w-full rounded bg-[#14213D] dark:text-white dark:bg-[#F8FAFC] mb-1.5" />
                  <span className="text-[#8A8D93]">Typography</span>
                </div>
              </div>
            </div>
          </div>
          )}

          {/* Interactive Companion Avatar & Motivation Detail */}
          {activeSection === 'companion' && (
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 md:p-8 shadow-xs space-y-6 transition-colors duration-150">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2C2D31] pb-4">
              <div className="flex items-center space-x-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#141416] dark:bg-[#141416] text-[#A63D46] border border-[#2C2D31]">
                  <Sparkles className="h-5 w-5 text-[#A63D46]" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-serif text-white">
                    Interactive Companion Avatar
                  </h3>
                  <p className="text-xs text-[#8A8D93]">
                    Choose your personal Reflexa guide and configure companion motivation.
                  </p>
                </div>
              </div>

              {companionMsg && (
                <span className="text-xs font-bold text-[#A63D46] dark:text-[#A63D46] bg-[#141416] dark:bg-[#141416] px-3 py-1 rounded-full border border-[#2C2D31]">
                  {companionMsg}
                </span>
              )}
            </div>

            {/* Avatar Character Cards */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-white mb-3">
                Select Your Companion Character
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Girl Avatar Card */}
                <div
                  onClick={() => setAvatarPreference('girl')}
                  className={`cursor-pointer rounded-2xl border-2 p-4 transition-all flex items-center gap-4 ${
                    avatarPreference === 'girl'
                      ? 'border-[#A63D46] dark:border-[#A63D46] bg-[#0B0B0C] dark:bg-[#141416] shadow-sm'
                      : 'border-[#2C2D31] bg-[#141416] hover:border-[#A63D46]'
                  }`}
                >
                  <div className="relative w-20 h-28 flex-shrink-0 flex items-center justify-center rounded-xl bg-white dark:bg-[#0B0B0C] border border-[#2C2D31] p-1 overflow-hidden">
                    <img
                      src="/images/avatars/girl-companion.png"
                      alt="Rosie - Girl Avatar"
                      className="max-h-full max-w-full object-contain pointer-events-none select-none"
                    />
                  </div>

                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-white font-serif">
                        Rosie
                      </h4>
                      <input
                        type="radio"
                        name="companionAvatar"
                        checked={avatarPreference === 'girl'}
                        onChange={() => setAvatarPreference('girl')}
                        className="accent-[#A63D46] h-4 w-4"
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-[#A63D46] dark:text-[#A63D46] block">
                      Mindfulness &amp; Discipline Guide
                    </span>
                    <p className="text-[11px] text-[#8A8D93] mt-1 leading-relaxed">
                      Brown hairstyle, warm eyes, royal forest-green outfit with gold pin.
                    </p>
                  </div>
                </div>

                {/* Boy Avatar Card */}
                <div
                  onClick={() => setAvatarPreference('boy')}
                  className={`cursor-pointer rounded-2xl border-2 p-4 transition-all flex items-center gap-4 ${
                    avatarPreference === 'boy'
                      ? 'border-[#A63D46] dark:border-[#A63D46] bg-[#0B0B0C] dark:bg-[#141416] shadow-sm'
                      : 'border-[#2C2D31] bg-[#141416] hover:border-[#A63D46]'
                  }`}
                >
                  <div className="relative w-20 h-28 flex-shrink-0 flex items-center justify-center rounded-xl bg-white dark:bg-[#0B0B0C] border border-[#2C2D31] p-1 overflow-hidden">
                    <img
                      src="/images/avatars/boy-companion.png"
                      alt="Leo - Boy Avatar"
                      className="max-h-full max-w-full object-contain pointer-events-none select-none"
                    />
                  </div>

                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-white font-serif">
                        Leo
                      </h4>
                      <input
                        type="radio"
                        name="companionAvatar"
                        checked={avatarPreference === 'boy'}
                        onChange={() => setAvatarPreference('boy')}
                        className="accent-[#A63D46] h-4 w-4"
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-[#A63D46] dark:text-[#A63D46] block">
                      Focus &amp; Habit Companion
                    </span>
                    <p className="text-[11px] text-[#8A8D93] mt-1 leading-relaxed">
                      Stylish dark hair, cheerful expression, royal forest-green outfit with gold pin.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Motivational Guidance Toggle */}
            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] p-4 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="flex items-center space-x-2">
                  <Heart className="h-4 w-4 text-[#A63D46] dark:text-[#A63D46]" />
                  <span className="text-xs sm:text-sm font-bold text-white">
                    Enable Companion Messages &amp; Celebrations
                  </span>
                </div>
                <p className="text-xs text-[#8A8D93] max-w-lg">
                  Show cheerful floating companion guidance on My Habits, 6 PM proof reminders, and celebratory confetti upon completing habits.
                </p>
              </div>

              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                <input
                  type="checkbox"
                  checked={companionEnabled}
                  onChange={(e) => setCompanionEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-[#23335A] peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-[#A63D46]"></div>
              </label>
            </div>

            {/* Save Button */}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleSaveCompanion}
                disabled={isSavingCompanion}
                className="flex items-center space-x-2 rounded-xl bg-[#A63D46] hover:bg-[#8A3038] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-card transition active:scale-98 disabled:opacity-50"
              >
                <Save className="h-4 w-4 text-white" />
                <span>{isSavingCompanion ? 'Saving...' : 'Save Companion Settings'}</span>
              </button>
            </div>
          </div>
          )}

          {/* Notification Preferences Detail */}
          {activeSection === 'notifications' && (
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 md:p-8 shadow-xs space-y-6 transition-colors duration-150">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2C2D31] pb-4">
              <div className="flex items-center space-x-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#141416] dark:bg-[#141416] text-[#A63D46] border border-[#2C2D31]">
                  <Bell className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-serif text-white">
                    Notifications &amp; Reminders
                  </h3>
                  <p className="text-xs text-[#8A8D93]">
                    Manage habit alarms, proof window notifications, and real-time message alerts.
                  </p>
                </div>
              </div>

              {/* Simple, Honest Notification Status Badge (shows Enabled only after real permission + backend validation) */}
              <div
                className="flex items-center gap-2"
                data-testid="settings-notif-status"
                data-push-state={nativePerm?.isGranted ? 'device_subscribed' : (pushStatus?.state || 'loading')}
              >
                {nativePerm?.isGranted ||
                pushStatus?.state === 'device_subscribed' ||
                pushStatus?.state === 'delivery_verified' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#A63D46] text-white border border-[#A63D46]">
                    <ShieldCheck className="h-3.5 w-3.5 text-white" />
                    <span>Notifications enabled</span>
                  </span>
                ) : pushStatus?.state === 'permission_denied' || webPushPerm === 'denied' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#1A1A1D] text-[#E5A3A9] border border-[#2C2D31]">
                    <AlertCircle className="h-3.5 w-3.5 text-[#A63D46]" />
                    <span>Blocked in browser</span>
                  </span>
                ) : pushStatus?.state === 'configuration_error' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#1A1A1D] text-[#8A8D93] border border-[#2C2D31]">
                    <AlertCircle className="h-3.5 w-3.5 text-[#8A8D93]" />
                    <span>Unavailable</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#1A1A1D] text-[#8A8D93] border border-[#2C2D31]">
                    <AlertCircle className="h-3.5 w-3.5 text-[#8A8D93]" />
                    <span>Notifications off</span>
                  </span>
                )}
              </div>
            </div>

            {notifFeedback && (
              <div
                data-testid="settings-notif-feedback"
                className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] p-3.5 text-xs font-semibold text-[#E5A3A9]"
              >
                {notifFeedback}
              </div>
            )}

            {showIosPwaHint && (
              <div
                data-testid="settings-ios-pwa-guide"
                className="rounded-xl border border-[#A63D46]/40 bg-[#0B0B0C] p-3.5 text-xs text-[#A5A8AE] leading-relaxed"
              >
                <span className="font-bold text-white">iPhone Setup:</span> Tap <span className="text-white font-semibold">Share</span> in Safari, choose <span className="text-white font-semibold">Add to Home Screen</span>, open GoReflexa from your Home Screen, then tap <span className="text-white font-semibold">Enable Notifications</span>.
              </div>
            )}

            <div className="rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-bold text-white">
                  {nativePerm?.isGranted ||
                  pushStatus?.state === 'device_subscribed' ||
                  pushStatus?.state === 'delivery_verified'
                    ? 'Notifications enabled'
                    : nativePerm?.isSupported && nativePerm.status === 'denied'
                    ? 'Notifications turned off on this device'
                    : pushStatus?.state === 'configuration_error'
                    ? 'Notifications unavailable'
                    : pushStatus?.state === 'permission_denied' || webPushPerm === 'denied'
                    ? 'Notifications blocked'
                    : 'Notifications'}
                </h4>
                <p className="text-xs text-[#8A8D93] mt-0.5 leading-relaxed">
                  {nativePerm?.isSupported && !nativePerm.isGranted && nativePerm.status === 'denied'
                    ? 'Android notification permission is currently denied. The app continues working normally, and you can enable alerts for messages, calls, and habit alarms anytime in Android Notification Settings.'
                    : pushStatus?.state === 'configuration_error'
                    ? 'Notifications are temporarily unavailable.'
                    : pushStatus?.state === 'permission_denied' || webPushPerm === 'denied'
                    ? 'Allow notifications for GoReflexa in your browser site settings to turn them on.'
                    : nativePerm?.isGranted ||
                      pushStatus?.state === 'device_subscribed' ||
                      pushStatus?.state === 'delivery_verified'
                    ? 'Receive alerts for messages, calls, friend requests, Huddles, and habit alarms.'
                    : 'Turn on notifications to receive alerts for messages, calls, friend requests, Huddles, and habit alarms.'}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                {nativePerm?.isGranted ||
                pushStatus?.state === 'device_subscribed' ||
                pushStatus?.state === 'delivery_verified' ? (
                  <button
                    type="button"
                    data-testid="settings-disable-push-btn"
                    onClick={async () => {
                      setNotifLoading(true);
                      setDeliveryVerified(false);
                      const res = await unsubscribeFromPush();
                      await refreshNotificationStatus(false);
                      setNotifFeedback(res.message);
                      setNotifLoading(false);
                    }}
                    disabled={notifLoading}
                    className="flex items-center space-x-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] hover:border-[#A63D46] px-4 py-2 text-xs font-semibold text-[#8A8D93] hover:text-white transition cursor-pointer disabled:opacity-50"
                  >
                    <span>Turn Off</span>
                  </button>
                ) : pushStatus?.state === 'granted_not_subscribed' ? (
                  <button
                    type="button"
                    data-testid="settings-subscribe-device-btn"
                    onClick={handleEnableNotifications}
                    disabled={notifLoading}
                    className="flex items-center space-x-2 rounded-xl bg-[#A63D46] hover:bg-[#8F333B] px-4 py-2 text-xs font-bold text-white transition disabled:opacity-50 cursor-pointer"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>{notifLoading ? 'Enabling...' : 'Enable Notifications'}</span>
                  </button>
                ) : nativePerm?.isSupported && !nativePerm.isGranted && !nativePerm.canRequest ? (
                  <button
                    type="button"
                    data-testid="settings-open-android-notif-btn"
                    onClick={openDeviceNotificationSettings}
                    className="flex items-center space-x-2 rounded-xl bg-[#A63D46] hover:bg-[#8F333B] px-4 py-2 text-xs font-bold text-white transition cursor-pointer"
                  >
                    <SettingsIcon className="h-3.5 w-3.5" />
                    <span>Open Notification Settings</span>
                  </button>
                ) : pushStatus?.state !== 'permission_denied' &&
                  webPushPerm !== 'denied' &&
                  pushStatus?.state !== 'configuration_error' ? (
                  <button
                    type="button"
                    data-testid="settings-enable-push-btn"
                    onClick={handleEnableNotifications}
                    disabled={notifLoading}
                    className="flex items-center space-x-2 rounded-xl bg-[#A63D46] hover:bg-[#8F333B] px-4 py-2 text-xs font-bold text-white transition disabled:opacity-50 cursor-pointer"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>{notifLoading ? 'Enabling...' : 'Enable Notifications'}</span>
                  </button>
                ) : null}

                {/* Open Android App Settings Button */}
                {(isNativeNotificationSupported() || isNativePushSupported()) &&
                  !(nativePerm?.isSupported && !nativePerm.isGranted && !nativePerm.canRequest) && (
                  <button
                    type="button"
                    data-testid="settings-device-notif-btn"
                    onClick={openDeviceNotificationSettings}
                    className="flex items-center space-x-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] hover:bg-[#1A1A1D] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition cursor-pointer"
                  >
                    <SettingsIcon className="h-3.5 w-3.5 text-[#8A8D93]" />
                    <span>Open Notification Settings</span>
                  </button>
                )}
              </div>
            </div>

            {/* Android Alarm, Exact-Timing, Lock-Screen & Battery Readiness */}
            <AndroidAlarmReadinessCard showWhenReady />
          </div>
          )}

          {/* Messages Settings Detail */}
          {activeSection === 'messages' && (
          <div
            data-testid="settings-messages-section"
            className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 md:p-8 shadow-xs space-y-5 transition-colors duration-150"
          >
            <div className="flex items-center space-x-3 border-b border-[#2C2D31] pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#141416] text-[#A63D46] border border-[#2C2D31]">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold font-serif text-white">Messages</h3>
                <p className="text-xs text-[#8A8D93]">
                  Manage direct message alerts, call alerts, sounds, and lock-screen previews.
                </p>
              </div>
            </div>

            {messagePrefsFeedback && (
              <div
                className={`rounded-xl border p-3.5 text-xs font-semibold flex items-center gap-2 ${
                  messagePrefsFeedback.type === 'success'
                    ? 'border-[#2C2D31] bg-[#0B0B0C] text-white'
                    : 'border-[#A63D46]/45 bg-[#0B0B0C] text-[#E5A3A9]'
                }`}
              >
                {messagePrefsFeedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 text-[#A63D46] shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-[#A63D46] shrink-0" />
                )}
                <span>{messagePrefsFeedback.text}</span>
              </div>
            )}

            <div className="space-y-4">
              <label className="flex items-start justify-between gap-4 rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] p-4 cursor-pointer">
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#A63D46] shrink-0" />
                    <span>Message Notifications</span>
                  </span>
                  <p className="text-xs text-[#8A8D93] mt-1">
                    Receive instant alerts when accepted friends send you direct messages.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={messagePrefs.messages}
                  disabled={messagePrefsLoading}
                  onChange={(e) =>
                    setMessagePrefs((prev) => ({ ...prev, messages: e.target.checked }))
                  }
                  className="h-5 w-5 mt-0.5 rounded-md border-[#2C2D31] accent-[#A63D46] cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] p-4 cursor-pointer">
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <Phone className="h-4 w-4 text-[#A63D46] shrink-0" />
                    <span>Incoming Voice Calls</span>
                  </span>
                  <p className="text-xs text-[#8A8D93] mt-1">
                    Show incoming audio call alerts with Answer and Decline actions.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={messagePrefs.voiceCalls}
                  disabled={messagePrefsLoading}
                  onChange={(e) =>
                    setMessagePrefs((prev) => ({ ...prev, voiceCalls: e.target.checked }))
                  }
                  className="h-5 w-5 mt-0.5 rounded-md border-[#2C2D31] accent-[#A63D46] cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] p-4 cursor-pointer">
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <Video className="h-4 w-4 text-[#A63D46] shrink-0" />
                    <span>Incoming Video Calls</span>
                  </span>
                  <p className="text-xs text-[#8A8D93] mt-1">
                    Show incoming video call alerts with Answer and Decline actions.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={messagePrefs.videoCalls}
                  disabled={messagePrefsLoading}
                  onChange={(e) =>
                    setMessagePrefs((prev) => ({ ...prev, videoCalls: e.target.checked }))
                  }
                  className="h-5 w-5 mt-0.5 rounded-md border-[#2C2D31] accent-[#A63D46] cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] p-4 cursor-pointer">
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <Volume2 className="h-4 w-4 text-[#A63D46] shrink-0" />
                    <span>Message &amp; Call Sounds</span>
                  </span>
                  <p className="text-xs text-[#8A8D93] mt-1">
                    Play audible chimes and ringtones for incoming messages and calls.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={messagePrefs.sound}
                  disabled={messagePrefsLoading}
                  onChange={(e) =>
                    setMessagePrefs((prev) => ({ ...prev, sound: e.target.checked }))
                  }
                  className="h-5 w-5 mt-0.5 rounded-md border-[#2C2D31] accent-[#A63D46] cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] p-4 cursor-pointer">
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    <EyeOff className="h-4 w-4 text-[#A63D46] shrink-0" />
                    <span>Message Content Previews</span>
                  </span>
                  <p className="text-xs text-[#8A8D93] mt-1">
                    Show preview text in notification popups. Turn off to keep message text hidden on lock screen.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={messagePrefs.messagePreview}
                  disabled={messagePrefsLoading}
                  onChange={(e) =>
                    setMessagePrefs((prev) => ({ ...prev, messagePreview: e.target.checked }))
                  }
                  className="h-5 w-5 mt-0.5 rounded-md border-[#2C2D31] accent-[#A63D46] cursor-pointer shrink-0"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-[#8A8D93]">
                Muting a specific conversation never silences incoming voice or video calls.
              </p>
              <button
                type="button"
                data-testid="settings-save-messages-btn"
                onClick={handleSaveMessagePreferences}
                disabled={messagePrefsSaving || messagePrefsLoading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#A63D46] hover:bg-[#8F333B] px-5 py-2.5 text-xs sm:text-sm font-bold text-white transition disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Save className="h-4 w-4" />
                <span>{messagePrefsSaving ? 'Saving...' : 'Save Messages Settings'}</span>
              </button>
            </div>
          </div>
          )}

          {/* Change Password Detail */}
          {activeSection === 'password' && (
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 md:p-8 shadow-xs transition-colors duration-150">
            <div className="flex items-center space-x-3 border-b border-[#2C2D31] pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#141416] text-[#A63D46] border border-[#2C2D31]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold font-serif text-white">Change Password</h3>
                <p className="text-xs text-[#8A8D93]">Ensure your account is protected with a unique password.</p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="mt-5 space-y-4 max-w-md">
              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  Current Password
                </label>
                <PasswordInput
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  toggleTestId="settings-current-password-toggle"
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] px-4 py-2.5 text-sm text-white placeholder-[#8A8D93]/60 focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  New Password
                </label>
                <PasswordInput
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  autoComplete="new-password"
                  toggleTestId="settings-new-password-toggle"
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] px-4 py-2.5 text-sm text-white placeholder-[#8A8D93]/60 focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  Confirm New Password
                </label>
                <PasswordInput
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                  autoComplete="new-password"
                  toggleTestId="settings-confirm-password-toggle"
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] px-4 py-2.5 text-sm text-white placeholder-[#8A8D93]/60 focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/20"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="flex items-center space-x-2 rounded-xl bg-[#A63D46] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#8F333B] transition disabled:opacity-50 cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  <span>{isUpdating ? 'Updating...' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          </div>
          )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
