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
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'inline',
  size = 'md',
  className = '',
  linkHref,
  subtitle,
  showText = true,
  hideTextOnMobile = false,
}) => {
  const sizeMap = {
    sm: { icon: 'h-7 w-7', text: 'text-base', sub: 'text-[9px]' },
    md: { icon: 'h-9 w-9', text: 'text-xl', sub: 'text-[10px]' },
    lg: { icon: 'h-12 w-12', text: 'text-2xl', sub: 'text-xs' },
    xl: { icon: 'h-16 w-16', text: 'text-3xl', sub: 'text-xs' },
  };

  const selectedSize = sizeMap[size] || sizeMap.md;

  const content = (
    <div className={`inline-flex items-center space-x-2.5 select-none ${className}`}>
      {/* Icon Mark – Official Black & Grey Emblem */}
      <div
        className={`relative ${selectedSize.icon} flex items-center justify-center shrink-0 rounded-xl overflow-hidden`}
      >
        <img
          src="/icon-192.png"
          alt="GoReflexa Brand Logo"
          className="h-full w-full object-contain filter drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]"
          loading="eager"
        />
      </div>

      {/* Brand Typography matching approved GoReflexa branding */}
      {showText && variant !== 'icon' && (
        <div className={`flex flex-col leading-none ${hideTextOnMobile ? 'hidden md:flex' : ''}`}>
          <span className={`${selectedSize.text} font-black tracking-tight`}>
            <span className="text-[#8A8D93]">Go</span>
            <span className="text-white">Reflexa</span>
          </span>
          {subtitle && (
            <span
              className={`${selectedSize.sub} font-bold uppercase tracking-wider text-[#8A8D93] mt-0.5`}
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
