'use client';

import React from 'react';
import Link from 'next/link';
import { useAdminAuth } from '../context/AdminAuthContext';
import { Menu, X, ExternalLink } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { BrandLogo } from './BrandLogo';
import { getMediaUrl, getDefaultAvatar } from '../utils/media';

interface AdminNavbarProps {
  onMenuToggle?: () => void;
  isSidebarOpen?: boolean;
}

export const AdminNavbar: React.FC<AdminNavbarProps> = ({ onMenuToggle, isSidebarOpen }) => {
  const { admin, isAuthenticated } = useAdminAuth();

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-[#2C2D31] bg-[#0B0B0C]/95 px-4 backdrop-blur-md transition-colors duration-150 md:px-8 font-sans">
      {/* Brand & Mobile toggle */}
      <div className="flex items-center space-x-3">
        {onMenuToggle && (
          <button
            onClick={onMenuToggle}
            className="rounded-xl p-2 text-[#8A8D93] hover:bg-[#141416] hover:text-white md:hidden"
            aria-label="Toggle Admin Navigation"
          >
            {isSidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        )}

        <BrandLogo linkHref="/dashboard" size="md" subtitle="Admin Portal" />
      </div>

      {/* Admin Profile & Actions */}
      <div className="flex items-center space-x-3 sm:space-x-4">
        {/* Admin Theme Toggle */}
        <ThemeToggle variant="icon" />

        {isAuthenticated && admin ? (
          <>
            <a
              href={process.env.NEXT_PUBLIC_CLIENT_URL || 'https://app.goreflexa.com'}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:flex items-center space-x-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-1.5 text-xs font-semibold text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white hover:border-[#A63D46]/30 transition"
            >
              <span>Open User App</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#8A8D93]" />
            </a>

            <Link
              href="/profile"
              className="flex items-center space-x-2 border-l border-[#2C2D31] pl-3 sm:pl-4 hover:opacity-85 transition group"
              title="View Admin Profile"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2E3036] border border-[#2C2D31] group-hover:border-[#A63D46]/50 overflow-hidden">
                <img
                  src={getMediaUrl(admin.avatar) || getDefaultAvatar(admin.name)}
                  alt={admin.name}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(admin.name);
                  }}
                />
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-bold text-white group-hover:text-[#A63D46] transition">{admin.name}</p>
                <p className="text-[10px] font-semibold text-[#8A8D93] uppercase">Admin Member</p>
              </div>
            </Link>
          </>
        ) : (
          <Link
            href="/login"
            className="rounded-xl bg-[#A63D46] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#B64B54] transition"
          >
            Admin Login
          </Link>
        )}
      </div>
    </header>
  );
};
