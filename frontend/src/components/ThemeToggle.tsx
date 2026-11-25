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
      <div className={`inline-flex items-center p-1 rounded-2xl bg-[#141416] border border-[#2C2D31] ${className}`}>
        <button
          type="button"
          onClick={() => setTheme('light')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
            theme === 'light'
              ? 'bg-[#A63D46] text-white shadow-xs'
              : 'text-[#8A8D93] hover:text-white'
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
              ? 'bg-[#A63D46] text-white shadow-xs'
              : 'text-[#8A8D93] hover:text-white'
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
              ? 'bg-[#A63D46] text-white shadow-xs'
              : 'text-[#8A8D93] hover:text-white'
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
          className="flex items-center space-x-2 px-3 py-2 rounded-xl bg-[#141416] border border-[#2C2D31] text-xs font-bold text-white hover:bg-[#1A1A1D] transition"
          aria-expanded={isOpen}
          aria-label="Change theme"
        >
          {resolvedTheme === 'dark' ? (
            <Moon className="h-4 w-4 text-[#A63D46]" />
          ) : (
            <Sun className="h-4 w-4 text-[#A63D46]" />
          )}
          <span className="capitalize">{theme}</span>
          <ChevronDown className="h-3 w-3 opacity-60 text-[#8A8D93]" />
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-1.5 w-36 rounded-2xl bg-[#141416] border border-[#2C2D31] shadow-2xl p-1.5 z-50 animate-in fade-in">
            <button
              onClick={() => {
                setTheme('light');
                setIsOpen(false);
              }}
              className={`w-full flex items-center space-x-2 px-3 py-2 rounded-xl text-xs font-semibold text-left transition ${
                theme === 'light'
                  ? 'bg-[#A63D46] text-white'
                  : 'text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white'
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
                  ? 'bg-[#A63D46] text-white'
                  : 'text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white'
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
                  ? 'bg-[#A63D46] text-white'
                  : 'text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white'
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
      className={`h-9 w-9 rounded-xl border border-[#2C2D31] bg-[#141416] hover:bg-[#1A1A1D] text-[#8A8D93] hover:text-white flex items-center justify-center transition active:scale-95 shadow-xs ${className}`}
      aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
      title={`Current: ${theme} mode (Click to toggle)`}
    >
      {resolvedTheme === 'dark' ? (
        <Sun className="h-4 w-4 text-[#A63D46] animate-in spin-in-180 duration-200" />
      ) : (
        <Moon className="h-4 w-4 text-[#A63D46] animate-in spin-in-180 duration-200" />
      )}
    </button>
  );
};
