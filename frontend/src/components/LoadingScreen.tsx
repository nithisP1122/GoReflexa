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
    ? 'fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F5F0E6] text-[#263746] select-none px-4'
    : 'min-h-[50vh] w-full flex flex-col items-center justify-center bg-[#F5F0E6] text-[#263746] select-none px-4';

  return (
    <div data-testid="splash-screen" className={containerClasses}>
      <div className="relative flex flex-col items-center justify-center max-w-xs text-center px-6">
        <div className="relative h-20 w-20 sm:h-24 sm:w-24 rounded-3xl overflow-hidden flex items-center justify-center shrink-0 bg-[#174F4B] border border-[#236B64]/40 shadow-[0_14px_34px_-10px_rgba(23,79,75,0.38)] p-3">
          <img
            src="/icon-192.png"
            alt="GoReflexa"
            className="h-full w-full object-contain drop-shadow-sm"
            loading="eager"
          />
        </div>

        <div className="mt-4 flex items-center justify-center leading-none">
          <span className="text-[28px] sm:text-3xl font-extrabold tracking-tight text-[#263746]">
            Goreflexa<span className="text-[#174F4B]">.</span>
          </span>
        </div>

        <div className="mt-6 flex flex-col items-center w-full">
          <div className="h-2 w-44 sm:w-52 bg-[#DCE7DF] border border-[#C8D7CD] rounded-full overflow-hidden">
            <div className="h-full w-2/3 bg-[#174F4B] rounded-full animate-pulse" />
          </div>

          {message && (
            <p className="text-xs sm:text-sm font-semibold text-[#263746] mt-3.5 tracking-normal">
              {message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default LoadingScreen;
