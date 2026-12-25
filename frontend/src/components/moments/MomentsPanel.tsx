'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { storyService, StoryGroup } from '../../services/storyService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface MomentsPanelProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onOpenCaptureMoment: () => void;
  onOpenMyMomentsProfile?: () => void;
  onOpenMomentViewer: (group: StoryGroup, allGroups: StoryGroup[]) => void;
  viewedMomentIds?: Set<string>;
}

export const MomentsPanel: React.FC<MomentsPanelProps> = ({
  isOpen,
  onToggle,
  onClose,
  onOpenCaptureMoment,
  onOpenMyMomentsProfile,
  onOpenMomentViewer,
  viewedMomentIds,
}) => {
  const { user } = useAuth();
  const [momentGroups, setMomentGroups] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [canScrollUp, setCanScrollUp] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const panelTouchStartRef = useRef<{ x: number; y: number } | null>(null);

  const currentUserId = user?.id || (user as any)?._id || '';

  const loadMoments = useCallback(async () => {
    try {
      setLoading(true);
      const res = await storyService.getActiveStories();
      if (res.success && res.data) {
        setMomentGroups(res.data.storyGroups || []);
      }
    } catch {
      // Non-blocking: feed remains usable even if Moments fetch fails or requires activation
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

  // Close cleanly on Escape key for desktop accessibility
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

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

  // Top section: unseen Moments (gradient ring); Bottom section: viewed Moments (smaller, subtle)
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
  }, [updateScrollIndicators, unseenGroups.length, viewedGroups.length, loading, isOpen]);

  const handleScrollStep = (direction: 'up' | 'down') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollBy({
      top: direction === 'down' ? 180 : -180,
      behavior: 'smooth',
    });
  };

  // Swipe left inside the open Moments panel closes it smoothly without blocking vertical scroll
  const handlePanelTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      panelTouchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    }
  };

  const handlePanelTouchEnd = (e: React.TouchEvent) => {
    if (!panelTouchStartRef.current || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - panelTouchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - panelTouchStartRef.current.y;
    panelTouchStartRef.current = null;
    if (dx <= -36 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      onClose();
    }
  };

  const getFirstLabel = (group: StoryGroup) => {
    if (group.user._id === currentUserId) return 'You';
    return (group.user.name || group.user.username || 'Member').split(' ')[0];
  };

  const unseenCount = unseenGroups.length;

  return (
    <>
      {/* Subtle scrim on mobile when panel is open so tapping outside closes cleanly */}
      {isOpen && (
        <div
          data-testid="moments-panel-backdrop"
          onClick={onClose}
          aria-hidden="true"
          className="fixed inset-0 top-16 z-30 bg-black/40 md:bg-black/20 transition-opacity duration-200"
        />
      )}

      {/* Left-Side Slide-Over Container (Panel + Attached Small Subtle Left Arrow) */}
      <div
        data-testid="moments-drawer-shell"
        data-open={isOpen ? 'true' : 'false'}
        style={{
          transform: isOpen ? 'translate3d(0, 0, 0)' : 'translate3d(-100%, 0, 0)',
        }}
        className="fixed md:absolute left-0 top-16 md:top-0 bottom-16 md:bottom-0 z-40 w-[108px] sm:w-[124px] md:w-[138px] pointer-events-none transition-transform duration-300 ease-out will-change-transform"
      >
        {/* Previous Vertical Left-Side Moments & Capture the Moment Panel */}
        <aside
          aria-label="Moments"
          aria-hidden={!isOpen}
          data-testid="moments-vertical-panel"
          onTouchStart={handlePanelTouchStart}
          onTouchEnd={handlePanelTouchEnd}
          className="pointer-events-auto relative flex flex-col w-full h-full border-r border-[#E3DDD0] bg-[#0F0F12]/96 backdrop-blur-md shadow-2xl select-none"
        >
          {/* Top Panel Title + Profile (My Moments) + Compact Close Button */}
          <div className="px-2 pt-3 pb-2 flex items-center justify-between border-b border-[#E3DDD0]/70 shrink-0">
            <span className="text-[10px] sm:text-[11px] font-extrabold tracking-wide uppercase text-[#263746] pl-1">
              Moments
            </span>
            <button
              type="button"
              data-testid="moments-panel-close-btn"
              onClick={onClose}
              aria-label="Close Moments panel"
              className="h-5 w-5 rounded-full text-[#48565C] hover:text-[#263746] hover:bg-[#1E1F23] flex items-center justify-center transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Dedicated Profile Button Inside Capture the Moment -> Opens User's Own Captured Moments */}
          {onOpenMyMomentsProfile && (
            <div className="px-2 pt-2.5 pb-1.5 border-b border-[#E3DDD0]/50 flex justify-center shrink-0">
              <button
                type="button"
                data-testid="moments-profile-btn"
                onClick={onOpenMyMomentsProfile}
                aria-label="My Moments Profile"
                className="flex flex-col items-center group cursor-pointer focus:outline-none transition-transform duration-150 hover:scale-105 active:scale-95"
              >
                <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full p-[2px] border border-[#174F4B]/70 bg-[#FAF7F0] shadow-sm">
                  <div className="h-full w-full rounded-full overflow-hidden bg-[#FAF7F0]">
                    <img
                      src={getMediaUrl(user?.avatar) || getDefaultAvatar(user?.name || 'You')}
                      alt="My Moments Profile"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
                <span className="mt-1 text-[10px] font-bold text-[#174F4B] group-hover:text-[#263746] truncate max-w-[84px]">
                  Profile
                </span>
              </button>
            </div>
          )}

          {/* Scroll Up Arrow Indicator */}
          {canScrollUp && (
            <button
              type="button"
              onClick={() => handleScrollStep('up')}
              aria-label="Scroll Moments up"
              className="absolute top-11 left-1/2 -translate-x-1/2 z-20 h-6 w-6 rounded-full bg-[#FAF7F0]/95 border border-[#E3DDD0] text-[#174F4B] hover:text-[#263746] hover:border-[#174F4B] flex items-center justify-center shadow-md transition cursor-pointer"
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
            {/* A. UNSEEN MOMENTS — TOP SECTION */}
            <section
              aria-label="Unseen Moments"
              data-testid="unseen-moments-section"
              className="relative w-full flex flex-col items-center"
            >
              {loading ? (
                <div className="flex flex-col items-center space-y-4 py-2">
                  {[0, 1].map((i) => (
                    <div
                      key={i}
                      className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-[#DCE7DF]/55 border border-[#E3DDD0] animate-pulse"
                    />
                  ))}
                </div>
              ) : unseenGroups.length > 0 ? (
                <div className="relative flex flex-col items-center w-full space-y-4 pb-3">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-4 bottom-0 left-1/2 -translate-x-1/2 w-[2px] bg-gradient-to-b from-[#174F4B]/70 via-[#174F4B]/35 to-[#E3DDD0]/40"
                  />

                  {unseenGroups.map((group) => (
                    <button
                      key={group.user._id}
                      type="button"
                      data-testid={`unseen-moment-${group.user._id}`}
                      onClick={() => onOpenMomentViewer(group, orderedGroups)}
                      className="relative z-10 flex flex-col items-center group cursor-pointer focus:outline-none transition-transform duration-200 hover:scale-105 active:scale-95"
                    >
                      <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full p-[2.5px] bg-gradient-to-tr from-[#174F4B] via-[#E15B64] to-[#FFB547] shadow-[0_0_16px_rgba(23, 79, 75,0.35)]">
                        <div className="h-full w-full rounded-full overflow-hidden bg-[#0F0F12] border-2 border-[#0F0F12]">
                          <img
                            src={getMediaUrl(group.user.avatar) || getDefaultAvatar(group.user.name)}
                            alt={group.user.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      </div>
                      <span className="mt-1.5 text-[10px] sm:text-[11px] font-bold text-[#263746] truncate max-w-[84px] sm:max-w-[100px] bg-[#0F0F12]/90 px-1 rounded">
                        {getFirstLabel(group)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="pb-3 flex flex-col items-center">
                  <div
                    aria-hidden="true"
                    className="w-[2px] h-4 bg-gradient-to-b from-transparent to-[#E3DDD0]/70 mb-1"
                  />
                  <span className="text-[10px] text-[#48565C] text-center leading-tight px-1">
                    No new Moments
                  </span>
                </div>
              )}
            </section>

            {/* B. CAPTURE THE MOMENT — CENTER SECTION */}
            <section
              aria-label="Capture the moment"
              data-testid="capture-moment-section"
              className="relative w-full flex flex-col items-center py-4 my-1"
            >
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[2px] bg-gradient-to-b from-[#174F4B]/45 via-[#E3DDD0] to-transparent ${
                  viewedGroups.length > 0 ? 'bottom-0' : 'h-12'
                }`}
              />

              <button
                type="button"
                data-testid="capture-moment-btn"
                onClick={onOpenCaptureMoment}
                aria-label="Capture the moment"
                className="relative z-10 flex flex-col items-center group cursor-pointer focus:outline-none"
              >
                <div className="h-16 w-16 sm:h-[70px] sm:w-[70px] rounded-full p-[3px] bg-gradient-to-tr from-[#174F4B] via-[#C75A63] to-[#FFB547] shadow-[0_0_24px_rgba(23, 79, 75,0.45)] transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
                  <div className="h-full w-full rounded-full bg-[#FAF7F0] border-2 border-[#F5F0E6] flex items-center justify-center">
                    <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-[#174F4B] group-hover:bg-[#1F635D] flex items-center justify-center text-white shadow-inner transition-colors">
                      <Camera className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.2]" />
                    </div>
                  </div>
                </div>

                <span className="mt-2 text-[10px] sm:text-[11px] font-extrabold text-[#263746] text-center leading-tight max-w-[88px] sm:max-w-[104px] bg-[#0F0F12]/95 px-1.5 py-0.5 rounded-md">
                  Capture the moment
                </span>
              </button>
            </section>

            {/* C. VIEWED MOMENTS — BOTTOM SECTION */}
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
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-2 bottom-4 left-1/2 -translate-x-1/2 w-[1.5px] bg-[#E3DDD0]/70"
                    />

                    {viewedGroups.map((group) => (
                      <button
                        key={group.user._id}
                        type="button"
                        data-testid={`viewed-moment-${group.user._id}`}
                        onClick={() => onOpenMomentViewer(group, orderedGroups)}
                        className="relative z-10 flex flex-col items-center group cursor-pointer focus:outline-none opacity-80 hover:opacity-100 transition-all duration-200 hover:scale-105 active:scale-95"
                      >
                        <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full p-[2px] border border-[#3A3C42] bg-[#FAF7F0]">
                          <div className="h-full w-full rounded-full overflow-hidden bg-[#FAF7F0]">
                            <img
                              src={getMediaUrl(group.user.avatar) || getDefaultAvatar(group.user.name)}
                              alt={group.user.name}
                              className="h-full w-full object-cover grayscale-[20%] group-hover:grayscale-0 transition"
                            />
                          </div>
                        </div>
                        <span className="mt-1 text-[10px] font-medium text-[#48565C] group-hover:text-[#263746] truncate max-w-[82px] sm:max-w-[96px] bg-[#0F0F12]/90 px-1 rounded">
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
                className="pointer-events-auto h-7 w-7 rounded-full bg-[#FAF7F0] border border-[#174F4B]/60 text-[#174F4B] hover:text-white hover:bg-[#174F4B] flex items-center justify-center shadow-lg transition cursor-pointer"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            )}
          </div>
        </aside>

        {/* Small, Subtle Left-Side Toggle Arrow (Opens & Closes Capture the Moment Panel) */}
        <button
          type="button"
          data-testid="moments-toggle-arrow"
          onClick={onToggle}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Close Capture the moment panel' : 'Open Capture the moment panel'}
          title={isOpen ? 'Close Moments' : 'Capture the moment'}
          className="pointer-events-auto absolute left-full top-1/2 -translate-y-1/2 flex items-center justify-center w-6 h-12 rounded-r-xl border border-l-0 border-[#E3DDD0]/90 bg-[#FAF7F0]/90 hover:bg-[#1E1F24] hover:border-[#174F4B]/60 text-[#174F4B] hover:text-[#263746] shadow-md backdrop-blur-sm transition-colors duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#174F4B]/50"
        >
          {isOpen ? (
            <ChevronLeft className="h-4 w-4 stroke-[2.2]" />
          ) : (
            <ChevronRight className="h-4 w-4 stroke-[2.2]" />
          )}
          {!isOpen && unseenCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1 h-1.5 w-1.5 rounded-full bg-[#174F4B]"
            />
          )}
        </button>
      </div>
    </>
  );
};
