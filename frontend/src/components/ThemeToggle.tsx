'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useTheme } from '../context/ThemeContext';
import { Sun, Moon, Laptop, ChevronDown } from 'lucide-react';

interface ThemeToggleProps {
  variant?: 'icon' | 'dropdown' | 'buttons';
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ variant = 'icon', className = '' }) => {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (variant === 'buttons') {
    return (
      <div className={`inline-flex items-center p-1 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] ${className}`}>
        <button
          type="button"
          onClick={() => setTheme('light')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
            theme === 'light'
              ? 'bg-[#174F4B] text-white shadow-xs'
              : 'text-[#48565C] hover:text-[#174F4B]'
          }`}
          aria-label="Light mode"
        >
          <Sun className="h-3.5 w-3.5" />
          <span>Light</span>
        </button>

        <button
          type="button"
          onClick={() => setTheme('dark')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
            theme === 'dark'
              ? 'bg-[#174F4B] text-white shadow-xs'
              : 'text-[#48565C] hover:text-[#174F4B]'
          }`}
          aria-label="Dark mode"
        >
          <Moon className="h-3.5 w-3.5" />
          <span>Dark</span>
        </button>

        <button
          type="button"
          onClick={() => setTheme('system')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
            theme === 'system'
              ? 'bg-[#174F4B] text-white shadow-xs'
              : 'text-[#48565C] hover:text-[#174F4B]'
          }`}
          aria-label="System mode"
        >
          <Laptop className="h-3.5 w-3.5" />
          <span>System</span>
        </button>
      </div>
    );
  }

  if (variant === 'dropdown') {
    return (
      <div className={`relative inline-block ${className}`} ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center space-x-2 px-3 py-2 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] text-xs font-bold text-[#263746] hover:bg-[#DCE7DF]/55 transition"
          aria-expanded={isOpen}
          aria-label="Change theme"
        >
          {resolvedTheme === 'dark' ? (
            <Moon className="h-4 w-4 text-[#174F4B]" />
          ) : (
            <Sun className="h-4 w-4 text-[#174F4B]" />
          )}
          <span className="capitalize">{theme}</span>
          <ChevronDown className="h-3 w-3 opacity-60 text-[#48565C]" />
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-1.5 w-36 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-2xl p-1.5 z-50 animate-in fade-in">
            <button
              onClick={() => {
                setTheme('light');
                setIsOpen(false);
              }}
              className={`w-full flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-semibold text-left transition ${
                theme === 'light'
                  ? 'bg-[#174F4B] text-white'
                  : 'text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#174F4B]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>Light Mode</span>
            </button>

            <button
              onClick={() => {
                setTheme('dark');
                setIsOpen(false);
              }}
              className={`w-full flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-semibold text-left transition ${
                theme === 'dark'
                  ? 'bg-[#174F4B] text-white'
                  : 'text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#174F4B]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>Dark Mode</span>
            </button>

            <button
              onClick={() => {
                setTheme('system');
                setIsOpen(false);
              }}
              className={`w-full flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-semibold text-left transition ${
                theme === 'system'
                  ? 'bg-[#174F4B] text-white'
                  : 'text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#174F4B]'
              }`}
            >
              <Laptop className="h-3.5 w-3.5" />
              <span>System</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // Default 'icon' button: One-click toggle with smooth icon animation
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`h-9 w-9 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] hover:bg-[#DCE7DF]/55 text-[#48565C] hover:text-[#263746] flex items-center justify-center transition active:scale-95 shadow-xs ${className}`}
      aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
      title={`Current: ${theme} mode (Click to toggle)`}
    >
      {resolvedTheme === 'dark' ? (
        <Sun className="h-4 w-4 text-[#174F4B] animate-in spin-in-180 duration-200" />
      ) : (
        <Moon className="h-4 w-4 text-[#174F4B] animate-in spin-in-180 duration-200" />
      )}
    </button>
  );
};
