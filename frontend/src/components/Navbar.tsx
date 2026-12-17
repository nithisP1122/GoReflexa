'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { Bell, Award, Menu, X, User as UserIcon, LogOut, Sparkles, Settings, Search } from 'lucide-react';
import { getMediaUrl, getDefaultAvatar } from '../utils/media';
import { BrandLogo } from './BrandLogo';
import api from '../services/api';
import { createRealtimeSubscription } from '../utils/realtimeClient';

interface NavbarProps {
  onMenuToggle?: () => void;
  isSidebarOpen?: boolean;
  hideOnMobile?: boolean;
}

const HABIT_NOTIFICATION_TYPES = new Set([
  'habit',
  'alarm',
  'goal',
  'proof_submitted',
  'proof_approved',
  'proof_rejected',
  'achievement',
]);

export const Navbar: React.FC<NavbarProps> = ({
  onMenuToggle,
  isSidebarOpen,
  hideOnMobile = false,
}) => {
  const pathname = usePathname();
  const { user, logout, isAuthenticated } = useAuth();
  const [dropdownOpen, setDropdownOpen] = React.useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = React.useState(0);
  const pathnameRef = React.useRef(pathname);
  pathnameRef.current = pathname;

  const hpPoints = user?.hpPoints ?? user?.honorPoints ?? 0;
  const isMessagesPage = pathname === '/messages' || Boolean(pathname?.startsWith('/messages/'));

  // Fetch unread notification count & subscribe to live realtime notifications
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

    fetchUnread();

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
      const isHabitReminder =
        payload?.notification?.metadata?.isHabitReminder === true ||
        (incomingType && HABIT_NOTIFICATION_TYPES.has(incomingType));
      if (!isHabitReminder) return;

      // If user is already viewing /notifications, keep badge cleared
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

  return (
    <header
      data-testid="app-navbar"
      className={`sticky top-0 z-30 h-16 w-full items-center justify-between border-b border-[#2C2D31] bg-[#0B0B0C]/90 px-4 backdrop-blur-md transition-colors duration-150 md:px-8 ${
        hideOnMobile ? 'hidden md:flex' : 'flex'
      }`}
    >
      {/* Left: Mobile hamburger & Brand */}
      <div className="flex items-center space-x-3">
        {onMenuToggle && (
          <button
            onClick={onMenuToggle}
            className="rounded-xl p-2 text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white transition md:hidden"
            aria-label="Toggle Navigation"
          >
            {isSidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        )}

        <BrandLogo linkHref={isAuthenticated ? '/dashboard' : '/'} size="md" hideTextOnMobile />
      </div>

      {/* Right: Gamification stats, Theme Toggle, & Profile */}
      {isAuthenticated && user ? (
        <div className="flex items-center space-x-2 sm:space-x-3.5">
          {/* On Messages page: hide Honor Points from top bar and show quick Search icon */}
          {isMessagesPage ? (
            <button
              type="button"
              data-testid="navbar-messages-search-btn"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('goreflexa_focus_messages_search'));
                }
              }}
              className="rounded-xl p-2 text-[#8A8D93] transition hover:bg-[#1A1A1D] hover:text-white cursor-pointer"
              title="Search Messages, Huddles, Friends, or Calls"
              aria-label="Search Messages"
            >
              <Search className="h-5 w-5" />
            </button>
          ) : (
            /* Dynamic Honor Points Compact Badge (preserved on all non-Messages pages) */
            <div
              data-testid="navbar-honor-points"
              className="flex items-center space-x-1.5 rounded-full border border-[#2C2D31] bg-[#141416] px-2.5 sm:px-3 py-1 text-xs font-bold text-[#C77D84] shadow-xs shrink-0"
            >
              <Award className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#A63D46] shrink-0" />
              <span className="text-white font-extrabold">{hpPoints}</span>
              <span className="hidden sm:inline text-[#8A8D93]">Honor Points</span>
              <span className="sm:hidden text-[10px] text-[#8A8D93]">HP</span>
            </div>
          )}

          {/* Notifications Link (Clears badge immediately upon clicking to view) */}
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
            className="relative rounded-xl p-2 text-[#8A8D93] transition hover:bg-[#1A1A1D] hover:text-white"
            title="Habit Reminders & Notifications"
            data-testid="navbar-notifications-link"
          >
            <Bell className="h-5 w-5" />
            {unreadNotifCount > 0 && (
              <span
                data-testid="navbar-unread-badge"
                className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#A63D46] px-1 text-[10px] font-black text-white shadow-xs"
              >
                {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
              </span>
            )}
          </Link>

          {/* User Menu Dropdown */}
          <div className="relative">
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center space-x-2.5 rounded-full p-1 ring-2 ring-transparent transition hover:ring-[#A63D46]/40 focus:outline-none"
            >
              <div className="h-8 w-8 rounded-full overflow-hidden border border-[#2C2D31] flex items-center justify-center bg-[#2E3036]">
                <img
                  src={getMediaUrl(user.avatar) || getDefaultAvatar(user.name)}
                  alt={user.name}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(user.name);
                  }}
                />
              </div>
              <span className="hidden text-sm font-semibold text-white md:block">{user.name}</span>
            </button>

            {dropdownOpen && (
              <div
                className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#2C2D31] bg-[#141416] p-2 shadow-2xl transition-all z-50 animate-in fade-in"
                onClick={() => setDropdownOpen(false)}
              >
                <div className="border-b border-[#2C2D31] px-3 py-2.5">
                  <p className="text-sm font-bold text-white truncate">{user.name}</p>
                  <p className="truncate text-xs text-[#8A8D93]">@{user.username}</p>
                </div>

                <div className="py-1.5 space-y-0.5">
                  <Link
                    href="/profile"
                    className="flex items-center space-x-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white transition"
                  >
                    <UserIcon className="h-4 w-4 text-[#5A5D64]" />
                    <span>Profile</span>
                  </Link>

                  <Link
                    href="/dashboard"
                    className="flex items-center space-x-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white transition"
                  >
                    <Sparkles className="h-4 w-4 text-[#5A5D64]" />
                    <span>Dashboard</span>
                  </Link>

                  <Link
                    href="/settings"
                    className="flex items-center space-x-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white transition"
                  >
                    <Settings className="h-4 w-4 text-[#5A5D64]" />
                    <span>Settings</span>
                  </Link>
                </div>

                <div className="border-t border-[#2C2D31] pt-1.5">
                  <button
                    onClick={logout}
                    className="flex w-full items-center space-x-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#D48A90] hover:bg-[#A63D46]/15 transition"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Log Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center space-x-3">
          <Link
            href="/login"
            className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-[#8A8D93] hover:text-white hover:bg-[#1A1A1D] transition"
          >
            Log In
          </Link>
          <Link
            href="/register"
            className="rounded-xl bg-[#A63D46] hover:bg-[#B64B54] px-4 py-2 text-xs sm:text-sm font-bold text-white transition"
          >
            Get Started
          </Link>
        </div>
      )}
    </header>
  );
};
