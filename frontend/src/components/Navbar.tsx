'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { Bell, Award, Menu, X, Search } from 'lucide-react';
import { getMediaUrl, getDefaultAvatar } from '../utils/media';
import { BrandLogo } from './BrandLogo';
import api from '../services/api';
import { storyService } from '../services/storyService';
import { createRealtimeSubscription } from '../utils/realtimeClient';
import { getShellBootstrap } from '../utils/shellBootstrap';

interface NavbarProps {
  onMenuToggle?: () => void;
  isSidebarOpen?: boolean;
  hideOnMobile?: boolean;
  transparent?: boolean;
  showAvatarOnMobile?: boolean;
}

const BELL_BADGE_NOTIFICATION_TYPES = new Set([
  'habit',
  'alarm',
  'goal',
  'proof_submitted',
  'proof_approved',
  'proof_rejected',
  'achievement',
  'friend_request',
  'friend_accepted',
  'huddle_invite',
  'social',
  'like',
  'comment',
  'story_reaction',
  'system',
]);

export const Navbar: React.FC<NavbarProps> = ({
  onMenuToggle,
  isSidebarOpen,
  hideOnMobile = false,
  transparent = false,
  showAvatarOnMobile = false,
}) => {
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuth();
  const [unreadNotifCount, setUnreadNotifCount] = React.useState(0);
  const [hasOwnMoment, setHasOwnMoment] = React.useState(false);
  const pathnameRef = React.useRef(pathname);
  pathnameRef.current = pathname;

  const hpPoints = user?.hpPoints ?? user?.honorPoints ?? 0;
  const isMessagesPage = pathname === '/messages' || Boolean(pathname?.startsWith('/messages/'));
  const isFeedPage = pathname === '/feed' || Boolean(pathname?.startsWith('/feed/'));

  React.useEffect(() => {
    const myId = user?.id || (user as any)?._id;
    if (!isAuthenticated || !myId) return;

    let isMounted = true;
    const syncCount = (count: number) => {
      if (!isMounted) return;
      setUnreadNotifCount(count);
      window.dispatchEvent(
        new CustomEvent('goreflexa_unread_notifications_changed', { detail: { count } })
      );
    };

    const fetchUnread = async () => {
      try {
        const res = await api.get('/notifications/unread-count', {
          headers: { 'x-skip-cache': 'true' },
        });
        if (isMounted && res.data?.data) {
          syncCount(res.data.data.unreadCount || 0);
        }
      } catch {
        // non-blocking
      }
    };

    getShellBootstrap().then((boot) => {
      if (!isMounted) return;
      if (boot) {
        syncCount(boot.unreadNotificationsCount);
        setHasOwnMoment(boot.hasOwnMoment);
      } else {
        fetchUnread();
      }
    });

    const handleCountChange = (e: any) => {
      if (typeof e.detail?.count === 'number') {
        setUnreadNotifCount(e.detail.count);
      } else {
        fetchUnread();
      }
    };

    window.addEventListener('goreflexa_unread_notifications_changed', handleCountChange);

    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const sub = createRealtimeSubscription(myId, token);
    sub.on('new_notification', (payload: any) => {
      if (!isMounted) return;
      const incomingType = String(payload?.notification?.type || '').toLowerCase();
      const shouldCountInBell =
        payload?.notification?.metadata?.isHabitReminder === true ||
        (incomingType && BELL_BADGE_NOTIFICATION_TYPES.has(incomingType));
      if (!shouldCountInBell) return;

      if (pathnameRef.current === '/notifications') {
        syncCount(0);
        return;
      }

      if (typeof payload?.unreadCount === 'number') {
        syncCount(payload.unreadCount);
      } else {
        setUnreadNotifCount((prev) => {
          const next = prev + 1;
          window.dispatchEvent(
            new CustomEvent('goreflexa_unread_notifications_changed', { detail: { count: next } })
          );
          return next;
        });
      }
    });

    return () => {
      isMounted = false;
      window.removeEventListener('goreflexa_unread_notifications_changed', handleCountChange);
      sub.disconnect();
    };
  }, [isAuthenticated, user?.id, (user as any)?._id]);

  React.useEffect(() => {
    const myId = user?.id || (user as any)?._id;
    if (!isAuthenticated || !myId) {
      setHasOwnMoment(false);
      return;
    }

    let isMounted = true;
    const momentCheckKey = `goreflexa_own_moment_${myId}`;
    const checkOwnMoment = async (force = false) => {
      if (!force && typeof window !== 'undefined') {
        try {
          const cachedRaw = sessionStorage.getItem(momentCheckKey);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            if (Date.now() - Number(parsed?.ts || 0) < 30000) {
              if (isMounted) setHasOwnMoment(Boolean(parsed?.hasOwn));
              return;
            }
          }
        } catch {
          // ignore
        }
      }
      try {
        const res = await storyService.getActiveStories();
        if (!isMounted) return;
        const groups = res?.data?.storyGroups || [];
        const activeOwn = groups.some(
          (g: any) =>
            String(g?.user?._id || '') === String(myId) &&
            Array.isArray(g?.stories) &&
            g.stories.length > 0
        );
        setHasOwnMoment(activeOwn);
        try {
          sessionStorage.setItem(momentCheckKey, JSON.stringify({ hasOwn: activeOwn, ts: Date.now() }));
        } catch {
          // ignore
        }
      } catch {
        // non-blocking
      }
    };

    const forceCheckOwnMoment = () => checkOwnMoment(true);
    // Initial state arrives from getShellBootstrap() above; keep momentCheckKey cache warm when events fire.
    window.addEventListener('goreflexa_moment_created', forceCheckOwnMoment);
    window.addEventListener('goreflexa_story_created', forceCheckOwnMoment);
    window.addEventListener('goreflexa_moment_updated', forceCheckOwnMoment);
    return () => {
      isMounted = false;
      window.removeEventListener('goreflexa_moment_created', forceCheckOwnMoment);
      window.removeEventListener('goreflexa_story_created', forceCheckOwnMoment);
      window.removeEventListener('goreflexa_moment_updated', forceCheckOwnMoment);
    };
  }, [isAuthenticated, user?.id, (user as any)?._id]);

  return (
    <header
      data-testid="app-navbar"
      className={`sticky top-0 z-30 w-full pt-safe transition-colors duration-150 ${
        transparent
          ? 'bg-[#FAF7F0]/90 md:backdrop-blur-md border-b border-transparent'
          : 'bg-[#FAF7F0] border-b border-[#E3DDD0]'
      } ${hideOnMobile ? 'hidden md:flex' : 'flex'} items-center justify-between h-16 px-4 md:px-7`}
    >
      {/* Left: Mobile hamburger & Desktop Brand */}
      <div className="flex items-center space-x-3 z-10">
        {onMenuToggle && (
          <button
            type="button"
            onClick={onMenuToggle}
            className="rounded-xl p-2 text-[#263746] hover:bg-[#DCE7DF]/60 transition md:hidden cursor-pointer"
            aria-label="Toggle Navigation"
          >
            {isSidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        )}

        <div className="hidden md:block">
          <BrandLogo linkHref={isAuthenticated ? '/dashboard' : '/'} size="md" />
        </div>
      </div>

      {/* Centered Goreflexa. wordmark on mobile matching Reference 1 & 2 */}
      <div className="md:hidden absolute left-1/2 -translate-x-1/2 flex items-center justify-center">
        <BrandLogo linkHref={isAuthenticated ? '/dashboard' : '/'} size="md" />
      </div>

      {/* Right actions */}
      {isAuthenticated && user ? (
        <div className="flex items-center space-x-2 sm:space-x-3 z-10">
          {isMessagesPage ? (
            <button
              type="button"
              data-testid="navbar-messages-search-btn"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('goreflexa_focus_messages_search'));
                }
              }}
              className="rounded-xl p-2 text-[#263746] transition hover:bg-[#DCE7DF]/60 cursor-pointer"
              title="Search Messages, Huddles, Friends, or Calls"
              aria-label="Search Messages"
            >
              <Search className="h-5 w-5" />
            </button>
          ) : (
            <div
              data-testid="navbar-honor-points"
              className="hidden sm:flex items-center space-x-1.5 rounded-full border border-[#DCE7DF] bg-[#DCE7DF]/55 px-3 py-1 text-xs font-bold text-[#174F4B] shrink-0"
            >
              <Award className="h-3.5 w-3.5 text-[#174F4B] shrink-0" />
              <span className="font-extrabold">{hpPoints}</span>
              <span className="text-[#263746]/80">Honor Score</span>
            </div>
          )}

          {/* Notification Bell with emerald/teal indicator dot */}
          <Link
            href="/notifications"
            onClick={() => {
              if (unreadNotifCount > 0) {
                setUnreadNotifCount(0);
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(
                    new CustomEvent('goreflexa_unread_notifications_changed', { detail: { count: 0 } })
                  );
                }
              }
            }}
            className="relative rounded-xl p-2 text-[#263746] transition hover:bg-[#DCE7DF]/60"
            title="Habit Reminders & Notifications"
            data-testid="navbar-notifications-link"
          >
            <Bell className="h-5 w-5 stroke-[2px]" />
            {unreadNotifCount > 0 && (
              <span
                data-testid="navbar-unread-badge"
                className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-[#174F4B] ring-2 ring-[#FAF7F0]"
              />
            )}
          </Link>

          {/* Profile Avatar (shown on Social Feed & Desktop) */}
          <Link
            href="/profile"
            data-testid="navbar-profile-link"
            data-has-moment={hasOwnMoment ? 'true' : 'false'}
            title={hasOwnMoment ? 'View Profile · Active Moment' : 'Go to Profile'}
            className={`${
              showAvatarOnMobile || isFeedPage ? 'flex' : 'hidden md:flex'
            } items-center space-x-2 rounded-full p-0.5 transition hover:bg-[#DCE7DF]/50`}
          >
            <div
              className={`relative h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${
                hasOwnMoment
                  ? 'p-[2px] bg-gradient-to-tr from-[#174F4B] via-[#34A88B] to-[#E59A3C]'
                  : 'border border-[#E3DDD0] bg-[#DCE7DF]'
              }`}
            >
              <div className="h-full w-full rounded-full overflow-hidden bg-[#FAF7F0]">
                <img
                  src={getMediaUrl(user.avatar) || getDefaultAvatar(user.name)}
                  alt={user.name}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(user.name);
                  }}
                />
              </div>
            </div>
            <span className="hidden text-sm font-semibold text-[#263746] lg:block max-w-[120px] truncate pr-1.5">
              {user.name}
            </span>
          </Link>
        </div>
      ) : (
        <div className="flex items-center space-x-2.5 z-10">
          <Link
            href="/login"
            className="rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#263746] hover:bg-[#DCE7DF]/60 transition"
          >
            Log In
          </Link>
          <Link
            href="/register"
            className="rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-3.5 py-2 text-xs sm:text-sm font-bold text-[#FAF7F0] transition"
          >
            Get Started
          </Link>
        </div>
      )}
    </header>
  );
};
