'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { X, Camera, Play, Eye, Trash2, Clock, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { storyService, StoryGroup, StoryItem } from '../../services/storyService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface MyMomentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenCaptureMoment: () => void;
  onOpenMomentViewer: (group: StoryGroup, initialStoryId: string) => void;
}

export const MyMomentsModal: React.FC<MyMomentsModalProps> = ({
  isOpen,
  onClose,
  onOpenCaptureMoment,
  onOpenMomentViewer,
}) => {
  const { user } = useAuth();
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadMyMoments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await storyService.getMyStories();
      if (res?.success && Array.isArray(res?.data?.stories)) {
        // Backend already returns user-owned, non-deleted moments in chronological createdAt order
        setStories(res.data.stories);
      } else {
        setStories([]);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load your captured Moments right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    loadMyMoments();
  }, [isOpen, loadMyMoments]);

  useEffect(() => {
    if (!isOpen) return;
    const onRefresh = () => loadMyMoments();
    window.addEventListener('goreflexa_moment_created', onRefresh);
    window.addEventListener('goreflexa_moment_updated', onRefresh);
    return () => {
      window.removeEventListener('goreflexa_moment_created', onRefresh);
      window.removeEventListener('goreflexa_moment_updated', onRefresh);
    };
  }, [isOpen, loadMyMoments]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const userId = user?.id || (user as any)?._id || '';
  const ownGroup: StoryGroup = {
    user: {
      _id: userId,
      name: user?.name || 'You',
      username: user?.username || 'you',
      avatar: user?.avatar,
    },
    stories,
    hasUnviewed: false,
  };

  const handleDeleteMoment = async (e: React.MouseEvent, storyId: string) => {
    e.stopPropagation();
    if (!confirm('Delete this captured Moment?')) return;
    try {
      setDeletingId(storyId);
      await storyService.deleteStory(storyId);
      setStories((prev) => prev.filter((s) => s._id !== storyId));
      window.dispatchEvent(new Event('goreflexa_moment_updated'));
    } catch {
      setError('Failed to delete Moment right now.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      data-testid="my-moments-profile-modal"
      className="fixed inset-0 z-50 bg-[#F5F0E6]/98 backdrop-blur-md flex flex-col text-[#263746] animate-in fade-in duration-150"
    >
      {/* Header */}
      <header className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-[#E3DDD0] bg-[#FAF7F0] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-full overflow-hidden border-2 border-[#174F4B] shrink-0">
            <img
              src={getMediaUrl(user?.avatar) || getDefaultAvatar(user?.name || 'User')}
              alt={user?.name || 'Your Moments'}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-[#263746] truncate">
              My Moments Profile
            </h2>
            <p className="text-[11px] text-[#48565C] truncate">
              @{user?.username || 'member'} · {stories.length} captured{' '}
              {stories.length === 1 ? 'moment' : 'moments'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="my-moments-capture-btn"
            onClick={() => {
              onClose();
              onOpenCaptureMoment();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-3 py-2 text-xs font-bold text-white transition cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Capture</span>
          </button>
          <button
            type="button"
            data-testid="my-moments-close-btn"
            onClick={onClose}
            aria-label="Close My Moments Profile"
            className="h-9 w-9 rounded-full border border-[#E3DDD0] bg-[#DCE7DF]/55 hover:border-[#174F4B] text-[#263746]/85 hover:text-[#263746] flex items-center justify-center transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Chronological Moments Body */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 max-w-4xl w-full mx-auto">
        {error && (
          <div className="mb-4 rounded-2xl border border-[#174F4B]/40 bg-[#174F4B]/10 p-3 text-xs text-[#174F4B]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="aspect-[3/4] rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] animate-pulse"
              />
            ))}
          </div>
        ) : stories.length === 0 ? (
          <div className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-8 text-center max-w-md mx-auto mt-8">
            <div className="h-14 w-14 rounded-full bg-[#174F4B]/15 border border-[#174F4B]/35 text-[#174F4B] flex items-center justify-center mx-auto mb-3">
              <Sparkles className="h-7 w-7" />
            </div>
            <h3 className="text-base font-extrabold text-[#263746]">No Captured Moments Yet</h3>
            <p className="text-xs text-[#48565C] mt-1.5 leading-relaxed">
              Moments you capture appear right here in chronological order so you can revisit or manage them anytime.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCaptureMoment();
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-4 py-2.5 text-xs font-bold text-white transition cursor-pointer"
            >
              <Camera className="h-4 w-4" />
              <span>Capture the moment</span>
            </button>
          </div>
        ) : (
          <div
            data-testid="my-moments-chronological-grid"
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3"
          >
            {stories.map((moment) => {
              const expired =
                typeof moment.isExpired === 'boolean'
                  ? moment.isExpired
                  : new Date(moment.expiresAt).getTime() <= Date.now();
              return (
                <div
                  key={moment._id}
                  role="button"
                  tabIndex={0}
                  data-testid={`my-moment-card-${moment._id}`}
                  onClick={() => onOpenMomentViewer(ownGroup, moment._id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenMomentViewer(ownGroup, moment._id);
                    }
                  }}
                  className="group relative aspect-[3/4] rounded-2xl overflow-hidden border border-[#E3DDD0] hover:border-[#174F4B] bg-black cursor-pointer transition shadow-lg"
                >
                  {moment.mediaType === 'video' ? (
                    <video
                      src={getMediaUrl(moment.mediaUrl)}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={getMediaUrl(moment.mediaUrl)}
                      alt={moment.caption || 'Captured moment'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}

                  {/* Subtle top status pills */}
                  <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-1 z-10">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold backdrop-blur-md border ${
                        expired
                          ? 'bg-black/70 border-white/15 text-[#FAF7F0]/90'
                          : 'bg-[#174F4B]/85 border-[#174F4B]/30 text-white'
                      }`}
                    >
                      <Clock className="h-2.5 w-2.5" />
                      <span>{expired ? 'Saved' : 'Active'}</span>
                    </span>

                    <div className="flex items-center gap-1">
                      {moment.mediaType === 'video' && (
                        <span className="h-6 w-6 rounded-full bg-black/70 flex items-center justify-center text-white">
                          <Play className="h-3 w-3 fill-current" />
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={deletingId === moment._id}
                        onClick={(e) => handleDeleteMoment(e, moment._id)}
                        aria-label="Delete Moment"
                        className="h-6 w-6 rounded-full bg-black/70 hover:bg-[#174F4B] text-white flex items-center justify-center transition cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Bottom timestamp, caption & viewers count */}
                  <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-2.5 pt-6">
                    {moment.caption && (
                      <p className="text-[11px] font-medium text-[#263746] line-clamp-2 mb-1">
                        {moment.caption}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-[10px] text-[#263746]/85">
                      <span>
                        {new Date(moment.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        ·{' '}
                        {new Date(moment.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3 w-3" />
                        <span>{moment.viewersCount ?? 0}</span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
