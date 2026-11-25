'use client';

import React, { useState } from 'react';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';

interface UserLayoutProps {
  children: React.ReactNode;
  maxWidth?: string;
  noPadding?: boolean;
}

export const UserLayout: React.FC<UserLayoutProps> = ({
  children,
  maxWidth = 'max-w-7xl',
  noPadding = false,
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#FFFFFF] flex flex-col font-sans transition-colors duration-150 overflow-x-clip">
      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1 w-full min-h-[calc(100vh-4rem)]">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main
          className={`flex-1 min-w-0 ${
            noPadding ? 'p-0 pb-20 md:pb-0' : 'p-4 sm:p-6 lg:p-8 pb-24 md:pb-8'
          } ${maxWidth} mx-auto w-full`}
        >
          {children}
        </main>
      </div>
    </div>
  );
};
