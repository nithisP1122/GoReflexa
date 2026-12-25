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
  CreditCard,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getMediaUrl, getDefaultAvatar } from '../utils/media';
import { BrandLogo } from './BrandLogo';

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
    { name: 'Home Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'My Habits', href: '/habits', icon: CheckCircle2 },
    { name: 'Social Feed', href: '/feed', icon: Compass },
    { name: 'Messages', href: '/messages', icon: MessageSquare },
    { name: 'Huddles', href: '/messages?tab=huddles', icon: Users },
    { name: 'Friends', href: '/friends', icon: Users2 },
    { name: 'Notifications', href: '/notifications', icon: Bell, badge: unreadCount },
    { name: 'Membership', href: '/payment', icon: CreditCard },
    { name: 'Profile', href: '/profile', icon: User },
    { name: 'Settings', href: '/settings', icon: Settings },
  ];

  const hpPoints = user?.hpPoints ?? user?.honorPoints ?? 0;

  const sidebarContent = (
    <div className="flex h-full min-h-0 flex-col justify-between overflow-hidden border-r border-[#E3DDD0] bg-[#FAF7F0] p-4 font-sans transition-colors duration-150 pt-safe pb-safe">
      <div className="flex-1 min-h-0 space-y-5 overflow-y-auto pr-1">
        {/* Mobile drawer top header */}
        <div className="flex items-center justify-between md:hidden pb-1">
          <BrandLogo linkHref="/dashboard" size="sm" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Menu"
            className="rounded-xl p-1.5 text-[#48565C] hover:bg-[#DCE7DF]/60 hover:text-[#263746]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* User mini status card */}
        {user && (
          <Link
            href="/profile"
            onClick={onClose}
            className="block rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5 shadow-subtle hover:border-[#174F4B]/30 transition"
          >
            <div className="flex items-center space-x-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#DCE7DF] font-bold text-[#263746] overflow-hidden border-2 border-[#FAF7F0] shadow-xs shrink-0">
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
                <p className="truncate text-sm font-bold text-[#263746]">{user.name}</p>
                <div className="flex items-center space-x-1 text-xs text-[#174F4B] font-semibold mt-0.5">
                  <Award className="h-3.5 w-3.5 text-[#174F4B]" />
                  <span>{hpPoints} Honor Score</span>
                </div>
              </div>
            </div>
          </Link>
        )}

        {/* Navigation Section */}
        <div className="space-y-1">
          <div className="px-2 pb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#48565C]">
              GoReflexa Menu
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
                      ? 'bg-[#174F4B] text-[#FAF7F0] shadow-subtle'
                      : 'text-[#263746] hover:bg-[#DCE7DF]/65 hover:text-[#174F4B]'
                  }`}
                >
                  <span className="flex items-center space-x-3">
                    <Icon
                      className={`h-4 w-4 transition-transform ${
                        isActive ? 'text-[#FAF7F0]' : 'text-[#48565C] group-hover:text-[#174F4B]'
                      }`}
                    />
                    <span>{item.name}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span
                      className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold ${
                        isActive ? 'bg-[#FAF7F0] text-[#174F4B]' : 'bg-[#174F4B] text-[#FAF7F0]'
                      }`}
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom Sign Out */}
      <div className="shrink-0 space-y-2 pt-4 border-t border-[#E3DDD0]">
        <button
          onClick={logout}
          className="group flex w-full items-center space-x-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#48565C] transition hover:bg-[#DCE7DF]/60 hover:text-[#263746] cursor-pointer"
        >
          <LogOut className="h-4 w-4 text-[#48565C] group-hover:text-[#174F4B] transition-colors" />
          <span>Log Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="hidden md:block md:w-64 shrink-0" aria-hidden="true" />

      <aside
        data-testid="desktop-sidebar"
        className="hidden md:flex md:flex-col md:fixed md:top-16 md:left-0 md:bottom-0 md:h-[calc(100vh-4rem)] md:w-64 md:z-20 shrink-0"
      >
        {sidebarContent}
      </aside>

      {isOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-[#263746]/40 backdrop-blur-sm transition-opacity"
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
