'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, Heart, Eye, Trash2, ChevronLeft, ChevronRight, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { storyService, StoryGroup, StoryItem } from '../../services/storyService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface StoryViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  storyGroup: StoryGroup | null;
  onStoryDeleted?: () => void;
}

const STORY_DURATION_MS = 6000;

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  isOpen,
  onClose,
  storyGroup,
  onStoryDeleted,
}) => {
  const { user } = useAuth();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [viewersOpen, setViewersOpen] = useState(false);
  const [viewers, setViewers] = useState<any[]>([]);
  const [loadingViewers, setLoadingViewers] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const elapsedBeforePauseRef = useRef<number>(0);

  const stories = storyGroup?.stories || [];
  const currentStory: StoryItem | undefined = stories[currentIndex];
  const isOwnStory = storyGroup?.user._id === (user?.id || (user as any)?._id);

  // Reset index when group changes
  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(0);
      setProgress(0);
      elapsedBeforePauseRef.current = 0;
      setViewersOpen(false);
    }
  }, [isOpen, storyGroup]);

  // Mark story as viewed when displayed
  useEffect(() => {
    if (isOpen && currentStory && !currentStory.hasViewed) {
      storyService.viewStory(currentStory._id).catch(() => {});
    }
  }, [isOpen, currentStory]);

  // Progress animation and auto-advance
  useEffect(() => {
    if (!isOpen || !currentStory || isPaused || viewersOpen) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    startTimeRef.current = Date.now() - elapsedBeforePauseRef.current;

    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const pct = Math.min(100, (elapsed / STORY_DURATION_MS) * 100);
      setProgress(pct);

      if (pct >= 100) {
        handleNext();
      }
    }, 50);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isOpen, currentIndex, isPaused, viewersOpen, stories.length]);

  const handleNext = () => {
    if (currentIndex < stories.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setProgress(0);
      elapsedBeforePauseRef.current = 0;
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setProgress(0);
      elapsedBeforePauseRef.current = 0;
    }
  };

  const handlePause = () => {
    setIsPaused(true);
    elapsedBeforePauseRef.current = Date.now() - startTimeRef.current;
  };

  const handleResume = () => {
    setIsPaused(false);
  };

  const handleSendReaction = async (emoji: string) => {
    if (!currentStory) return;
    try {
      await storyService.reactToStory(currentStory._id, emoji);
      // Brief visual indicator
      alert(`Sent ${emoji} to ${storyGroup?.user.name}`);
    } catch {
      // non-blocking
    }
  };

  const handleDeleteCurrent = async () => {
    if (!currentStory) return;
    if (!confirm('Are you sure you want to delete this story?')) return;
    try {
      await storyService.deleteStory(currentStory._id);
      if (onStoryDeleted) onStoryDeleted();
      handleNext();
    } catch (err: any) {
      alert(err.message || 'Failed to delete story');
    }
  };

  const handleOpenViewers = async () => {
    if (!currentStory) return;
    handlePause();
    setViewersOpen(true);
    setLoadingViewers(true);
    try {
      const res = await storyService.getStoryViewers(currentStory._id);
      if (res.success && res.data) {
        setViewers(res.data.viewers || []);
      }
    } catch {
      // non-blocking
    } finally {
      setLoadingViewers(false);
    }
  };

  if (!isOpen || !storyGroup || !currentStory) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md">
      {/* Container simulating a phone screen on desktop, full screen on mobile */}
      <div
        className="relative w-full h-full max-w-md max-h-[92vh] md:rounded-3xl overflow-hidden bg-black flex flex-col justify-between shadow-2xl"
        onMouseDown={handlePause}
        onMouseUp={handleResume}
        onTouchStart={handlePause}
        onTouchEnd={handleResume}
      >
        {/* Top Progress Segment Bars */}
        <div className="absolute top-0 left-0 right-0 z-30 p-3 pt-4 flex space-x-1.5">
          {stories.map((s, idx) => (
            <div key={s._id} className="flex-1 h-1 bg-white/30 rounded-full overflow-hidden">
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

        {/* Story Author Header */}
        <div className="absolute top-7 left-0 right-0 z-30 px-4 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="h-9 w-9 rounded-full overflow-hidden border border-white/40">
              <img
                src={getMediaUrl(storyGroup.user.avatar) || getDefaultAvatar(storyGroup.user.name)}
                alt={storyGroup.user.name}
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <p className="text-white text-xs font-bold leading-tight drop-shadow-xs">{storyGroup.user.name}</p>
              <p className="text-white/70 text-[10px] drop-shadow-xs">
                {new Date(currentStory.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · 24h
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {isOwnStory && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteCurrent();
                }}
                className="p-1.5 text-white/80 hover:text-red-400 transition"
                title="Delete story"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-white hover:text-gray-300 transition"
              title="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Story Media Area */}
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
          {currentStory.mediaType === 'video' ? (
            <video
              src={getMediaUrl(currentStory.mediaUrl)}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
          ) : (
            <img
              src={getMediaUrl(currentStory.mediaUrl)}
              alt="Story"
              className="w-full h-full object-contain select-none"
            />
          )}

          {/* Left / Right Click Navigators */}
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

          {/* Caption Overlay */}
          {currentStory.caption && (
            <div className="absolute bottom-20 left-4 right-4 z-20 text-center">
              <span className="inline-block bg-black/60 backdrop-blur-md text-white text-xs px-3.5 py-1.5 rounded-full max-w-full font-medium">
                {currentStory.caption}
              </span>
            </div>
          )}
        </div>

        {/* Bottom Interactive Bar */}
        <div className="relative z-30 p-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
          {isOwnStory ? (
            <div className="flex items-center justify-between text-white px-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenViewers();
                }}
                className="flex items-center space-x-1.5 text-xs font-bold bg-white/20 px-3 py-1.5 rounded-full hover:bg-white/30 transition"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Viewers</span>
              </button>
              <span className="text-[11px] text-white/70">Tap or hold to pause</span>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <div className="flex-1 flex items-center space-x-2">
                {['❤️', '🔥', '👏', '😂', '😮'].map((emoji) => (
                  <button
                    key={emoji}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSendReaction(emoji);
                    }}
                    className="h-8 w-8 rounded-full bg-white/20 hover:scale-110 active:scale-95 transition-transform flex items-center justify-center text-sm"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Viewers Sheet (Own Story) */}
        {viewersOpen && (
          <div
            className="absolute inset-x-0 bottom-0 max-h-[60%] bg-[#141416] text-white rounded-t-3xl p-4 z-40 overflow-y-auto shadow-2xl border-t border-[#2C2D31]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#2C2D31]">
              <h3 className="text-sm font-bold flex items-center space-x-1.5">
                <Eye className="h-4 w-4 text-[#174F4B]" />
                <span>Story Viewers ({viewers.length})</span>
              </h3>
              <button
                onClick={() => {
                  setViewersOpen(false);
                  handleResume();
                }}
                className="text-gray-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              {loadingViewers ? (
                <p className="text-xs text-gray-400 text-center py-4">Loading viewers...</p>
              ) : viewers.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-4">No viewers yet</p>
              ) : (
                viewers.map((v) => (
                  <div key={v.user._id} className="flex items-center justify-between text-xs py-1">
                    <div className="flex items-center space-x-2">
                      <div className="h-7 w-7 rounded-full overflow-hidden">
                        <img
                          src={getMediaUrl(v.user.avatar) || getDefaultAvatar(v.user.name)}
                          alt={v.user.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <span className="font-semibold text-white">{v.user.name}</span>
                    </div>
                    <span className="text-[10px] text-gray-400">
                      {new Date(v.viewedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
