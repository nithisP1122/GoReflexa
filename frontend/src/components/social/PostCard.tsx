'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  Flame,
  CheckCircle2,
  Trash2,
  Flag,
  Globe,
  Users,
  Lock,
  Edit3,
  StickyNote,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { socialService, Post } from '../../services/socialService';
import {
  getMediaUrl,
  getDefaultAvatar,
  getOptimizedFeedImageUrl,
  getOptimizedAvatarUrl,
  getVideoPosterUrl,
} from '../../utils/media';

interface PostCardProps {
  post: Post;
  prioritizeMedia?: boolean;
  onPostDeleted?: (postId: string) => void;
  onPostUpdated?: (post: Post) => void;
  onEditPost?: (post: Post) => void;
  onOpenComments: (post: Post) => void;
  onOpenShare: (post: Post) => void;
  onSelectHashtag?: (tag: string) => void;
}

export const PostCard: React.FC<PostCardProps> = React.memo(({
  post,
  prioritizeMedia = false,
  onPostDeleted,
  onPostUpdated,
  onEditPost,
  onOpenComments,
  onOpenShare,
  onSelectHashtag,
}) => {
  const { user } = useAuth();
  const [currentMediaIdx, setCurrentMediaIdx] = useState(0);
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [isLiked, setIsLiked] = useState(Boolean(post.isLiked));
  const [likesCount, setLikesCount] = useState(Math.max(0, Number(post.likesCount) || 0));
  const [isLikePending, setIsLikePending] = useState(false);
  const [isSaved, setIsSaved] = useState(Boolean(post.isSaved));
  const [showOptions, setShowOptions] = useState(false);
  const [showHeartPop, setShowHeartPop] = useState(false);
  const likeInFlightRef = useRef(false);
  const heartPopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartTapRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const lastDoubleTapTriggerRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (heartPopTimerRef.current) clearTimeout(heartPopTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!likeInFlightRef.current) {
      setIsLiked(Boolean(post.isLiked));
      setLikesCount(Math.max(0, Number(post.likesCount) || 0));
    }
  }, [post._id, post.isLiked, post.likesCount]);

  useEffect(() => {
    setIsSaved(Boolean(post.isSaved));
  }, [post._id, post.isSaved]);

  const isOwnPost = post.user._id === (user?.id || (user as any)?._id);
  const mediaList = post.media || [];
  const currentMedia = mediaList[currentMediaIdx];

  useEffect(() => {
    setMediaLoaded(false);
  }, [post._id, currentMediaIdx]);

  // Preload next image in multi-image posts so horizontal swiping feels instant
  useEffect(() => {
    if (typeof window === 'undefined' || mediaList.length <= 1) return;
    const nextMedia = mediaList[currentMediaIdx + 1];
    if (nextMedia && nextMedia.type !== 'video') {
      const pre = new window.Image();
      pre.src = getOptimizedFeedImageUrl(nextMedia.url, 720);
    }
  }, [currentMediaIdx, mediaList]);

  const handleToggleLike = async () => {
    // Prevent duplicate concurrent requests from rapid double-clicks
    if (likeInFlightRef.current) return;
    likeInFlightRef.current = true;
    setIsLikePending(true);

    const prevLiked = isLiked;
    const prevCount = likesCount;
    const nextLiked = !prevLiked;
    const optimisticCount = nextLiked ? prevCount + 1 : Math.max(0, prevCount - 1);

    // Immediate optimistic UI update
    setIsLiked(nextLiked);
    setLikesCount(optimisticCount);

    try {
      const res = await socialService.toggleLikePost(post._id);
      if (res.success && res.data) {
        const confirmedLiked = Boolean(res.data.isLiked);
        const confirmedCount = Math.max(0, Number(res.data.likesCount) || 0);
        setIsLiked(confirmedLiked);
        setLikesCount(confirmedCount);
        onPostUpdated?.({
          ...post,
          isLiked: confirmedLiked,
          likesCount: confirmedCount,
        });
      }
    } catch {
      // Revert cleanly on network/API failure
      setIsLiked(prevLiked);
      setLikesCount(prevCount);
    } finally {
      likeInFlightRef.current = false;
      setIsLikePending(false);
    }
  };

  const triggerHeartPopAnimation = () => {
    setShowHeartPop(true);
    if (heartPopTimerRef.current) clearTimeout(heartPopTimerRef.current);
    heartPopTimerRef.current = setTimeout(() => setShowHeartPop(false), 850);
  };

  // Double-tap to Like (works on both photos, videos, and note cards; never unlikes if already liked)
  const handleDoubleTap = () => {
    const now = Date.now();
    if (now - lastDoubleTapTriggerRef.current < 350) return;
    lastDoubleTapTriggerRef.current = now;

    if (!isLiked) {
      handleToggleLike();
    }
    triggerHeartPopAnimation();
  };

  // True mobile touch double-tap detection that ignores scrolls, swipes, single taps, and buttons
  const handlePostTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) {
      touchStartTapRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea')) {
      touchStartTapRef.current = null;
      return;
    }
    touchStartTapRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handlePostTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartTapRef.current || e.changedTouches.length !== 1) return;
    const endTouch = e.changedTouches[0];
    const moveDist = Math.hypot(
      endTouch.clientX - touchStartTapRef.current.x,
      endTouch.clientY - touchStartTapRef.current.y
    );
    touchStartTapRef.current = null;

    // Ignore scrolls / swipes
    if (moveDist > 18) {
      lastTapRef.current = null;
      return;
    }

    const now = Date.now();
    const prev = lastTapRef.current;
    if (
      prev &&
      now - prev.time > 40 &&
      now - prev.time <= 320 &&
      Math.hypot(endTouch.clientX - prev.x, endTouch.clientY - prev.y) < 48
    ) {
      lastTapRef.current = null;
      handleDoubleTap();
    } else {
      lastTapRef.current = { time: now, x: endTouch.clientX, y: endTouch.clientY };
    }
  };

  const handleToggleSave = async () => {
    const nextSaved = !isSaved;
    setIsSaved(nextSaved);
    try {
      await socialService.toggleSavePost(post._id);
    } catch {
      setIsSaved(!nextSaved);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this post?')) return;
    try {
      await socialService.deletePost(post._id);
      if (onPostDeleted) onPostDeleted(post._id);
    } catch (err: any) {
      alert(err.message || 'Failed to delete post');
    }
  };

  const handleReport = async () => {
    const reason = prompt('Please specify a reason for reporting this post:');
    if (!reason) return;
    try {
      await socialService.reportContent({
        targetType: 'post',
        targetId: post._id,
        reason,
      });
      alert('Post reported for administrator moderation. Thank you for keeping GoReflexa safe.');
    } catch (err: any) {
      alert(err.message || 'Failed to report post');
    }
  };

  const formatRelativeTime = (iso: string) => {
    const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <div
      id={`post-${post._id}`}
      className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl overflow-hidden shadow-card transition-all mb-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link href={`/profile/${post.user.username}`} className="flex items-center gap-3 group min-w-0">
            <div className="h-10 w-10 rounded-full overflow-hidden border border-[#E3DDD0] bg-[#DCE7DF] group-hover:scale-105 transition-transform shrink-0">
              <img
                src={getOptimizedAvatarUrl(post.user.avatar) || getDefaultAvatar(post.user.name)}
                alt={post.user.name}
                loading={prioritizeMedia ? 'eager' : 'lazy'}
                decoding="async"
                className="h-full w-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(post.user.name);
                }}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-extrabold text-[#263746] group-hover:text-[#174F4B] transition truncate">
                  {post.user.name}
                </span>
                <span className="text-xs text-[#48565C] truncate">@{post.user.username}</span>
                {post.postType === 'note' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCE7DF] text-[#174F4B] px-2 py-0.5 text-[10px] font-bold">
                    <StickyNote className="h-3 w-3" />
                    <span>Note</span>
                  </span>
                )}
                {post.visibility === 'private' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F0E6] border border-[#E3DDD0] text-[#48565C] px-2 py-0.5 text-[10px] font-bold">
                    <Lock className="h-2.5 w-2.5" />
                    <span>Just Me</span>
                  </span>
                )}
                {post.visibility === 'custom' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCE7DF]/70 text-[#174F4B] px-2 py-0.5 text-[10px] font-bold">
                    <Users className="h-2.5 w-2.5" />
                    <span>Custom</span>
                  </span>
                )}
                {post.status === 'scheduled' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#174F4B] text-[#FAF7F0] px-2 py-0.5 text-[10px] font-bold">
                    <span>Scheduled</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#48565C] truncate">
                {post.location ? `${post.location} · ` : ''}
                {formatRelativeTime(post.createdAt)}
              </p>
            </div>
          </Link>
        </div>

        {/* Options Menu */}
        <div className="relative shrink-0">
          <button
            onClick={() => setShowOptions(!showOptions)}
            aria-label="Post options"
            className="p-1.5 rounded-full hover:bg-[#DCE7DF]/60 text-[#263746] transition cursor-pointer"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>

          {showOptions && (
            <div className="absolute right-0 top-9 z-20 w-44 bg-[#FAF7F0] border border-[#E3DDD0] rounded-2xl shadow-elevated p-1.5 text-xs text-[#263746]">
              {isOwnPost ? (
                <>
                  <button
                    onClick={() => {
                      setShowOptions(false);
                      if (onEditPost) onEditPost(post);
                    }}
                    className="w-full flex items-center space-x-2 px-3 py-2 text-[#263746] hover:bg-[#DCE7DF]/50 rounded-xl transition font-semibold cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-[#174F4B]" />
                    <span>Edit Post</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowOptions(false);
                      handleDelete();
                    }}
                    className="w-full flex items-center space-x-2 px-3 py-2 text-[#B93844] hover:bg-[#B93844]/10 rounded-xl transition font-semibold cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Post</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={() => {
                    setShowOptions(false);
                    handleReport();
                  }}
                  className="w-full flex items-center space-x-2 px-3 py-2 text-[#48565C] hover:text-[#263746] hover:bg-[#DCE7DF]/50 rounded-xl transition cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>Report</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Post Content Area (Immersive Media Card) */}
      <div className="px-3.5 pb-1">
        <div className="w-full min-w-0">
          {post.postType === 'note' && mediaList.length === 0 && post.caption && (
            <div
              data-testid={`note-post-body-${post._id}`}
              onDoubleClick={handleDoubleTap}
              onTouchStart={handlePostTouchStart}
              onTouchEnd={handlePostTouchEnd}
              className="relative rounded-2xl border border-[#DCE7DF] bg-gradient-to-br from-[#F5F0E6] to-[#DCE7DF]/45 p-5 min-h-[160px] flex items-center select-none cursor-pointer overflow-hidden"
            >
              <p className="text-sm sm:text-base text-[#263746] leading-relaxed whitespace-pre-wrap break-words font-medium">
                {post.caption}
              </p>
              {showHeartPop && (
                <div
                  data-testid={`double-tap-heart-${post._id}`}
                  className="absolute inset-0 flex items-center justify-center pointer-events-none"
                >
                  <Heart className="h-20 w-20 fill-[#E04352] text-[#E04352] drop-shadow-[0_0_24px_rgba(224,67,82,0.65)] animate-ping" />
                </div>
              )}
            </div>
          )}

          {mediaList.length > 0 && (
            <div
              data-testid={`post-media-container-${post._id}`}
              data-post-carousel={mediaList.length > 1 ? 'true' : undefined}
              className="relative bg-[#EAE4D7] rounded-2xl aspect-[4/4.3] sm:aspect-[4/3.6] flex items-center justify-center overflow-hidden select-none cursor-pointer"
              onDoubleClick={handleDoubleTap}
              onTouchStart={handlePostTouchStart}
              onTouchEnd={handlePostTouchEnd}
            >
              {currentMedia && currentMedia.type === 'audio' ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full h-full bg-gradient-to-br from-[#174F4B] to-[#263746] p-6 flex flex-col items-center justify-center gap-3 text-[#FAF7F0]"
                >
                  <span className="text-xs font-extrabold tracking-wide uppercase text-[#DCE7DF]">
                    Voice Reflection
                  </span>
                  <audio
                    src={getMediaUrl(currentMedia.url)}
                    controls
                    preload="metadata"
                    className="w-full max-w-xs"
                  />
                </div>
              ) : currentMedia && currentMedia.type === 'video' ? (
                <video
                  src={getMediaUrl(currentMedia.url)}
                  poster={
                    currentMedia.thumbnailUrl
                      ? getMediaUrl(currentMedia.thumbnailUrl)
                      : getVideoPosterUrl(currentMedia.url) || '/images/moment-forest-card.jpg'
                  }
                  controls
                  playsInline
                  preload="metadata"
                  onTimeUpdate={(e) => {
                    const start = currentMedia.trimStartSec ?? 0;
                    const end = currentMedia.trimEndSec ?? 0;
                    if (end > start && e.currentTarget.currentTime >= end) {
                      e.currentTarget.currentTime = start;
                      e.currentTarget.pause();
                    }
                  }}
                  className="w-full h-full object-cover bg-[#142322]"
                />
              ) : (
                <>
                  {!mediaLoaded && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#EAE4D7] via-[#DCE7DF]/60 to-[#EFE8DA] animate-pulse"
                    />
                  )}
                  <img
                    src={getOptimizedFeedImageUrl(currentMedia?.url, 720)}
                    alt={post.caption ? post.caption.slice(0, 80) : 'Post media'}
                    loading={prioritizeMedia ? 'eager' : 'lazy'}
                    fetchPriority={prioritizeMedia ? 'high' : 'auto'}
                    decoding={prioritizeMedia ? 'sync' : 'async'}
                    onLoad={() => setMediaLoaded(true)}
                    onError={(e) => {
                      const img = e.currentTarget as HTMLImageElement;
                      const fallback = getMediaUrl(currentMedia?.url);
                      if (fallback && img.src !== fallback) {
                        img.src = fallback;
                      } else {
                        setMediaLoaded(true);
                      }
                    }}
                    draggable={false}
                    className="relative z-[1] w-full h-full object-cover"
                  />
                </>
              )}

              {/* Multi-image Indicator matching Reference 2 (e.g. 1/3) */}
              {mediaList.length > 1 && (
                <div className="absolute top-3 right-3 z-10 rounded-full bg-[#263746]/85 px-2.5 py-0.5 text-[11px] font-bold text-[#FAF7F0] tabular-nums">
                  {currentMediaIdx + 1}/{mediaList.length}
                </div>
              )}

              {showHeartPop && (
                <div
                  data-testid={`double-tap-heart-${post._id}`}
                  className="absolute inset-0 flex items-center justify-center pointer-events-none z-20"
                >
                  <Heart className="h-24 w-24 fill-[#E04352] text-[#E04352] drop-shadow-[0_0_28px_rgba(224,67,82,0.75)] animate-ping" />
                </div>
              )}

              {mediaList.length > 1 && (
                <>
                  {currentMediaIdx > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentMediaIdx((prev) => prev - 1);
                      }}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-[#263746]/65 text-white flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  )}
                  {currentMediaIdx < mediaList.length - 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentMediaIdx((prev) => prev + 1);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-[#263746]/65 text-white flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}

                  <div className="absolute bottom-2.5 inset-x-0 flex justify-center space-x-1.5 z-10 pointer-events-none">
                    {mediaList.map((_, i) => (
                      <div
                        key={i}
                        className={`h-1.5 rounded-full transition-all ${
                          i === currentMediaIdx ? 'w-4 bg-[#FAF7F0]' : 'w-1.5 bg-white/50'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {mediaList.length === 0 && post.caption && post.postType !== 'note' && (
            <div
              onDoubleClick={handleDoubleTap}
              onTouchStart={handlePostTouchStart}
              onTouchEnd={handlePostTouchEnd}
              className="relative p-4 rounded-2xl bg-[#F5F0E6] border border-[#E3DDD0] min-h-[120px] flex items-center select-none cursor-pointer overflow-hidden"
            >
              <p className="text-sm font-medium text-[#263746] leading-relaxed whitespace-pre-wrap">
                {post.caption}
              </p>
              {showHeartPop && (
                <div
                  data-testid={`double-tap-heart-${post._id}`}
                  className="absolute inset-0 flex items-center justify-center pointer-events-none"
                >
                  <Heart className="h-20 w-20 fill-[#E04352] text-[#E04352] drop-shadow-[0_0_24px_rgba(224,67,82,0.65)] animate-ping" />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Horizontal Action Bar: Like, Comment, Share, Bookmark */}
      <div
        data-testid={`post-bottom-actions-${post._id}`}
        className="flex items-center justify-between px-4 pt-3 pb-1.5"
      >
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={handleToggleLike}
            disabled={isLikePending}
            aria-pressed={isLiked}
            aria-label={isLiked ? 'Unlike post' : 'Like post'}
            data-testid={`post-like-btn-${post._id}`}
            data-liked={isLiked ? 'true' : 'false'}
            className="inline-flex items-center gap-1.5 group cursor-pointer focus:outline-none active:scale-95 disabled:opacity-80"
          >
            <Heart
              className={`h-5 w-5 transition-transform duration-150 group-hover:scale-110 ${
                isLiked
                  ? 'fill-[#E04352] text-[#E04352] scale-105'
                  : 'text-[#263746] group-hover:text-[#E04352]'
              }`}
            />
            <span
              data-testid={`post-like-count-${post._id}`}
              className={`text-xs sm:text-sm font-bold tabular-nums ${
                isLiked ? 'text-[#263746]' : 'text-[#263746]'
              }`}
            >
              {likesCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(post)}
            aria-label="Comments"
            data-testid={`post-comment-btn-${post._id}`}
            className="inline-flex items-center gap-1.5 group cursor-pointer focus:outline-none active:scale-95 text-[#263746] hover:text-[#174F4B]"
          >
            <MessageCircle className="h-5 w-5 transition" />
            <span className="text-xs sm:text-sm font-bold tabular-nums">
              {post.commentsCount || 0}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenShare(post)}
            aria-label="Share post"
            data-testid={`post-share-btn-${post._id}`}
            className="inline-flex items-center gap-1.5 group cursor-pointer focus:outline-none active:scale-95 text-[#263746] hover:text-[#174F4B]"
          >
            <Share2 className="h-5 w-5 transition" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleToggleSave}
          aria-label={isSaved ? 'Remove bookmark' : 'Save post'}
          data-testid={`post-save-btn-${post._id}`}
          className="inline-flex items-center justify-center rounded-full p-1 text-[#263746] hover:text-[#174F4B] transition cursor-pointer active:scale-95"
        >
          <Bookmark className={`h-5 w-5 ${isSaved ? 'fill-[#174F4B] text-[#174F4B]' : ''}`} />
        </button>
      </div>

      {/* Caption, Milestone, Hashtags & View Comments */}
      <div className="px-4 pt-1 pb-4">
        {post.habitRef && (
          <div className="inline-flex items-center space-x-1.5 bg-[#DCE7DF] px-2.5 py-1 rounded-full text-[11px] font-bold text-[#174F4B] mb-2">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Habit Milestone: {post.habitRef.name}</span>
            <span className="text-[10px] bg-[#FAF7F0] px-1.5 rounded-full text-[#174F4B]">
              🔥 {post.habitRef.currentStreak}d
            </span>
          </div>
        )}

        {post.taggedUsers && post.taggedUsers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 mb-1.5 text-[11px] font-semibold text-[#48565C]">
            <span>with</span>
            {post.taggedUsers.map((tu, idx) => (
              <Link
                key={tu._id}
                href={`/profile/${tu.username}`}
                className="font-bold text-[#174F4B] hover:underline"
              >
                @{tu.username}
                {idx < (post.taggedUsers?.length || 0) - 1 ? ',' : ''}
              </Link>
            ))}
          </div>
        )}

        {mediaList.length > 0 && post.caption && (
          <div className="text-xs sm:text-sm text-[#263746] leading-relaxed whitespace-pre-wrap">
            <span className="font-extrabold mr-1.5">{post.user.name}</span>
            <span className="text-[#263746]/85">{post.caption}</span>
          </div>
        )}

        {post.hashtags && post.hashtags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {post.hashtags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectHashtag?.(tag)}
                className="inline-flex items-center text-[11px] font-bold text-[#174F4B] bg-[#DCE7DF]/70 hover:bg-[#174F4B] hover:text-[#FAF7F0] px-2.5 py-0.5 rounded-full transition cursor-pointer"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}

        {(post.commentsCount || 0) > 0 && (
          <button
            onClick={() => onOpenComments(post)}
            className="text-xs font-medium text-[#48565C] mt-1.5 block hover:text-[#174F4B] hover:underline cursor-pointer"
          >
            View all {post.commentsCount} comments
          </button>
        )}
      </div>
    </div>
  );
});
PostCard.displayName = 'PostCard';
