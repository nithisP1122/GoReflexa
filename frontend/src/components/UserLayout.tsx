'use client';

import React, { useState } from 'react';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';

interface UserLayoutProps {
  children: React.ReactNode;
  maxWidth?: string;
  noPadding?: boolean;
  hideMobileChrome?: boolean;
  showAvatarOnMobile?: boolean;
}

export const UserLayout: React.FC<UserLayoutProps> = ({
  children,
  maxWidth = 'max-w-7xl',
  noPadding = false,
  hideMobileChrome = false,
  showAvatarOnMobile = false,
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#263746] flex flex-col font-sans transition-colors duration-150 overflow-x-clip">
      <Navbar
        onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)}
        isSidebarOpen={isSidebarOpen}
        hideOnMobile={hideMobileChrome}
        showAvatarOnMobile={showAvatarOnMobile}
      />

      <div
        className={`flex flex-1 w-full ${
          hideMobileChrome
            ? 'min-h-[100dvh] md:min-h-[calc(100vh-4rem)]'
            : 'min-h-[calc(100vh-4rem)]'
        }`}
      >
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main
          className={`flex-1 min-w-0 ${
            hideMobileChrome
              ? 'p-0 md:p-6 lg:p-8 md:pb-8'
              : noPadding
              ? 'p-0 pb-24 md:pb-0'
              : 'p-4 sm:p-6 lg:p-8 pb-28 md:pb-8'
          } ${maxWidth} mx-auto w-full`}
        >
          {children}
        </main>
      </div>
    </div>
  );
};
