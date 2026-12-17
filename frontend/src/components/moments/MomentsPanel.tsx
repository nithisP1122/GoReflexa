'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, ChevronDown, ChevronUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { storyService, StoryGroup } from '../../services/storyService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface MomentsPanelProps {
  onOpenCaptureMoment: () => void;
  onOpenMomentViewer: (group: StoryGroup, allGroups: StoryGroup[]) => void;
  viewedMomentIds?: Set<string>;
}

export const MomentsPanel: React.FC<MomentsPanelProps> = ({
  onOpenCaptureMoment,
  onOpenMomentViewer,
  viewedMomentIds,
}) => {
  const { user } = useAuth();
  const [momentGroups, setMomentGroups] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [hasInteractedWithSwipe, setHasInteractedWithSwipe] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const currentUserId = user?.id || (user as any)?._id || '';

  const loadMoments = useCallback(async () => {
    try {
      setLoading(true);
      const res = await storyService.getActiveStories();
      if (res.success && res.data) {
        setMomentGroups(res.data.storyGroups || []);
      }
    } catch {
      // Non-blocking: feed remains usable even if Moments fetch fails temporarily
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMoments();
    const handleRefresh = () => loadMoments();
    window.addEventListener('goreflexa_moment_created', handleRefresh);
    window.addEventListener('goreflexa_story_created', handleRefresh);
    window.addEventListener('goreflexa_moment_updated', handleRefresh);
    return () => {
      window.removeEventListener('goreflexa_moment_created', handleRefresh);
      window.removeEventListener('goreflexa_story_created', handleRefresh);
      window.removeEventListener('goreflexa_moment_updated', handleRefresh);
    };
  }, [loadMoments]);

  // Compute effective unseen/viewed status reflecting locally viewed Moments immediately
  const normalizedGroups: StoryGroup[] = momentGroups.map((group) => {
    if (!viewedMomentIds || viewedMomentIds.size === 0) return group;
    const updatedItems = group.stories.map((item) =>
      viewedMomentIds.has(item._id) ? { ...item, hasViewed: true } : item
    );
    const hasUnviewed = updatedItems.some((item) => !item.hasViewed);
    return {
      ...group,
      stories: updatedItems,
      hasUnviewed,
    };
  });

  // Top section: all unseen Moments (gradient ring); Bottom section: viewed Moments (smaller, subtle)
  const unseenGroups = normalizedGroups.filter((g) => g.stories.length > 0 && g.hasUnviewed);
  const viewedGroups = normalizedGroups.filter((g) => g.stories.length > 0 && !g.hasUnviewed);
  const orderedGroups = [...unseenGroups, ...viewedGroups];

  const updateScrollIndicators = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setCanScrollUp(el.scrollTop > 12);
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 12);
  }, []);

  useEffect(() => {
    updateScrollIndicators();
    const timer = setTimeout(updateScrollIndicators, 150);
    window.addEventListener('resize', updateScrollIndicators);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updateScrollIndicators);
    };
  }, [updateScrollIndicators, unseenGroups.length, viewedGroups.length, loading]);

  const handleScrollStep = (direction: 'up' | 'down') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollBy({
      top: direction === 'down' ? 180 : -180,
      behavior: 'smooth',
    });
  };

  // Support both tap and deliberate horizontal swipe on a Moment item to open full-view viewer
  const handleItemTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    }
  };

  const handleItemTouchEnd = (e: React.TouchEvent, group: StoryGroup) => {
    if (!touchStartRef.current || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    // Open Moment smoothly on deliberate horizontal swipe without interfering with vertical scroll
    if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      setHasInteractedWithSwipe(true);
      onOpenMomentViewer(group, orderedGroups);
    }
  };

  const handleCaptureTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      setHasInteractedWithSwipe(true);
      onOpenCaptureMoment();
    }
  };

  const getFirstLabel = (group: StoryGroup) => {
    if (group.user._id === currentUserId) return 'You';
    return (group.user.name || group.user.username || 'Member').split(' ')[0];
  };

  return (
    <aside
      aria-label="Moments"
      data-testid="moments-vertical-panel"
      className="relative flex flex-col w-[88px] sm:w-[116px] md:w-[132px] lg:w-[144px] shrink-0 border-r border-[#2C2D31] bg-[#0F0F12]/90 select-none h-[calc(100dvh-4rem-4rem)] md:h-[calc(100vh-4rem)] sticky top-16"
    >
      {/* Top Panel Title */}
      <div className="px-2 pt-3 pb-2 text-center border-b border-[#2C2D31]/70 shrink-0">
        <span className="text-[11px] sm:text-xs font-extrabold tracking-wide uppercase text-white">
          Moments
        </span>
      </div>

      {/* Scroll Up Arrow Indicator */}
      {canScrollUp && (
        <button
          type="button"
          onClick={() => handleScrollStep('up')}
          aria-label="Scroll Moments up"
          className="absolute top-11 left-1/2 -translate-x-1/2 z-20 h-6 w-6 rounded-full bg-[#141416]/95 border border-[#2C2D31] text-[#E5A3A9] hover:text-white hover:border-[#A63D46] flex items-center justify-center shadow-md transition cursor-pointer"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Independently Scrollable Vertical Moments Rail */}
      <div
        ref={scrollContainerRef}
        onScroll={updateScrollIndicators}
        data-testid="moments-scroll-container"
        className="flex-1 overflow-y-auto overscroll-contain scroll-smooth touch-pan-y no-scrollbar px-2 py-4 flex flex-col items-center"
      >
        {/* ============================================================
            A. UNSEEN MOMENTS — TOP SECTION (Vertical Timeline + Gradient Ring)
           ============================================================ */}
        <section
          aria-label="Unseen Moments"
          data-testid="unseen-moments-section"
          className="relative w-full flex flex-col items-center"
        >
          {loading ? (
            <div className="flex flex-col items-center space-y-4 py-2">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-[#1A1A1D] border border-[#2C2D31] animate-pulse"
                />
              ))}
            </div>
          ) : unseenGroups.length > 0 ? (
            <div className="relative flex flex-col items-center w-full space-y-4 pb-3">
              {/* Subtle vertical timeline line connecting unseen Moments */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-4 bottom-0 left-1/2 -translate-x-1/2 w-[2px] bg-gradient-to-b from-[#A63D46]/70 via-[#A63D46]/35 to-[#2C2D31]/40"
              />

              {unseenGroups.map((group) => (
                <button
                  key={group.user._id}
                  type="button"
                  data-testid={`unseen-moment-${group.user._id}`}
                  onClick={() => onOpenMomentViewer(group, orderedGroups)}
                  onTouchStart={handleItemTouchStart}
                  onTouchEnd={(e) => handleItemTouchEnd(e, group)}
                  className="relative z-10 flex flex-col items-center group cursor-pointer focus:outline-none transition-transform duration-200 hover:scale-105 active:scale-95"
                >
                  <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full p-[2.5px] bg-gradient-to-tr from-[#A63D46] via-[#E15B64] to-[#FFB547] shadow-[0_0_16px_rgba(166,61,70,0.35)]">
                    <div className="h-full w-full rounded-full overflow-hidden bg-[#0F0F12] border-2 border-[#0F0F12]">
                      <img
                        src={getMediaUrl(group.user.avatar) || getDefaultAvatar(group.user.name)}
                        alt={group.user.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>
                  <span className="mt-1.5 text-[10px] sm:text-[11px] font-bold text-white truncate max-w-[74px] sm:max-w-[98px] bg-[#0F0F12]/90 px-1 rounded">
                    {getFirstLabel(group)}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="pb-3 flex flex-col items-center">
              <div
                aria-hidden="true"
                className="w-[2px] h-5 bg-gradient-to-b from-transparent to-[#2C2D31]/70 mb-1"
              />
              <span className="text-[10px] text-[#8A8D93] text-center leading-tight px-1">
                No new Moments
              </span>
            </div>
          )}
        </section>

        {/* ============================================================
            B. CAPTURE THE MOMENT — CENTER SECTION (Instant Camera Button)
           ============================================================ */}
        <section
          aria-label="Capture the moment"
          data-testid="capture-moment-section"
          className="relative w-full flex flex-col items-center py-4 my-1"
        >
          {/* Vertical connector: connects from Unseen above, and only extends down when Viewed Moments exist */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[2px] bg-gradient-to-b from-[#A63D46]/45 via-[#2C2D31] to-transparent ${
              viewedGroups.length > 0 ? 'bottom-0' : 'h-12'
            }`}
          />

          <button
            type="button"
            data-testid="capture-moment-btn"
            onClick={() => {
              setHasInteractedWithSwipe(true);
              onOpenCaptureMoment();
            }}
            onTouchStart={handleItemTouchStart}
            onTouchEnd={handleCaptureTouchEnd}
            aria-label="Capture the moment"
            className="relative z-10 flex flex-col items-center group cursor-pointer focus:outline-none"
          >
            {/* Outer instant-camera shutter ring */}
            <div className="h-16 w-16 sm:h-[72px] sm:w-[72px] rounded-full p-[3px] bg-gradient-to-tr from-[#A63D46] via-[#C75A63] to-[#FFB547] shadow-[0_0_24px_rgba(166,61,70,0.45)] transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
              <div className="h-full w-full rounded-full bg-[#141416] border-2 border-[#0B0B0C] flex items-center justify-center">
                <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-[#A63D46] group-hover:bg-[#B64B54] flex items-center justify-center text-white shadow-inner transition-colors">
                  <Camera className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.2]" />
                </div>
              </div>
            </div>

            <span className="mt-2 text-[10px] sm:text-[11px] font-extrabold text-white text-center leading-tight max-w-[78px] sm:max-w-[104px] bg-[#0F0F12]/95 px-1.5 py-0.5 rounded-md">
              Capture the moment
            </span>

            {/* Clean animated horizontal swipe hint arrow — dims softly after user interacts */}
            <span
              data-testid="capture-moment-swipe-indicator"
              aria-hidden="true"
              className={`mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold tracking-wide text-[#F3B7BD] bg-[#16161A] px-2 py-0.5 rounded-full border border-[#A63D46]/45 shadow-xs transition-opacity duration-300 ${
                hasInteractedWithSwipe ? 'opacity-25' : 'opacity-95'
              }`}
            >
              <span>Swipe</span>
              <span className={`inline-flex items-center -space-x-1.5 ${hasInteractedWithSwipe ? '' : 'animate-swipe-nudge'}`}>
                <ChevronRight className="h-3 w-3 text-[#A63D46]" />
                <ChevronRight className="h-3 w-3 text-[#F3B7BD]" />
              </span>
            </span>
          </button>
        </section>

        {/* ============================================================
            C. VIEWED MOMENTS — BOTTOM SECTION (Smaller, Subtle Circles)
           ============================================================ */}
        <section
          aria-label="Viewed Moments"
          data-testid="viewed-moments-section"
          className="relative w-full flex flex-col items-center pt-2 pb-8"
        >
          {viewedGroups.length > 0 && (
            <>
              <span className="relative z-10 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[#6F737A] bg-[#0F0F12] px-1.5 mb-3">
                Viewed
              </span>

              <div className="relative flex flex-col items-center w-full space-y-3.5">
                {/* Subtle vertical timeline connector */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 bottom-4 left-1/2 -translate-x-1/2 w-[1.5px] bg-[#2C2D31]/70"
                />

                {viewedGroups.map((group) => (
                  <button
                    key={group.user._id}
                    type="button"
                    data-testid={`viewed-moment-${group.user._id}`}
                    onClick={() => onOpenMomentViewer(group, orderedGroups)}
                    onTouchStart={handleItemTouchStart}
                    onTouchEnd={(e) => handleItemTouchEnd(e, group)}
                    className="relative z-10 flex flex-col items-center group cursor-pointer focus:outline-none opacity-80 hover:opacity-100 transition-all duration-200 hover:scale-105 active:scale-95"
                  >
                    <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full p-[2px] border border-[#3A3C42] bg-[#141416]">
                      <div className="h-full w-full rounded-full overflow-hidden bg-[#141416]">
                        <img
                          src={getMediaUrl(group.user.avatar) || getDefaultAvatar(group.user.name)}
                          alt={group.user.name}
                          className="h-full w-full object-cover grayscale-[20%] group-hover:grayscale-0 transition"
                        />
                      </div>
                    </div>
                    <span className="mt-1 text-[10px] font-medium text-[#8A8D93] group-hover:text-white truncate max-w-[72px] sm:max-w-[96px] bg-[#0F0F12]/90 px-1 rounded">
                      {getFirstLabel(group)}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Bottom Scroll-More Arrow Indicator */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 h-12 bg-gradient-to-t from-[#0F0F12] via-[#0F0F12]/80 to-transparent flex items-end justify-center pb-2 z-20">
        {canScrollDown && (
          <button
            type="button"
            data-testid="moments-scroll-more-arrow"
            onClick={() => handleScrollStep('down')}
            aria-label="Scroll down for more Moments"
            className="pointer-events-auto h-7 w-7 rounded-full bg-[#141416] border border-[#A63D46]/60 text-[#E5A3A9] hover:text-white hover:bg-[#A63D46] flex items-center justify-center shadow-lg transition animate-bounce cursor-pointer"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        )}
      </div>
    </aside>
  );
};
