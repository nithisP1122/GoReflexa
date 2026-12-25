'use client';

import React from 'react';
import Link from 'next/link';

interface BrandLogoProps {
  variant?: 'icon' | 'full' | 'inline';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  linkHref?: string;
  subtitle?: string;
  showText?: boolean;
  hideTextOnMobile?: boolean;
  invert?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'inline',
  size = 'md',
  className = '',
  linkHref,
  subtitle,
  showText = true,
  hideTextOnMobile = false,
  invert = false,
}) => {
  const sizeMap = {
    sm: { icon: 'h-7 w-7', text: 'text-lg', sub: 'text-[9px]' },
    md: { icon: 'h-8 w-8', text: 'text-[22px]', sub: 'text-[10px]' },
    lg: { icon: 'h-11 w-11', text: 'text-2xl', sub: 'text-xs' },
    xl: { icon: 'h-14 w-14', text: 'text-3xl', sub: 'text-xs' },
  };

  const selectedSize = sizeMap[size] || sizeMap.md;

  const content = (
    <div className={`inline-flex items-center space-x-2 select-none ${className}`}>
      {variant === 'icon' && (
        <div
          className={`relative ${selectedSize.icon} flex items-center justify-center shrink-0 rounded-xl overflow-hidden bg-[#174F4B] p-1`}
        >
          <img
            src="/icon-192.png"
            alt="GoReflexa Brand Logo"
            className="h-full w-full object-contain"
            loading="eager"
          />
        </div>
      )}

      {showText && variant !== 'icon' && (
        <div className={`flex flex-col leading-none ${hideTextOnMobile ? 'hidden md:flex' : ''}`}>
          <span
            className={`${selectedSize.text} font-extrabold tracking-tight ${
              invert ? 'text-[#FAF7F0]' : 'text-[#263746]'
            }`}
          >
            Goreflexa<span className={invert ? 'text-[#89C4BD]' : 'text-[#174F4B]'}>.</span>
          </span>
          {subtitle && (
            <span
              className={`${selectedSize.sub} font-bold uppercase tracking-wider ${
                invert ? 'text-[#DCE7DF]' : 'text-[#48565C]'
              } mt-0.5`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (linkHref) {
    return (
      <Link href={linkHref} className="hover:opacity-90 transition duration-150" title="GoReflexa">
        {content}
      </Link>
    );
  }

  return content;
};

export default BrandLogo;
