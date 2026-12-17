'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import { gamificationService } from '../../services/gamificationService';
import { notificationService } from '../../services/notificationService';
import { NotificationItem } from '../../types';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';
import {
  Bell,
  CheckCheck,
  Trash2,
  Award,
  Sparkles,
  Clock,
  Smartphone,
  Heart,
  MessageCircle,
  MessageSquare,
  UserPlus,
  UserCheck,
  Users,
  Target,
  Smile,
  Phone,
  Video,
  PhoneMissed,
  PhoneOff,
  CheckCircle2,
  XCircle,
  FileCheck2,
  AlarmClock,
} from 'lucide-react';
import { createRealtimeSubscription } from '../../utils/realtimeClient';
import { useCompanion } from '../../context/CompanionContext';

type FilterTab = 'all' | 'reminders' | 'alarms' | 'proofs';

const HABIT_NOTIFICATION_TYPES = new Set([
  'habit',
  'alarm',
  'goal',
  'proof_submitted',
  'proof_approved',
  'proof_rejected',
  'achievement',
]);

const isHabitNotif = (notif?: NotificationItem | null): boolean => {
  if (!notif) return false;
  if (notif.metadata?.isHabitReminder === true) return true;
  return HABIT_NOTIFICATION_TYPES.has(String(notif.type || '').toLowerCase());
};

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'reminders', label: 'Reminders' },
  { key: 'alarms', label: 'Alarms' },
  { key: 'proofs', label: 'Proofs' },
];

export default function NotificationsPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { celebrateApproval, showProofRejected } = useCompanion();
  const router = useRouter();

  const currentUserId = user?.id || (user as any)?._id || '';

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [loading, setLoading] = useState(true);
  const [clearingAll, setClearingAll] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const syncUnreadCount = useCallback((count: number) => {
    const safeCount = Math.max(0, Number(count) || 0);
    setUnreadCount(safeCount);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('goreflexa_unread_notifications_changed', { detail: { count: safeCount } })
      );
    }
  }, []);

  const loadNotifications = useCallback(async (tab: FilterTab = activeFilter) => {
    try {
      setLoading(true);
      const res = await notificationService.getNotifications(tab === 'all' ? undefined : tab);
      const habitOnly = (res.notifications || []).filter(isHabitNotif);
      const hadUnread =
        (res.unreadCount || 0) > 0 || habitOnly.some((n) => !n.isRead);

      // Viewing the Notifications page immediately clears the unread badge count across Navbar & Sidebar
      if (hadUnread) {
        syncUnreadCount(0);
        setNotifications(habitOnly.map((n) => ({ ...n, isRead: true })));
        gamificationService.markAllAsRead().catch(() => {});
      } else {
        setNotifications(habitOnly);
        syncUnreadCount(0);
      }
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  }, [activeFilter, syncUnreadCount]);

  useEffect(() => {
    if (isAuthenticated) {
      loadNotifications(activeFilter);
    }
  }, [isAuthenticated, activeFilter, loadNotifications]);

  // Real-time listener for new notifications (deduplicated by _id)
  useEffect(() => {
    if (!isAuthenticated || !currentUserId || typeof window === 'undefined') return;

    const token = localStorage.getItem('token');
    const sub = createRealtimeSubscription(currentUserId, token);

    sub.on('new_notification', (data: any) => {
      const incoming: NotificationItem | undefined = data?.notification;
      if (!incoming || !incoming._id || !isHabitNotif(incoming)) return;

      setNotifications((prev) => {
        if (prev.some((n) => n._id === incoming._id)) return prev;
        return [{ ...incoming, isRead: true }, ...prev];
      });

      // User is actively viewing Notifications — keep badge cleared & mark read in DB
      syncUnreadCount(0);
      gamificationService.markAsRead(incoming._id).catch(() => {});

      const type = (incoming.type || '').toLowerCase();
      const title = (incoming.title || '').toLowerCase();
      if (type === 'proof_approved' || title.includes('approved')) {
        celebrateApproval(incoming.metadata?.habitName || 'Daily Habit', 10);
      } else if (type === 'proof_rejected' || title.includes('rejected')) {
        showProofRejected(
          incoming.metadata?.habitName || 'Daily Habit',
          incoming.metadata?.rejectionReason
        );
      }
    });

    return () => {
      sub.disconnect();
    };
  }, [isAuthenticated, currentUserId, syncUnreadCount, celebrateApproval, showProofRejected]);

  const handleMarkAsRead = async (id: string) => {
    try {
      const res = await gamificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      const newCount =
        typeof res?.data?.unreadCount === 'number'
          ? res.data.unreadCount
          : Math.max(0, unreadCount - 1);
      syncUnreadCount(newCount);
    } catch (err) {
      console.error('Failed to mark read:', err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await gamificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      syncUnreadCount(0);
    } catch (err) {
      console.error('Failed to mark all read:', err);
    }
  };

  const handleClearAll = async () => {
    try {
      setClearingAll(true);
      await notificationService.clearAll();
      setNotifications([]);
      syncUnreadCount(0);
    } catch (err) {
      console.error('Failed to clear notifications:', err);
    } finally {
      setClearingAll(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const notifToDelete = notifications.find((n) => n._id === id);
      const res = await gamificationService.deleteNotification(id);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      if (typeof (res as any)?.data?.unreadCount === 'number') {
        syncUnreadCount((res as any).data.unreadCount);
      } else if (notifToDelete && !notifToDelete.isRead) {
        syncUnreadCount(Math.max(0, unreadCount - 1));
      }
    } catch (err) {
      console.error('Failed to delete notification:', err);
    }
  };

  const resolveNotificationUrl = (notif: NotificationItem): string => {
    if (notif.url && notif.url.startsWith('/')) return notif.url;
    const meta = notif.metadata || {};
    switch (notif.type) {
      case 'friend_request':
      case 'follow_request':
        return '/friends?tab=received';
      case 'friend_accepted':
      case 'follow':
        return notif.sender?.username ? `/profile/${notif.sender.username}` : '/friends';
      case 'message':
        return meta.conversationId
          ? `/messages?conversationId=${meta.conversationId}`
          : '/messages';
      case 'huddle_invite':
        return meta.inviteCode
          ? `/communities/join/${meta.inviteCode}`
          : meta.communitySlug
          ? `/communities/${meta.communitySlug}`
          : '/messages?tab=huddles';
      case 'community':
        return meta.communitySlug ? `/communities/${meta.communitySlug}` : '/messages?tab=huddles';
      case 'incoming_call':
      case 'voice_call':
      case 'video_call':
      case 'missed_call':
      case 'rejected_call':
        return meta.callerId ? `/messages?user=${meta.callerId}` : '/messages';
      case 'proof_submitted':
      case 'proof_approved':
      case 'proof_rejected':
      case 'habit':
      case 'goal':
        return '/habits';
      case 'alarm':
        return '/alarms';
      case 'like':
      case 'comment':
      case 'story_reaction':
        return '/feed';
      default:
        return '/dashboard';
    }
  };

  const handleRowClick = async (notif: NotificationItem) => {
    if (!notif.isRead) {
      await handleMarkAsRead(notif._id);
    }
    const targetUrl = resolveNotificationUrl(notif);
    router.push(targetUrl);
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'friend_request':
      case 'follow_request':
        return <UserPlus className="h-4 w-4 text-[#A63D46]" />;
      case 'friend_accepted':
      case 'follow':
        return <UserCheck className="h-4 w-4 text-white" />;
      case 'message':
        return <MessageSquare className="h-4 w-4 text-[#D48A90]" />;
      case 'huddle_invite':
      case 'community':
        return <Users className="h-4 w-4 text-[#D48A90]" />;
      case 'voice_call':
      case 'incoming_call':
        return <Phone className="h-4 w-4 text-white" />;
      case 'video_call':
        return <Video className="h-4 w-4 text-white" />;
      case 'missed_call':
        return <PhoneMissed className="h-4 w-4 text-[#A63D46]" />;
      case 'rejected_call':
        return <PhoneOff className="h-4 w-4 text-[#A63D46]" />;
      case 'proof_submitted':
        return <FileCheck2 className="h-4 w-4 text-[#D48A90]" />;
      case 'proof_approved':
        return <CheckCircle2 className="h-4 w-4 text-white" />;
      case 'proof_rejected':
        return <XCircle className="h-4 w-4 text-[#A63D46]" />;
      case 'alarm':
        return <AlarmClock className="h-4 w-4 text-[#A63D46]" />;
      case 'like':
        return <Heart className="h-4 w-4 text-[#A63D46]" />;
      case 'comment':
        return <MessageCircle className="h-4 w-4 text-[#D48A90]" />;
      case 'story_reaction':
        return <Smile className="h-4 w-4 text-[#D48A90]" />;
      case 'goal':
      case 'habit':
        return <Target className="h-4 w-4 text-[#8A8D93]" />;
      case 'level_up':
        return <Award className="h-4 w-4 text-[#A63D46]" />;
      case 'reward':
        return <Sparkles className="h-4 w-4 text-[#A63D46]" />;
      case 'social':
        return <Smartphone className="h-4 w-4 text-[#A63D46]" />;
      default:
        return <Bell className="h-4 w-4 text-[#A63D46]" />;
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white selection:bg-[#A63D46] selection:text-white flex flex-col font-sans">
      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8 max-w-4xl mx-auto w-full space-y-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#2C2D31] pb-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-white flex items-center gap-2.5">
                Notifications
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#A63D46] px-2.5 py-0.5 text-xs font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </h1>
              <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
                Habit reminders, daily proof windows, and habit alarms.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="flex items-center space-x-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1A1A1D] transition cursor-pointer"
                >
                  <CheckCheck className="h-4 w-4 text-[#A63D46]" />
                  <span>Mark All Read</span>
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  disabled={clearingAll}
                  className="flex items-center space-x-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2 text-xs font-bold text-[#8A8D93] hover:text-[#A63D46] hover:bg-[#1A1A1D] transition cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear All</span>
                </button>
              )}
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveFilter(tab.key)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#A63D46] text-white'
                      : 'border border-[#2C2D31] bg-[#141416] text-[#8A8D93] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Notifications List */}
          {loading ? (
            <div className="flex py-12 justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
            </div>
          ) : notifications.length > 0 ? (
            <div className="space-y-2.5">
              {notifications.map((notif) => {
                const senderName = notif.sender?.name || notif.metadata?.callerName || notif.metadata?.senderName;
                const senderAvatar = notif.sender?.avatar || notif.metadata?.callerAvatar || notif.metadata?.senderAvatar;
                const showSenderAvatar = Boolean(notif.sender || senderAvatar);

                return (
                  <div
                    key={notif._id}
                    data-notification-read={notif.isRead ? 'true' : 'false'}
                    onClick={() => handleRowClick(notif)}
                    className={`flex items-start justify-between gap-3 rounded-2xl border p-4 transition-all cursor-pointer ${
                      !notif.isRead
                        ? 'border-[#A63D46]/50 border-l-4 border-l-[#A63D46] bg-[#1A1A1D] hover:bg-[#202024]'
                        : 'border-[#2C2D31]/80 bg-[#111113] hover:bg-[#161619] opacity-80'
                    }`}
                  >
                    <div className="flex items-start space-x-3.5 min-w-0">
                      <div className="relative flex-shrink-0">
                        {showSenderAvatar ? (
                          <div className={`h-10 w-10 rounded-full overflow-hidden border bg-[#2E3036] ${!notif.isRead ? 'border-[#A63D46]/60' : 'border-[#2C2D31]'}`}>
                            <img
                              src={getMediaUrl(senderAvatar) || getDefaultAvatar(senderName)}
                              alt={senderName || 'User'}
                              className="h-full w-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(senderName);
                              }}
                            />
                          </div>
                        ) : (
                          <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${!notif.isRead ? 'bg-[#A63D46]/15 border-[#A63D46]/40' : 'bg-[#141416] border-[#2C2D31]'}`}>
                            {getNotificationIcon(notif.type)}
                          </div>
                        )}
                        {showSenderAvatar && (
                          <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#141416] border border-[#2C2D31]">
                            {getNotificationIcon(notif.type)}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {!notif.isRead && (
                            <span
                              aria-label="Unread notification"
                              className="h-2.5 w-2.5 rounded-full bg-[#A63D46] flex-shrink-0"
                            />
                          )}
                          <h4
                            className={`text-sm truncate ${
                              !notif.isRead ? 'font-bold text-white' : 'font-medium text-[#A5A8AE]'
                            }`}
                          >
                            {notif.title}
                          </h4>
                          {!notif.isRead ? (
                            <span className="rounded-full bg-[#A63D46] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white flex-shrink-0">
                              Unread
                            </span>
                          ) : (
                            <span className="rounded-full border border-[#2C2D31] bg-[#141416] px-2 py-0.5 text-[10px] font-medium text-[#6C6F75] flex-shrink-0">
                              Read
                            </span>
                          )}
                        </div>
                        <p className={`mt-1 text-xs leading-relaxed ${!notif.isRead ? 'text-[#E1E2E5]' : 'text-[#8A8D93]'}`}>
                          {notif.message}
                        </p>
                        <div className="mt-2 flex items-center space-x-2 text-[11px] text-[#8A8D93]/80">
                          <Clock className="h-3 w-3" />
                          <span>{new Date(notif.createdAt).toLocaleString()}</span>
                        </div>

                        {/* Interactive Companion Triggers */}
                        {(notif.type === 'proof_approved' || notif.title?.toLowerCase().includes('approved')) && (
                          <div className="mt-2.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                celebrateApproval(notif.metadata?.habitName || 'Your Habit', 10);
                              }}
                              className="inline-flex items-center space-x-1.5 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] px-3 py-1.5 text-[11px] font-bold text-white transition cursor-pointer"
                            >
                              <Sparkles className="h-3 w-3" />
                              <span>View Habit Celebration</span>
                            </button>
                          </div>
                        )}

                        {(notif.type === 'proof_rejected' || notif.title?.toLowerCase().includes('rejected')) && (
                          <div className="mt-2.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                showProofRejected(
                                  notif.metadata?.habitName || 'Your Habit',
                                  notif.metadata?.rejectionReason
                                );
                              }}
                              className="inline-flex items-center space-x-1.5 rounded-xl border border-[#A63D46]/40 bg-[#A63D46]/15 hover:bg-[#A63D46]/25 px-3 py-1.5 text-[11px] font-bold text-white transition cursor-pointer"
                            >
                              <Sparkles className="h-3 w-3 text-[#A63D46]" />
                              <span>View Feedback</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center space-x-1 flex-shrink-0">
                      {!notif.isRead && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMarkAsRead(notif._id);
                          }}
                          className="rounded-lg p-1.5 text-[#8A8D93] hover:bg-[#222226] hover:text-white transition cursor-pointer"
                          title="Mark read"
                        >
                          <CheckCheck className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(notif._id);
                        }}
                        className="rounded-lg p-1.5 text-[#8A8D93] hover:bg-[#2B1918] hover:text-[#A63D46] transition cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-12 text-center text-[#8A8D93]">
              <Bell className="mx-auto h-12 w-12 opacity-30 text-[#A63D46]" />
              <h3 className="mt-4 text-base font-bold font-serif text-white">No habit reminders yet</h3>
              <p className="mt-1 text-xs">
                Your habit reminders, proof windows, and habit alarms will appear here.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
