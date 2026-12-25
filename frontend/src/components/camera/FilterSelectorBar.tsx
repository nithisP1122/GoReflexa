'use client';

import React from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import {
  CAMERA_FILTERS,
  CameraFilterId,
  DEFAULT_CAMERA_FILTER_ID,
} from '../../utils/cameraFilters';

interface FilterSelectorBarProps {
  selectedFilter: CameraFilterId;
  onSelectFilter: (filterId: CameraFilterId) => void;
  /** Real preview image URL (live camera snapshot data URL or actual captured/uploaded photo URL) */
  previewSrc?: string | null;
  mirrorPreview?: boolean;
  compact?: boolean;
  disabled?: boolean;
}

export const FilterSelectorBar: React.FC<FilterSelectorBarProps> = ({
  selectedFilter,
  onSelectFilter,
  previewSrc,
  mirrorPreview = false,
  compact = false,
  disabled = false,
}) => {
  const isFiltered =
    selectedFilter !== DEFAULT_CAMERA_FILTER_ID && selectedFilter !== 'natural';

  return (
    <div
      data-testid="camera-filter-bar"
      className="w-full space-y-2 select-none"
    >
      <div className="flex items-center justify-between px-1">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#DCE7DF]/90">
          <Sparkles className="h-3 w-3 text-[#5EEAD4]" />
          <span>Makeup &amp; Beauty Filters</span>
        </span>
        {isFiltered && (
          <button
            type="button"
            data-testid="reset-filter-btn"
            disabled={disabled}
            onClick={() => onSelectFilter(DEFAULT_CAMERA_FILTER_ID)}
            className="inline-flex items-center gap-1 rounded-full bg-black/60 border border-white/20 hover:border-[#5EEAD4] px-2.5 py-0.5 text-[10px] font-bold text-[#FAF7F0] hover:text-white transition cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>Original</span>
          </button>
        )}
      </div>

      <div
        role="radiogroup"
        aria-label="Camera Makeup Filters"
        className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1 px-0.5 touch-pan-x"
      >
        {CAMERA_FILTERS.map((filter) => {
          const active =
            selectedFilter === filter.id ||
            (filter.id === 'original' && selectedFilter === 'natural');

          return (
            <button
              key={filter.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`camera-filter-${filter.id}`}
              disabled={disabled}
              onClick={() => onSelectFilter(filter.id)}
              className="flex flex-col items-center shrink-0 group cursor-pointer focus:outline-none disabled:opacity-50"
            >
              <div
                className={`relative overflow-hidden rounded-full border-2 transition-all duration-150 ${
                  compact ? 'h-12 w-12' : 'h-13 w-13 sm:h-14 sm:w-14'
                } ${
                  active
                    ? 'border-[#5EEAD4] scale-105 shadow-[0_0_14px_rgba(94,234,212,0.55)]'
                    : 'border-white/25 group-hover:border-white/60'
                } bg-[#141416] flex items-center justify-center`}
              >
                {previewSrc ? (
                  <>
                    <img
                      src={previewSrc}
                      alt={`${filter.label} filter preview`}
                      draggable={false}
                      style={{
                        filter: filter.cssFilter,
                        transform: mirrorPreview ? 'scaleX(-1)' : 'none',
                      }}
                      className="h-full w-full object-cover"
                    />
                    {filter.overlayColor && (
                      <div
                        aria-hidden="true"
                        style={{ backgroundColor: filter.overlayColor }}
                        className="pointer-events-none absolute inset-0"
                      />
                    )}
                    {filter.id !== 'original' && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: filter.accent }}
                        className="pointer-events-none absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full border border-black/70"
                      />
                    )}
                  </>
                ) : (
                  <div
                    aria-hidden="true"
                    style={{
                      background: `radial-gradient(circle at 35% 35%, ${filter.accent}66, #141416 82%)`,
                      filter: filter.cssFilter,
                    }}
                    className="h-full w-full flex items-center justify-center"
                  >
                    <span className="text-[10px] font-extrabold text-white/90">
                      {filter.id === 'original' ? 'OFF' : filter.label.slice(0, 2).toUpperCase()}
                    </span>
                  </div>
                )}
              </div>
              <span
                className={`mt-1 text-[10px] font-bold whitespace-nowrap transition-colors ${
                  active ? 'text-[#5EEAD4]' : 'text-white/80 group-hover:text-white'
                }`}
              >
                {filter.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
