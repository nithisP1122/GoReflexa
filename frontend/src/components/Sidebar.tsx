'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CheckCircle2,
  Users2,
  Bell,
  User,
  Settings,
  LogOut,
  MessageSquare,
  Award,
  Compass,
  AlarmClock,
  Hash,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getMediaUrl, getDefaultAvatar } from '../utils/media';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const pathname = usePathname();
  const { logout, user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [messagesTabParam, setMessagesTabParam] = useState<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncTab = () => {
      const params = new URLSearchParams(window.location.search);
      setMessagesTabParam(params.get('tab') || '');
    };
    syncTab();
    window.addEventListener('popstate', syncTab);
    return () => window.removeEventListener('popstate', syncTab);
  }, [pathname]);

  useEffect(() => {
    const handleCount = (e: any) => {
      if (typeof e.detail?.count === 'number') {
        setUnreadCount(e.detail.count);
      }
    };
    window.addEventListener('goreflexa_unread_notifications_changed', handleCount);
    return () => {
      window.removeEventListener('goreflexa_unread_notifications_changed', handleCount);
    };
  }, []);

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'My Habits', href: '/habits', icon: CheckCircle2 },
    { name: 'Social Feed', href: '/feed', icon: Compass },
    { name: 'Messages', href: '/messages', icon: MessageSquare },
    { name: 'Huddles', href: '/messages?tab=huddles', icon: Users },
    { name: 'Friends', href: '/friends', icon: Users2 },
    { name: 'Notifications', href: '/notifications', icon: Bell, badge: unreadCount },
    { name: 'Profile', href: '/profile', icon: User },
    { name: 'Settings', href: '/settings', icon: Settings },
  ];

  const hpPoints = user?.hpPoints ?? user?.honorPoints ?? 0;

  const sidebarContent = (
    <div className="flex h-full min-h-0 flex-col justify-between overflow-hidden border-r border-[#2C2D31] bg-[#0B0B0C] p-4 font-sans transition-colors duration-150">
      <div className="flex-1 min-h-0 space-y-5 overflow-y-auto pr-1">
        {/* User mini status card (no subscription / membership gates) */}
        {user && (
          <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-3.5 shadow-sm transition-colors duration-150">
            <div className="flex items-center space-x-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2E3036] font-bold text-white shadow-xs overflow-hidden border border-[#2C2D31] shrink-0">
                <img
                  src={getMediaUrl(user.avatar) || getDefaultAvatar(user.name)}
                  alt={user.name}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(user.name);
                  }}
                />
              </div>
              <div className="overflow-hidden min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{user.name}</p>
                <div className="flex items-center space-x-1 text-xs text-[#C77D84] font-medium">
                  <Award className="h-3.5 w-3.5 text-[#A63D46]" />
                  <span>{hpPoints} Honor Points</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Section */}
        <div className="space-y-1">
          <div className="px-2 pb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5A5D64]">
              Platform Navigation
            </span>
          </div>
          <nav className="space-y-1">
            {navigation.map((item) => {
              const isProfileItem = item.href === '/profile';
              const isMessagesItem = item.href === '/messages';
              const isHuddlesItem = item.href === '/messages?tab=huddles';
              const isActive = isProfileItem
                ? pathname === '/profile'
                : isHuddlesItem
                ? pathname.startsWith('/communities') ||
                  (pathname.startsWith('/messages') &&
                    (messagesTabParam === 'huddles' || messagesTabParam === 'communities'))
                : isMessagesItem
                ? pathname.startsWith('/messages') &&
                  messagesTabParam !== 'huddles' &&
                  messagesTabParam !== 'communities'
                : pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));

              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={onClose}
                  className={`group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-[#A63D46]/15 text-white border-l-2 border-[#A63D46]'
                      : 'text-[#8A8D93] hover:bg-[#141416] hover:text-white'
                  }`}
                >
                  <span className="flex items-center space-x-3">
                    <Icon
                      className={`h-4 w-4 transition-transform ${
                        isActive ? 'text-[#C77D84]' : 'text-[#8A8D93] group-hover:text-white'
                      }`}
                    />
                    <span>{item.name}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#A63D46] px-1.5 text-[10px] font-bold text-white">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom utilities — always pinned at bottom of viewport */}
      <div className="shrink-0 space-y-3 pt-4 border-t border-[#2C2D31]">
        <button
          onClick={logout}
          className="group flex w-full items-center space-x-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#8A8D93] transition hover:bg-[#A63D46]/15 hover:text-[#D48A90]"
        >
          <LogOut className="h-4 w-4 text-[#8A8D93] group-hover:text-[#D48A90] transition-colors" />
          <span>Log Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Layout Spacer (reserves exact 256px sidebar width in flex flow) */}
      <div className="hidden md:block md:w-64 shrink-0" aria-hidden="true" />

      {/* Desktop Sidebar (Viewport-locked fixed position — never scrolls away with page content) */}
      <aside
        data-testid="desktop-sidebar"
        className="hidden md:flex md:flex-col md:fixed md:top-16 md:left-0 md:bottom-0 md:h-[calc(100vh-4rem)] md:w-64 md:z-20 shrink-0"
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer (Collapsible) */}
      {isOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-[#0B0B0C]/80 backdrop-blur-sm transition-opacity"
            onClick={onClose}
          />
          <div className="fixed inset-y-0 left-0 w-72 shadow-2xl animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
