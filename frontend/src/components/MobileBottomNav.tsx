'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { MessageCircle, Home, CalendarCheck, User, Compass } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { messageService } from '../services/messageService';
import { createRealtimeSubscription } from '../utils/realtimeClient';
import { getShellBootstrap } from '../utils/shellBootstrap';

interface NavItem {
  id: string;
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  showBadge?: boolean;
}

export const MobileBottomNav: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isInActiveChat, setIsInActiveChat] = useState<boolean>(false);
  const unreadInFlightRef = useRef<boolean>(false);
  const lastUnreadFetchRef = useRef<number>(0);

  // Track if user is in an active individual conversation on /messages
  useEffect(() => {
    if (pathname !== '/messages') {
      setIsInActiveChat(false);
      return;
    }

    if (typeof document !== 'undefined') {
      setIsInActiveChat(document.body.hasAttribute('data-in-chat'));
    }

    const handleChatState = (e: any) => {
      setIsInActiveChat(!!e.detail?.hasActiveChat);
    };

    window.addEventListener('goreflexa_active_chat_changed', handleChatState);
    return () => {
      window.removeEventListener('goreflexa_active_chat_changed', handleChatState);
    };
  }, [pathname]);

  // Hidden on unauthenticated pages, landing marketing pages, and companion verification
  const isAuthRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/verify-otp') ||
    pathname.startsWith('/change-password') ||
    pathname.startsWith('/payment') ||
    pathname.startsWith('/companion-verify');

  const isPublicMarketingRoute =
    pathname === '/' ||
    pathname.startsWith('/about') ||
    pathname.startsWith('/privacy') ||
    pathname.startsWith('/terms') ||
    pathname.startsWith('/faq') ||
    pathname.startsWith('/contact') ||
    pathname.startsWith('/cookie-policy') ||
    pathname.startsWith('/refund-policy');

  // Load lightweight unread messages count (visibility-aware & deduplicated)
  const loadUnreadCount = async (force = false) => {
    if (!isAuthenticated || unreadInFlightRef.current) return;
    if (!force && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (!force && now - lastUnreadFetchRef.current < 15000) return;

    unreadInFlightRef.current = true;
    lastUnreadFetchRef.current = now;
    try {
      const total = await messageService.getUnreadCount();
      setUnreadCount(total);
    } catch {
      // non-blocking
    } finally {
      unreadInFlightRef.current = false;
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }

    let isMounted = true;
    getShellBootstrap().then((boot) => {
      if (!isMounted) return;
      if (boot) {
        lastUnreadFetchRef.current = Date.now();
        setUnreadCount(boot.unreadMessagesCount);
      } else {
        loadUnreadCount(true);
      }
    });

    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadUnreadCount(false);
      }
    }, 120000);

    const handleFocusSync = () => loadUnreadCount(false);
    const handleExplicitSync = () => loadUnreadCount(true);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadUnreadCount(false);
      }
    };

    window.addEventListener('focus', handleFocusSync);
    window.addEventListener('goreflexa_unread_messages_changed', handleExplicitSync);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const uid = user?.id || (user as any)?._id;
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const sub = uid && token ? createRealtimeSubscription(uid, token) : null;
    if (sub) {
      sub.on('new_message', handleExplicitSync);
      sub.on('messages_read', handleExplicitSync);
    }

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener('focus', handleFocusSync);
      window.removeEventListener('goreflexa_unread_messages_changed', handleExplicitSync);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      sub?.disconnect();
    };
  }, [isAuthenticated, user?.id, (user as any)?._id]);

  // Keep original visibility rules cleanly preserved
  if (
    isLoading ||
    !isAuthenticated ||
    isAuthRoute ||
    isPublicMarketingRoute ||
    (pathname === '/messages' && isInActiveChat)
  ) {
    return null;
  }

  // Exact original 5-tab navigation order and names preserved
  const navItems: NavItem[] = [
    {
      id: 'messages',
      name: 'Messages',
      href: '/messages',
      icon: MessageCircle,
      showBadge: true,
    },
    {
      id: 'feed',
      name: 'Feed',
      href: '/feed',
      icon: Compass,
    },
    {
      id: 'home',
      name: 'Home',
      href: '/dashboard',
      icon: Home,
    },
    {
      id: 'habits',
      name: 'Habits',
      href: '/habits',
      icon: CalendarCheck,
    },
    {
      id: 'profile',
      name: 'Profile',
      href: '/profile',
      icon: User,
    },
  ];

  const handleItemClick = (item: NavItem, e: React.MouseEvent) => {
    if (item.href === '/messages') {
      if (pathname === '/messages') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('goreflexa_reset_messages_view'));
      } else {
        router.push('/messages');
      }
    }
  };

  return (
    <nav
      aria-label="Mobile Navigation"
      data-testid="mobile-bottom-nav"
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-[#FAF7F0] border-t border-[#E3DDD0] pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-6px_24px_rgba(38,55,70,0.08)] transition-colors duration-150"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href === '/dashboard' && pathname === '/dashboard') ||
            (item.href !== '/dashboard' && pathname.startsWith(item.href));

          return (
            <Link
              key={item.id}
              href={item.href}
              data-testid={`bottom-nav-${item.id}`}
              onClick={(e) => handleItemClick(item, e)}
              className="relative flex flex-col items-center justify-center py-1 transition-all group active:scale-95"
            >
              {/* Icon Container with Badge */}
              <div className="relative flex items-center justify-center">
                <div
                  className={`px-3.5 py-1 rounded-xl transition-all ${
                    isActive
                      ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                      : 'text-[#48565C] group-hover:text-[#263746]'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 transition-transform ${
                      isActive ? 'stroke-[2.2px]' : 'stroke-[1.8px]'
                    }`}
                  />
                </div>

                {/* Unread Messages Badge */}
                {item.showBadge && unreadCount > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#174F4B] text-[#FAF7F0] text-[9px] font-extrabold flex items-center justify-center shadow-xs border border-[#FAF7F0] animate-in zoom-in-50 duration-150">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </div>

              {/* Label */}
              <span
                className={`mt-0.5 text-[11px] leading-tight transition-colors ${
                  isActive
                    ? 'font-bold text-[#174F4B]'
                    : 'font-semibold text-[#48565C] group-hover:text-[#263746]'
                }`}
              >
                {item.name}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
