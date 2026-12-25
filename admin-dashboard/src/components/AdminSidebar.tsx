'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  ShieldCheck,
  Users2,
  User,
  Users,
  Settings,
  LogOut,
  ShieldAlert,
  Globe,
  CreditCard,
  MessageSquare,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { getMediaUrl, getDefaultAvatar } from '../utils/media';

interface AdminSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({ isOpen, onClose }) => {
  const pathname = usePathname();
  const { logout, admin } = useAdminAuth();

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Payments & Plans', href: '/payments', icon: CreditCard },
    { name: 'Contact Queries', href: '/contact-queries', icon: MessageSquare },
    { name: 'Users & admin profile', href: '/users', icon: Users },
    { name: 'Submissions', href: '/submissions', icon: ShieldCheck },
    { name: 'Moderation & Reports', href: '/moderation', icon: ShieldAlert },
    { name: 'Communities', href: '/communities', icon: Globe },
    { name: 'Admin Members', href: '/members', icon: Users2 },
    { name: 'Profile', href: '/profile', icon: User },
    { name: 'Settings', href: '/settings', icon: Settings },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between border-r border-[#2C2D31] bg-[#0B0B0C] p-4 font-sans transition-colors duration-150">
      <div className="space-y-4">
        {/* Admin info badge */}
        {admin && (
          <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-3.5 shadow-xs transition-colors duration-150">
            <div className="flex items-center space-x-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2E3036] font-bold text-white shadow-xs border border-[#2C2D31] overflow-hidden shrink-0">
                <img
                  src={getMediaUrl(admin.avatar) || getDefaultAvatar(admin.name)}
                  alt={admin.name}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(admin.name);
                  }}
                />
              </div>
              <div className="overflow-hidden">
                <p className="truncate text-xs font-bold text-white">{admin.name}</p>
                <p className="text-[10px] font-semibold text-[#8A8D93] uppercase tracking-wider">
                  Admin Member
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="px-2">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#8A8D93]">
            Administration
          </p>
        </div>

        {/* Navigation list */}
        <nav className="space-y-1">
          {navigation.map((item) => {
            const isActive =
              pathname === item.href ||
              pathname.startsWith(`${item.href}/`) ||
              pathname === `/admin${item.href}` ||
              pathname.startsWith(`/admin${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={onClose}
                className={`group flex items-center space-x-3 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-[#A63D46] text-white shadow-xs'
                    : 'text-[#8A8D93] hover:bg-[#141416] hover:text-white'
                }`}
              >
                <Icon
                  className={`h-4 w-4 transition-colors ${
                    isActive
                      ? 'text-white'
                      : 'text-[#8A8D93] group-hover:text-white'
                  }`}
                />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Logout action */}
      <div className="border-t border-[#2C2D31] pt-3">
        <button
          onClick={logout}
          className="flex w-full items-center space-x-3 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#A63D46] transition hover:bg-[#A63D46]/10"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block w-64 shrink-0 h-[calc(100vh-4rem)] sticky top-16 z-20">
        {sidebarContent}
      </aside>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
            onClick={onClose}
          />
          <div className="relative flex w-full max-w-xs flex-1 flex-col bg-[#0B0B0C] border-r border-[#2C2D31] shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
