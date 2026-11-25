'use client';

import React from 'react';

interface LoadingScreenProps {
  message?: string;
  fullScreen?: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  message = 'Loading GoReflexa...',
  fullScreen = true,
}) => {
  const containerClasses = fullScreen
    ? 'fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0B0C] text-white select-none px-4'
    : 'min-h-[50vh] w-full flex flex-col items-center justify-center bg-[#0B0B0C] text-white select-none px-4';

  return (
    <div className={containerClasses}>
      <div className="relative flex flex-col items-center justify-center max-w-xs text-center">
        {/* Subtle Ambient Accent Glow */}
        <div className="absolute -inset-6 rounded-full bg-gradient-to-tr from-[#A63D46]/20 via-transparent to-[#8A8D93]/10 blur-2xl pointer-events-none" />

        {/* Official GoReflexa Emblem */}
        <div className="relative h-20 w-20 sm:h-24 sm:w-24 rounded-2xl overflow-hidden flex items-center justify-center shrink-0">
          <img
            src="/icon-512.png"
            alt="GoReflexa"
            className="h-full w-full object-contain filter drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)]"
            loading="eager"
          />
        </div>

        {/* Official Brand Typography */}
        <div className="mt-4 flex flex-col items-center leading-none">
          <span className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Go<span className="text-[#8A8D93]">Reflexa</span>
          </span>
        </div>

        {/* Smooth, Sleek Loading Animation with Cherry Red and Smoke Grey accents */}
        <div className="mt-6 flex flex-col items-center w-full">
          <div className="h-1 w-36 sm:w-44 bg-[#141416] rounded-full overflow-hidden border border-[#2C2D31]/80">
            <div className="h-full w-full bg-gradient-to-r from-[#A63D46] via-[#B64B54] to-[#A63D46] rounded-full animate-pulse" />
          </div>

          {message && (
            <p className="text-xs font-semibold text-[#8A8D93] mt-3 tracking-wide">
              {message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default LoadingScreen;
