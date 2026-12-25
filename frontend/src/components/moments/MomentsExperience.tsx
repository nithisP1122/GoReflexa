'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Camera, Sparkles, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { storyService, StoryGroup } from '../../services/storyService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface MomentsExperienceProps {
  onClose: () => void;
  onOpenCaptureMoment: () => void;
  onOpenMyMomentsProfile?: () => void;
  onOpenMomentViewer: (group: StoryGroup, orderedGroups: StoryGroup[]) => void;
  viewedMomentIds?: Set<string>;
  showBlurredBackdrop?: boolean;
}

// 6 orbital positions tracing the semicircular curve in the reference image around the center-left Capture circle
const ORBITAL_POSITIONS: Array<{ left: string; top: string }> = [
  { left: '25%', top: '31%' },
  { left: '58%', top: '35%' },
  { left: '77%', top: '47%' },
  { left: '75%', top: '60%' },
  { left: '56%', top: '72%' },
  { left: '26%', top: '77%' },
];

export const MomentsExperience: React.FC<MomentsExperienceProps> = ({
  onClose,
  onOpenCaptureMoment,
  onOpenMyMomentsProfile,
  onOpenMomentViewer,
  viewedMomentIds,
  showBlurredBackdrop = true,
}) => {
  const { user } = useAuth();
  const [momentGroups, setMomentGroups] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageOffset, setPageOffset] = useState(0);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const currentUserId = user?.id || (user as any)?._id || '';

  const loadMoments = useCallback(async () => {
    try {
      setLoading(true);
      const res = await storyService.getActiveStories();
      if (res.success && res.data) {
        setMomentGroups(res.data.storyGroups || []);
      }
    } catch {
      // Non-blocking: still allow Capture the Moment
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const normalizedGroups: StoryGroup[] = momentGroups.map((group) => {
    if (!viewedMomentIds || viewedMomentIds.size === 0) return group;
    const updatedItems = group.stories.map((item) =>
      viewedMomentIds.has(item._id) ? { ...item, hasViewed: true } : item
    );
    return {
      ...group,
      stories: updatedItems,
      hasUnviewed: updatedItems.some((item) => !item.hasViewed),
    };
  });

  const activeGroups = normalizedGroups.filter((g) => g.stories.length > 0);
  const unseenGroups = activeGroups.filter((g) => g.hasUnviewed);
  const viewedGroups = activeGroups.filter((g) => !g.hasUnviewed);
  const orderedGroups = [...unseenGroups, ...viewedGroups];

  const myOwnGroup = orderedGroups.find(
    (g) => String(groupUserId(g)) === String(currentUserId)
  );
  const pageSize = ORBITAL_POSITIONS.length;
  const totalPages = Math.max(1, Math.ceil(orderedGroups.length / pageSize));
  const safePage = pageOffset % totalPages;
  const visibleOrbitalGroups = orderedGroups.slice(
    safePage * pageSize,
    safePage * pageSize + pageSize
  );

  const getFirstLabel = (group: StoryGroup) => {
    if (String(group.user._id) === String(currentUserId)) return 'You';
    return (group.user.name || group.user.username || 'Friend').trim().split(' ')[0];
  };

  return (
    <div
      data-testid="moments-immersive-screen"
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          swipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
      }}
      onTouchEnd={(e) => {
        if (!swipeStartRef.current || e.changedTouches.length === 0) return;
        const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
        const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
        swipeStartRef.current = null;
        if (dx >= 64 && Math.abs(dx) >= Math.abs(dy) * 2.0) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 overflow-hidden select-none pt-safe pb-safe animate-in fade-in slide-in-from-right-8 duration-250"
    >
      {/* Deep Dark Emerald Blurred Overlay Over Social Feed Matching Reference Right Screen */}
      <div
        className={`absolute inset-0 z-0 ${
          showBlurredBackdrop
            ? 'bg-[#0F2E2B]/86 backdrop-blur-2xl'
            : 'bg-[#0F2E2B]'
        }`}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 z-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 28% 53%, rgba(45, 212, 191, 0.24) 0%, rgba(23, 79, 75, 0.56) 36%, rgba(14, 42, 39, 0.90) 76%)',
        }}
        aria-hidden="true"
      />

      {/* Full Proportional Left-Anchored Semicircular Orbit Framing Heading, Capture & 6 Friend Slots */}
      <div
        data-testid="moments-orbit-stage"
        className="relative z-10 w-full max-w-[440px] h-full mx-auto overflow-hidden [transform:translateZ(0)]"
      >
        {/* Luminous Semicircular Orbit Curve Anchored at Left Edge */}
        <svg
          viewBox="0 0 400 840"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="momentsArcStroke" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#99F6E4" stopOpacity="0.82" />
              <stop offset="50%" stopColor="#5EEAD4" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#99F6E4" stopOpacity="0.78" />
            </linearGradient>
            <radialGradient id="momentsArcFill" cx="28%" cy="53%" r="65%">
              <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.16" />
              <stop offset="68%" stopColor="#174F4B" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#0F2E2B" stopOpacity="0" />
            </radialGradient>
          </defs>

          <path
            d="M 0 36 C 365 98, 375 725, 0 804 Z"
            fill="url(#momentsArcFill)"
          />
          <path
            d="M 0 36 C 365 98, 375 725, 0 804"
            fill="none"
            stroke="url(#momentsArcStroke)"
            strokeWidth="2.4"
            style={{ filter: 'drop-shadow(0 0 10px rgba(94, 234, 212, 0.5))' }}
          />
        </svg>

        {/* Top-Left Minimal Handle Bar + Sharp Heading Inside Upper Curve */}
        <div className="relative z-20 px-6 pt-5 sm:pt-7">
          <button
            type="button"
            onClick={onClose}
            data-testid="moments-close-btn"
            aria-label="Return to Social Feed"
            className="mb-5 py-1.5 pr-6 flex items-center cursor-pointer group focus:outline-none"
          >
            <span className="block h-1 w-7 rounded-full bg-white/90 group-hover:bg-white transition" />
          </button>

          <h1 className="text-[30px] sm:text-4xl font-extrabold text-[#FAF7F0] leading-tight drop-shadow-xs">
            Moments
          </h1>
          <p className="mt-1.5 text-sm font-medium text-[#E4EFE8] leading-snug max-w-[185px]">
            Real moments from your circle.
          </p>
        </div>

        {/* Central Glowing Capture the Moment Button */}
        <div className="absolute left-[27%] top-[53%] -translate-x-1/2 -translate-y-1/2 z-20">
          <button
            type="button"
            data-testid="moments-capture-btn"
            onClick={onOpenCaptureMoment}
            className="group relative flex h-32 w-32 sm:h-36 sm:w-36 flex-col items-center justify-center rounded-full bg-[#174F4B]/95 hover:bg-[#1F635D] border-2 border-[#7CE8C8] shadow-[0_0_40px_rgba(64,224,192,0.58)] transition-all duration-200 active:scale-95 cursor-pointer"
          >
            <span
              className="absolute -inset-2.5 rounded-full border border-[#5EEAD4]/30 pointer-events-none"
              aria-hidden="true"
            />
            <Camera className="h-7 w-7 sm:h-8 sm:w-8 text-[#FAF7F0] mb-1.5 group-hover:scale-110 transition-transform" />
            <span className="text-xs sm:text-[13px] font-bold text-[#FAF7F0] leading-tight text-center px-2">
              Capture
              <br />
              the Moment
            </span>
          </button>
        </div>

        {/* Friend Profile Photos Arranged Neatly Along the Curved Orbit */}
        {loading ? (
          <div className="absolute left-[58%] top-[53%] -translate-y-1/2 text-xs font-semibold text-[#E4EFE8]/90 z-20">
            Loading circle...
          </div>
        ) : visibleOrbitalGroups.length > 0 ? (
          visibleOrbitalGroups.map((group, idx) => {
            const pos = ORBITAL_POSITIONS[idx];
            if (!pos) return null;
            const isOwn = String(group.user._id) === String(currentUserId);
            const hasUnviewed = Boolean(group.hasUnviewed);

            return (
              <button
                key={group.user._id}
                type="button"
                data-testid={`moments-orbital-user-${group.user._id}`}
                onClick={() => {
                  if (isOwn && onOpenMyMomentsProfile) {
                    onOpenMyMomentsProfile();
                  } else {
                    onOpenMomentViewer(group, orderedGroups);
                  }
                }}
                style={{ left: pos.left, top: pos.top }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5 group cursor-pointer focus:outline-none z-20"
              >
                <div className="relative">
                  <div
                    className={`h-14 w-14 sm:h-15 sm:w-15 rounded-full p-[3px] transition-transform duration-200 group-hover:scale-110 ${
                      hasUnviewed
                        ? 'bg-gradient-to-tr from-[#F59E0B] via-[#EC4899] to-[#2DD4BF] shadow-[0_0_16px_rgba(94,234,212,0.5)]'
                        : 'bg-[#A7F3D0]/60'
                    }`}
                  >
                    <div className="h-full w-full rounded-full overflow-hidden bg-[#133A36] border-2 border-[#10322F]">
                      <img
                        src={getMediaUrl(group.user.avatar) || getDefaultAvatar(group.user.name)}
                        alt={group.user.name}
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(
                            group.user.name
                          );
                        }}
                      />
                    </div>
                  </div>

                  {hasUnviewed && (
                    <span
                      className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-[#5EEAD4] border-2 border-[#10322F] shadow-[0_0_8px_#5EEAD4]"
                      aria-label="Active moment"
                    />
                  )}
                </div>

                <span className="text-[13px] font-semibold text-[#FAF7F0] leading-tight drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] max-w-[80px] truncate">
                  {getFirstLabel(group)}
                </span>
              </button>
            );
          })
        ) : (
          <div className="absolute left-[54%] right-6 top-[53%] -translate-y-1/2 text-left space-y-2 z-20">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 border border-white/15 text-[#7CE8C8]">
              <Sparkles className="h-4 w-4" />
            </div>
            <p className="text-xs font-semibold text-[#FAF7F0] leading-snug">
              No active moments in your circle yet.
            </p>
            <Link
              href="/friends"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold text-[#FAF7F0] transition"
            >
              <Users className="h-3.5 w-3.5" />
              <span>Find Friends</span>
            </Link>
          </div>
        )}

        {/* Optional Bottom Pagination Pill only when > 6 circle friends or My Moments */}
        {(myOwnGroup || totalPages > 1) && (
          <div className="absolute bottom-5 inset-x-6 z-20 flex items-center justify-between gap-3">
            {myOwnGroup && onOpenMyMomentsProfile ? (
              <button
                type="button"
                onClick={onOpenMyMomentsProfile}
                className="inline-flex items-center gap-2 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-[#FAF7F0] backdrop-blur-md transition cursor-pointer"
              >
                <span>My Moments ({myOwnGroup.stories.length})</span>
              </button>
            ) : (
              <span />
            )}

            {totalPages > 1 && (
              <button
                type="button"
                onClick={() => setPageOffset((p) => (p + 1) % totalPages)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#174F4B] hover:bg-[#1F635D] border border-[#7CE8C8]/45 px-3.5 py-1.5 text-xs font-bold text-[#FAF7F0] transition cursor-pointer"
              >
                <span>More Circle ({safePage + 1}/{totalPages})</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

function groupUserId(g: StoryGroup) {
  return g.user._id;
}
