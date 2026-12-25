'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Eye, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { storyService, StoryGroup, StoryItem } from '../../services/storyService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface MomentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  momentGroup: StoryGroup | null;
  allGroups?: StoryGroup[];
  initialStoryId?: string | null;
  onSwitchGroup?: (nextGroup: StoryGroup) => void;
  onMomentViewed?: (momentId: string) => void;
  onMomentDeleted?: () => void;
}

const MOMENT_DURATION_MS = 6000;

export const MomentViewerModal: React.FC<MomentViewerModalProps> = ({
  isOpen,
  onClose,
  momentGroup,
  allGroups = [],
  initialStoryId = null,
  onSwitchGroup,
  onMomentViewed,
  onMomentDeleted,
}) => {
  const { user } = useAuth();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [viewers, setViewers] = useState<any[]>([]);
  const [loadingViewers, setLoadingViewers] = useState(false);
  const [reactionToast, setReactionToast] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const elapsedBeforePauseRef = useRef<number>(0);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const moments = momentGroup?.stories || [];
  const currentMoment: StoryItem | undefined = moments[currentIndex];
  const currentUserId = user?.id || (user as any)?._id;
  const isOwnMoment = momentGroup?.user._id === currentUserId;

  const currentGroupIdx = momentGroup
    ? allGroups.findIndex((g) => g.user._id === momentGroup.user._id)
    : -1;

  // Reset when opening a new user's Moment group (or jump directly to selected initialStoryId)
  useEffect(() => {
    if (isOpen && momentGroup) {
      const explicitIdx = initialStoryId
        ? momentGroup.stories.findIndex((m) => m._id === initialStoryId)
        : -1;
      const firstUnviewedIdx = momentGroup.stories.findIndex((m) => !m.hasViewed);
      setCurrentIndex(explicitIdx >= 0 ? explicitIdx : firstUnviewedIdx >= 0 ? firstUnviewedIdx : 0);
      setProgress(0);
      elapsedBeforePauseRef.current = 0;
      setViewersOpen(false);
      setReactionToast(null);
    }
  }, [isOpen, momentGroup?.user._id, initialStoryId]);

  // Mark friend's Moment as viewed so the left panel transitions it cleanly to Viewed Moments
  useEffect(() => {
    if (isOpen && currentMoment) {
      if (!currentMoment.hasViewed && !isOwnMoment) {
        storyService.viewStory(currentMoment._id).catch(() => {});
      }
      if (onMomentViewed) {
        onMomentViewed(currentMoment._id);
      }
    }
  }, [isOpen, currentMoment?._id, isOwnMoment]);

  const handleNext = useCallback(() => {
    if (currentIndex < moments.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setProgress(0);
      elapsedBeforePauseRef.current = 0;
    } else if (
      onSwitchGroup &&
      currentGroupIdx >= 0 &&
      currentGroupIdx < allGroups.length - 1
    ) {
      onSwitchGroup(allGroups[currentGroupIdx + 1]);
    } else {
      onClose();
    }
  }, [currentIndex, moments.length, onSwitchGroup, currentGroupIdx, allGroups, onClose]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setProgress(0);
      elapsedBeforePauseRef.current = 0;
    } else if (onSwitchGroup && currentGroupIdx > 0) {
      onSwitchGroup(allGroups[currentGroupIdx - 1]);
    }
  }, [currentIndex, onSwitchGroup, currentGroupIdx, allGroups]);

  // Keyboard support (Escape, ArrowLeft, ArrowRight)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') handleNext();
      else if (e.key === 'ArrowLeft') handlePrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, handleNext, handlePrev]);

  // Progress bar auto-advance
  useEffect(() => {
    if (!isOpen || !currentMoment || isPaused || viewersOpen) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    startTimeRef.current = Date.now() - elapsedBeforePauseRef.current;

    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const pct = Math.min(100, (elapsed / MOMENT_DURATION_MS) * 100);
      setProgress(pct);
      if (pct >= 100) {
        handleNext();
      }
    }, 50);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isOpen, currentMoment?._id, isPaused, viewersOpen, handleNext]);

  const handlePause = () => {
    setIsPaused(true);
    elapsedBeforePauseRef.current = Date.now() - startTimeRef.current;
  };

  const handleResume = () => {
    setIsPaused(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    handlePause();
    if (e.touches.length === 1) {
      swipeStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        time: Date.now(),
      };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    handleResume();
    if (!swipeStartRef.current || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
    const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;

    // Swipe down to dismiss viewer
    if (dy > 75 && Math.abs(dy) > Math.abs(dx) * 1.4) {
      onClose();
      return;
    }
    // Horizontal swipe to move between Moments
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) handleNext();
      else handlePrev();
    }
  };

  const handleSendReaction = async (emoji: string) => {
    if (!currentMoment) return;
    try {
      await storyService.reactToStory(currentMoment._id, emoji);
      setReactionToast(`Sent ${emoji} to ${momentGroup?.user.name}`);
      setTimeout(() => setReactionToast(null), 2000);
    } catch {
      // non-blocking
    }
  };

  const handleDeleteCurrent = async () => {
    if (!currentMoment) return;
    if (!confirm('Delete this Moment?')) return;
    try {
      await storyService.deleteStory(currentMoment._id);
      window.dispatchEvent(new Event('goreflexa_moment_updated'));
      if (onMomentDeleted) onMomentDeleted();
      handleNext();
    } catch {
      setReactionToast('Could not delete Moment right now.');
      setTimeout(() => setReactionToast(null), 2500);
    }
  };

  const handleOpenViewers = async () => {
    if (!currentMoment) return;
    handlePause();
    setViewersOpen(true);
    setLoadingViewers(true);
    try {
      const res = await storyService.getStoryViewers(currentMoment._id);
      if (res.success && res.data) {
        setViewers(res.data.viewers || []);
      }
    } catch {
      // non-blocking
    } finally {
      setLoadingViewers(false);
    }
  };

  if (!isOpen || !momentGroup || !currentMoment) return null;

  return (
    <div
      data-testid="moment-viewer-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 backdrop-blur-md transition-opacity duration-200"
    >
      {/* Desktop Previous Group Button */}
      {currentGroupIdx > 0 && onSwitchGroup && (
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Previous Moment"
          className="hidden md:flex absolute left-6 h-10 w-10 rounded-full bg-[#141416]/90 border border-[#2C2D31] text-white hover:border-[#174F4B] items-center justify-center transition cursor-pointer z-40"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}

      {/* Full-View Moment Stage */}
      <div
        className="relative w-full h-full max-w-md max-h-[100dvh] md:max-h-[92vh] md:rounded-3xl overflow-hidden bg-[#0B0B0C] flex flex-col justify-between shadow-2xl border-0 md:border border-[#2C2D31]"
        onMouseDown={handlePause}
        onMouseUp={handleResume}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Top Progress Bars */}
        <div className="absolute top-0 left-0 right-0 z-30 p-3 pt-4 flex space-x-1.5">
          {moments.map((m, idx) => (
            <div key={m._id} className="flex-1 h-1 bg-white/30 rounded-full overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-75 ease-linear rounded-full"
                style={{
                  width:
                    idx < currentIndex
                      ? '100%'
                      : idx === currentIndex
                      ? `${progress}%`
                      : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Author Header */}
        <div className="absolute top-7 left-0 right-0 z-30 px-4 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="h-9 w-9 rounded-full overflow-hidden border border-white/40">
              <img
                src={getMediaUrl(momentGroup.user.avatar) || getDefaultAvatar(momentGroup.user.name)}
                alt={momentGroup.user.name}
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <p className="text-white text-xs font-bold leading-tight drop-shadow-xs">
                {momentGroup.user.name}
              </p>
              <p className="text-white/75 text-[10px] drop-shadow-xs">
                {new Date(currentMoment.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                · Moment
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {isOwnMoment && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteCurrent();
                }}
                className="p-1.5 text-white/80 hover:text-red-400 transition cursor-pointer"
                title="Delete Moment"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-white hover:text-gray-300 transition cursor-pointer"
              title="Close Moment"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Reaction Confirmation Toast */}
        {reactionToast && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 rounded-full bg-[#141416]/95 border border-[#174F4B]/50 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg">
            {reactionToast}
          </div>
        )}

        {/* Moment Media Display */}
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-black">
          {currentMoment.mediaType === 'video' ? (
            <video
              src={getMediaUrl(currentMoment.mediaUrl)}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
          ) : (
            <img
              src={getMediaUrl(currentMoment.mediaUrl)}
              alt={`Moment by ${momentGroup.user.name}`}
              className="w-full h-full object-contain select-none"
            />
          )}

          {/* Tap Left / Right Zones */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              handlePrev();
            }}
            className="absolute left-0 top-16 bottom-20 w-1/3 cursor-pointer z-10"
          />
          <div
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            className="absolute right-0 top-16 bottom-20 w-1/3 cursor-pointer z-10"
          />

          {/* Caption */}
          {currentMoment.caption && (
            <div className="absolute bottom-20 left-4 right-4 z-20 text-center">
              <span className="inline-block bg-black/65 backdrop-blur-md text-white text-xs px-3.5 py-1.5 rounded-full max-w-full font-medium">
                {currentMoment.caption}
              </span>
            </div>
          )}
        </div>

        {/* Bottom Reactions / Viewers Bar */}
        <div className="relative z-30 p-3 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
          {isOwnMoment ? (
            <div className="flex items-center justify-between text-white px-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenViewers();
                }}
                className="flex items-center space-x-1.5 text-xs font-bold bg-white/20 px-3 py-1.5 rounded-full hover:bg-white/30 transition cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Viewers</span>
              </button>
              <span className="text-[11px] text-white/70">Hold to pause · Swipe to navigate</span>
            </div>
          ) : (
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center space-x-2">
                {['❤️', '🔥', '👏', '😂', '😮'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSendReaction(emoji);
                    }}
                    className="h-8 w-8 rounded-full bg-white/20 hover:scale-110 active:scale-95 transition-transform flex items-center justify-center text-sm cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-white/60">Swipe to browse</span>
            </div>
          )}
        </div>

        {/* Moment Viewers Drawer */}
        {viewersOpen && (
          <div
            className="absolute inset-x-0 bottom-0 max-h-[60%] bg-[#141416] text-white rounded-t-3xl p-4 z-40 overflow-y-auto shadow-2xl border-t border-[#2C2D31]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#2C2D31]">
              <h3 className="text-sm font-bold flex items-center space-x-1.5">
                <Eye className="h-4 w-4 text-[#174F4B]" />
                <span>Moment Viewers ({viewers.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setViewersOpen(false);
                  handleResume();
                }}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingViewers ? (
              <div className="py-6 text-center text-xs text-[#8A8D93]">Loading viewers...</div>
            ) : viewers.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#8A8D93]">No viewers yet.</div>
            ) : (
              <div className="divide-y divide-[#2C2D31] mt-2">
                {viewers.map((v, idx) => (
                  <div key={v.user?._id || idx} className="flex items-center justify-between py-2.5">
                    <div className="flex items-center space-x-2.5">
                      <img
                        src={getMediaUrl(v.user?.avatar) || getDefaultAvatar(v.user?.name || 'User')}
                        alt={v.user?.name || 'Viewer'}
                        className="h-8 w-8 rounded-full object-cover"
                      />
                      <div>
                        <p className="text-xs font-bold text-white">{v.user?.name || 'User'}</p>
                        <p className="text-[10px] text-[#8A8D93]">@{v.user?.username}</p>
                      </div>
                    </div>
                    <span className="text-[10px] text-[#8A8D93]">
                      {v.viewedAt
                        ? new Date(v.viewedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Desktop Next Group Button */}
      {currentGroupIdx >= 0 && currentGroupIdx < allGroups.length - 1 && onSwitchGroup && (
        <button
          type="button"
          onClick={handleNext}
          aria-label="Next Moment"
          className="hidden md:flex absolute right-6 h-10 w-10 rounded-full bg-[#141416]/90 border border-[#2C2D31] text-white hover:border-[#174F4B] items-center justify-center transition cursor-pointer z-40"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}
    </div>
  );
};
