'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import { gamificationService } from '../../services/gamificationService';
import { notificationService } from '../../services/notificationService';
import { friendService } from '../../services/friendService';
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
  Settings,
  Check,
  X,
} from 'lucide-react';
import { createRealtimeSubscription } from '../../utils/realtimeClient';
import { useCompanion } from '../../context/CompanionContext';

type FilterTab = 'all' | 'reminders' | 'alarms' | 'activity';

const NOTIFICATION_CENTER_TYPES = new Set([
  'habit',
  'alarm',
  'goal',
  'proof_submitted',
  'proof_approved',
  'proof_rejected',
  'achievement',
  'level_up',
  'friend_request',
  'friend_accepted',
  'huddle_invite',
  'social',
  'like',
  'comment',
  'story_reaction',
  'system',
]);

const isCenterNotification = (notif?: NotificationItem | null): boolean => {
  if (!notif) return false;
  if (notif.metadata?.isHabitReminder === true) return true;
  return NOTIFICATION_CENTER_TYPES.has(String(notif.type || '').toLowerCase());
};

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'reminders', label: 'Reminders' },
  { key: 'alarms', label: 'Alarms' },
  { key: 'activity', label: 'Activity' },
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
  const [handlingReqId, setHandlingReqId] = useState<string | null>(null);
  const [handledRequests, setHandledRequests] = useState<Record<string, 'accepted' | 'rejected'>>({});

  const handleFriendRequestAction = async (
    e: React.MouseEvent,
    notif: NotificationItem,
    action: 'accept' | 'reject'
  ) => {
    e.stopPropagation();
    const requestId = notif.metadata?.requestId;
    if (!requestId) return;
    try {
      setHandlingReqId(notif._id);
      if (action === 'accept') {
        await friendService.acceptFriendRequest(requestId);
        setHandledRequests((prev) => ({ ...prev, [notif._id]: 'accepted' }));
      } else {
        await friendService.rejectFriendRequest(requestId);
        setHandledRequests((prev) => ({ ...prev, [notif._id]: 'rejected' }));
      }
    } catch {
      // keep existing UI state
    } finally {
      setHandlingReqId(null);
    }
  };

  const groupedNotifications = useMemo(() => {
    const now = new Date();
    const todayStr = now.toDateString();
    const yest = new Date(now.getTime() - 86400000);
    const yesterdayStr = yest.toDateString();

    const groups: { today: NotificationItem[]; yesterday: NotificationItem[]; earlier: NotificationItem[] } = {
      today: [],
      yesterday: [],
      earlier: [],
    };
    for (const n of notifications) {
      const d = new Date(n.createdAt).toDateString();
      if (d === todayStr) groups.today.push(n);
      else if (d === yesterdayStr) groups.yesterday.push(n);
      else groups.earlier.push(n);
    }
    return [
      { key: 'today', label: 'Today', items: groups.today },
      { key: 'yesterday', label: 'Yesterday', items: groups.yesterday },
      { key: 'earlier', label: 'Earlier', items: groups.earlier },
    ].filter((g) => g.items.length > 0);
  }, [notifications]);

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
      const centerItems = (res.notifications || []).filter(isCenterNotification);
      const hadUnread =
        (res.unreadCount || 0) > 0 || centerItems.some((n) => !n.isRead);

      // Viewing the Notifications page immediately clears the unread badge count across Navbar & Sidebar
      if (hadUnread) {
        syncUnreadCount(0);
        setNotifications(centerItems.map((n) => ({ ...n, isRead: true })));
        gamificationService.markAllAsRead().catch(() => {});
      } else {
        setNotifications(centerItems);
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
      if (!incoming || !incoming._id || !isCenterNotification(incoming)) return;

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
        return <UserPlus className="h-4 w-4 text-[#174F4B]" />;
      case 'friend_accepted':
      case 'follow':
        return <UserCheck className="h-4 w-4 text-[#263746]" />;
      case 'message':
        return <MessageSquare className="h-4 w-4 text-[#174F4B]" />;
      case 'huddle_invite':
      case 'community':
        return <Users className="h-4 w-4 text-[#174F4B]" />;
      case 'voice_call':
      case 'incoming_call':
        return <Phone className="h-4 w-4 text-[#263746]" />;
      case 'video_call':
        return <Video className="h-4 w-4 text-[#263746]" />;
      case 'missed_call':
        return <PhoneMissed className="h-4 w-4 text-[#174F4B]" />;
      case 'rejected_call':
        return <PhoneOff className="h-4 w-4 text-[#174F4B]" />;
      case 'proof_submitted':
        return <FileCheck2 className="h-4 w-4 text-[#174F4B]" />;
      case 'proof_approved':
        return <CheckCircle2 className="h-4 w-4 text-[#263746]" />;
      case 'proof_rejected':
        return <XCircle className="h-4 w-4 text-[#174F4B]" />;
      case 'alarm':
        return <AlarmClock className="h-4 w-4 text-[#174F4B]" />;
      case 'like':
        return <Heart className="h-4 w-4 text-[#174F4B]" />;
      case 'comment':
        return <MessageCircle className="h-4 w-4 text-[#174F4B]" />;
      case 'story_reaction':
        return <Smile className="h-4 w-4 text-[#174F4B]" />;
      case 'goal':
      case 'habit':
        return <Target className="h-4 w-4 text-[#48565C]" />;
      case 'level_up':
        return <Award className="h-4 w-4 text-[#174F4B]" />;
      case 'reward':
        return <Sparkles className="h-4 w-4 text-[#174F4B]" />;
      case 'social':
        return <Smartphone className="h-4 w-4 text-[#174F4B]" />;
      default:
        return <Bell className="h-4 w-4 text-[#174F4B]" />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#263746] selection:bg-[#174F4B] selection:text-white flex flex-col font-sans">
      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8 max-w-4xl mx-auto w-full space-y-5">
          {/* Header matching Reference Image 4 */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-[#263746] flex items-center gap-2.5 tracking-tight">
                Notifications
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#174F4B] px-2.5 py-0.5 text-xs font-bold text-[#FAF7F0]">
                    {unreadCount}
                  </span>
                )}
              </h1>
              <p className="text-xs md:text-sm font-medium text-[#48565C] mt-0.5">
                Stay updated with your habits, friends, and activity.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="hidden sm:flex items-center space-x-1.5 rounded-full border border-[#E3DDD0] bg-[#FAF7F0] px-3.5 py-2 text-xs font-bold text-[#263746] hover:bg-[#DCE7DF]/55 transition cursor-pointer"
                >
                  <CheckCheck className="h-4 w-4 text-[#174F4B]" />
                  <span>Mark All Read</span>
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  disabled={clearingAll}
                  className="flex items-center space-x-1.5 rounded-full border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs font-bold text-[#48565C] hover:text-[#174F4B] hover:bg-[#DCE7DF]/55 transition cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Clear All</span>
                </button>
              )}
              <Link
                href="/settings"
                aria-label="Notification Settings"
                title="Settings"
                className="h-10 w-10 rounded-full border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] text-[#263746] flex items-center justify-center transition"
              >
                <Settings className="h-4.5 w-4.5" />
              </Link>
            </div>
          </div>

          {/* Rounded Filter Pills matching Reference Image 4 */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveFilter(tab.key)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                      : 'border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746] hover:border-[#174F4B]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Notifications List Grouped by Today, Yesterday & Earlier */}
          {loading ? (
            <div className="flex py-12 justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#174F4B] border-t-transparent" />
            </div>
          ) : groupedNotifications.length > 0 ? (
            <div className="space-y-5">
              {groupedNotifications.map((group) => (
                <div key={group.key} className="space-y-2.5">
                  <h2 className="text-sm font-extrabold text-[#263746]">{group.label}</h2>
                  {group.items.map((notif) => {
                    const senderName = notif.sender?.name || notif.metadata?.callerName || notif.metadata?.senderName;
                    const senderAvatar = notif.sender?.avatar || notif.metadata?.callerAvatar || notif.metadata?.senderAvatar;
                    const showSenderAvatar = Boolean(notif.sender || senderAvatar);
                    const reqOutcome = handledRequests[notif._id];
                    const isFriendReq = notif.type === 'friend_request' && Boolean(notif.metadata?.requestId);

                    return (
                      <div
                        key={notif._id}
                        data-notification-read={notif.isRead ? 'true' : 'false'}
                        onClick={() => handleRowClick(notif)}
                        className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 sm:p-4 transition-all cursor-pointer shadow-[0_2px_8px_-4px_rgba(38,55,70,0.06)] ${
                          !notif.isRead
                            ? 'border-[#174F4B]/35 bg-[#FAF7F0] hover:bg-[#DCE7DF]/45'
                            : 'border-[#E3DDD0] bg-[#FAF7F0] hover:bg-[#FAF7F0]/80'
                        }`}
                      >
                        <div className="flex items-start space-x-3 min-w-0 flex-1">
                          <div className="relative flex-shrink-0">
                            {showSenderAvatar ? (
                              <div className="h-11 w-11 rounded-full overflow-hidden border border-[#E3DDD0] bg-[#DCE7DF]">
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
                              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#DCE7DF]/80 border border-[#C8D7CD]">
                                {getNotificationIcon(notif.type)}
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-extrabold text-[#263746] truncate">
                                {notif.title}
                              </h4>
                              {!notif.isRead && (
                                <span
                                  aria-label="Unread notification"
                                  className="h-2.5 w-2.5 rounded-full bg-[#174F4B] flex-shrink-0"
                                />
                              )}
                            </div>
                            <p className="mt-0.5 text-xs font-medium text-[#48565C] leading-relaxed">
                              {notif.message}
                            </p>
                            <div className="mt-1.5 flex items-center space-x-1.5 text-[11px] font-medium text-[#48565C]">
                              <Clock className="h-3 w-3" />
                              <span>
                                {new Date(notif.createdAt).toLocaleTimeString([], {
                                  hour: 'numeric',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>

                            {isFriendReq && !reqOutcome && (
                              <div className="mt-2.5 flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={handlingReqId === notif._id}
                                  onClick={(e) => handleFriendRequestAction(e, notif, 'accept')}
                                  aria-label="Accept friend request"
                                  className="h-8 px-3 rounded-full bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Accept</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={handlingReqId === notif._id}
                                  onClick={(e) => handleFriendRequestAction(e, notif, 'reject')}
                                  aria-label="Decline friend request"
                                  className="h-8 px-3 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] hover:border-[#174F4B] text-[#263746] text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                                >
                                  <X className="h-3.5 w-3.5" />
                                  <span>Decline</span>
                                </button>
                              </div>
                            )}

                            {reqOutcome && (
                              <p className="mt-2 text-xs font-bold text-[#174F4B]">
                                {reqOutcome === 'accepted' ? 'Friend request accepted' : 'Friend request declined'}
                              </p>
                            )}

                            {(notif.type === 'proof_approved' || notif.title?.toLowerCase().includes('approved')) && (
                              <div className="mt-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    celebrateApproval(notif.metadata?.habitName || 'Your Habit', 10);
                                  }}
                                  className="inline-flex items-center space-x-1.5 rounded-full bg-[#174F4B] hover:bg-[#1F635D] px-3 py-1 text-[11px] font-bold text-white transition cursor-pointer"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  <span>View Habit Celebration</span>
                                </button>
                              </div>
                            )}

                            {(notif.type === 'proof_rejected' || notif.title?.toLowerCase().includes('rejected')) && (
                              <div className="mt-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    showProofRejected(
                                      notif.metadata?.habitName || 'Your Habit',
                                      notif.metadata?.rejectionReason
                                    );
                                  }}
                                  className="inline-flex items-center space-x-1.5 rounded-full border border-[#174F4B]/30 bg-[#DCE7DF]/60 hover:bg-[#DCE7DF] px-3 py-1 text-[11px] font-bold text-[#174F4B] transition cursor-pointer"
                                >
                                  <Sparkles className="h-3 w-3 text-[#174F4B]" />
                                  <span>View Feedback</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center space-x-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(notif._id);
                            }}
                            className="p-2 rounded-full text-[#48565C] hover:text-[#174F4B] hover:bg-[#DCE7DF]/60 transition cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-12 text-center text-[#48565C]">
              <Bell className="mx-auto h-12 w-12 opacity-30 text-[#174F4B]" />
              <h3 className="mt-4 text-base font-bold font-serif text-[#263746]">No habit reminders yet</h3>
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
