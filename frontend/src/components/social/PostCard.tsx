'use client';

import React, { useState } from 'react';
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
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface PostCardProps {
  post: Post;
  onPostDeleted?: (postId: string) => void;
  onEditPost?: (post: Post) => void;
  onOpenComments: (post: Post) => void;
  onOpenShare: (post: Post) => void;
  onSelectHashtag?: (tag: string) => void;
}

export const PostCard: React.FC<PostCardProps> = React.memo(({
  post,
  onPostDeleted,
  onEditPost,
  onOpenComments,
  onOpenShare,
  onSelectHashtag,
}) => {
  const { user } = useAuth();
  const [currentMediaIdx, setCurrentMediaIdx] = useState(0);
  const [isLiked, setIsLiked] = useState(post.isLiked || false);
  const [likesCount, setLikesCount] = useState(post.likesCount || 0);
  const [isSaved, setIsSaved] = useState(post.isSaved || false);
  const [showOptions, setShowOptions] = useState(false);
  const [showHeartPop, setShowHeartPop] = useState(false);

  const isOwnPost = post.user._id === (user?.id || (user as any)?._id);
  const mediaList = post.media || [];
  const currentMedia = mediaList[currentMediaIdx];

  const handleToggleLike = async () => {
    // Optimistic update
    const nextLiked = !isLiked;
    setIsLiked(nextLiked);
    setLikesCount((prev) => (nextLiked ? prev + 1 : Math.max(0, prev - 1)));

    try {
      const res = await socialService.toggleLikePost(post._id);
      if (res.success && res.data) {
        setIsLiked(res.data.isLiked);
        setLikesCount(res.data.likesCount);
      }
    } catch {
      // Revert on error
      setIsLiked(!nextLiked);
      setLikesCount((prev) => (!nextLiked ? prev + 1 : Math.max(0, prev - 1)));
    }
  };

  const handleDoubleTap = () => {
    if (!isLiked) {
      handleToggleLike();
    }
    setShowHeartPop(true);
    setTimeout(() => setShowHeartPop(false), 900);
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

  return (
    <div
      id={`post-${post._id}`}
      className="bg-[#141416] border border-[#2C2D31] rounded-3xl overflow-hidden shadow-card transition-all mb-6 hover:border-[#2C2D31]/80"
    >
      {/* Header */}
      <div className="flex items-center justify-between p-3.5 px-4">
        <div className="flex items-center space-x-3">
          <Link href={`/profile/${post.user.username}`} className="flex items-center space-x-3 group">
            <div className="h-10 w-10 rounded-full overflow-hidden border border-[#2C2D31] bg-[#2E3036] group-hover:scale-105 transition-transform shrink-0">
              <img
                src={getMediaUrl(post.user.avatar) || getDefaultAvatar(post.user.name)}
                alt={post.user.name}
                className="h-full w-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(post.user.name);
                }}
              />
            </div>
            <div>
              <div className="flex items-center space-x-1.5 flex-wrap">
                <span className="text-xs font-extrabold text-white group-hover:text-[#C77D84] transition">
                  {post.user.name}
                </span>
                <span className="text-[11px] text-[#8A8D93]">@{post.user.username}</span>
              </div>
              {post.location && (
                <p className="text-[10px] text-[#8A8D93]">{post.location}</p>
              )}
            </div>
          </Link>

          {/* Friends-Only Audience Badge (All posts are automatically friends-only) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {post.postType === 'note' && (
              <span className="inline-flex items-center space-x-1 rounded-full bg-[#A63D46]/15 text-[#E5A3A9] px-2 py-0.5 text-[10px] font-bold border border-[#A63D46]/30 shrink-0">
                <StickyNote className="h-3 w-3 text-[#A63D46]" />
                <span>Note</span>
              </span>
            )}
            <span className="inline-flex items-center space-x-1 rounded-full bg-[#1A1A1D] text-[#A5A8AE] px-2 py-0.5 text-[10px] font-semibold border border-[#2C2D31] shrink-0">
              <Users className="h-3 w-3 text-[#A63D46]" />
              <span>Friends</span>
            </span>
          </div>
        </div>

        {/* Options Menu */}
        <div className="relative">
          <button
            onClick={() => setShowOptions(!showOptions)}
            className="p-1.5 rounded-full hover:bg-[#1A1A1D] text-[#8A8D93] hover:text-white transition cursor-pointer"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {showOptions && (
            <div className="absolute right-0 top-8 z-20 w-40 bg-[#1A1A1D] border border-[#2C2D31] rounded-2xl shadow-xl p-1.5 text-xs text-white">
              {isOwnPost ? (
                <>
                  <button
                    onClick={() => {
                      setShowOptions(false);
                      if (onEditPost) onEditPost(post);
                    }}
                    className="w-full flex items-center space-x-2 px-3 py-2 text-white hover:bg-[#141416] rounded-xl transition font-semibold cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-[#A63D46]" />
                    <span>Edit Post</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowOptions(false);
                      handleDelete();
                    }}
                    className="w-full flex items-center space-x-2 px-3 py-2 text-[#A63D46] hover:bg-[#A63D46]/10 rounded-xl transition font-semibold cursor-pointer"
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
                  className="w-full flex items-center space-x-2 px-3 py-2 text-[#8A8D93] hover:text-white hover:bg-[#141416] rounded-xl transition cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>Report</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Note Card Body */}
      {post.postType === 'note' && mediaList.length === 0 && post.caption && (
        <div
          data-testid={`note-post-body-${post._id}`}
          className="mx-4 mb-2 rounded-2xl border border-[#A63D46]/30 bg-gradient-to-br from-[#1A1A1D] to-[#141416] p-5"
        >
          <p className="text-sm sm:text-base text-white leading-relaxed whitespace-pre-wrap break-words font-medium">
            {post.caption}
          </p>
        </div>
      )}

      {/* Media Carousel (if media exists) */}
      {mediaList.length > 0 && (
        <div
          className="relative bg-black aspect-square flex items-center justify-center overflow-hidden select-none cursor-pointer"
          onDoubleClick={handleDoubleTap}
        >
          {currentMedia && currentMedia.type === 'video' ? (
            <video
              src={getMediaUrl(currentMedia.url)}
              controls
              playsInline
              preload="metadata"
              className="w-full h-full object-contain"
            />
          ) : (
            <img
              src={getMediaUrl(currentMedia?.url)}
              alt="Post media"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-contain"
            />
          )}

          {/* Double-tap heart pop animation */}
          {showHeartPop && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none animate-ping">
              <Heart className="h-24 w-24 fill-[#A63D46] text-[#A63D46] opacity-90" />
            </div>
          )}

          {/* Carousel Nav Arrows */}
          {mediaList.length > 1 && (
            <>
              {currentMediaIdx > 0 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentMediaIdx((prev) => prev - 1);
                  }}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:scale-110 transition-transform"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              {currentMediaIdx < mediaList.length - 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentMediaIdx((prev) => prev + 1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:scale-110 transition-transform"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}

              {/* Dot Indicators */}
              <div className="absolute bottom-2.5 inset-x-0 flex justify-center space-x-1.5 z-10 pointer-events-none">
                {mediaList.map((_, i) => (
                  <div
                    key={i}
                    className={`h-1.5 rounded-full transition-all ${
                      i === currentMediaIdx ? 'w-4 bg-[#A63D46]' : 'w-1.5 bg-white/40'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Action Bar & Content */}
      <div className="p-3.5 px-4">
        {/* If text-only non-note post without media, display caption prominently here */}
        {mediaList.length === 0 && post.caption && post.postType !== 'note' && (
          <div className="p-3.5 mb-3 rounded-2xl bg-[#141416] border border-[#2C2D31]">
            <p className="text-sm font-medium text-white leading-relaxed whitespace-pre-wrap">
              {post.caption}
            </p>
          </div>
        )}

        <div className="flex items-center justify-between pb-2">
          <div className="flex items-center space-x-4">
            {/* Like */}
            <button
              onClick={handleToggleLike}
              className="flex items-center space-x-1.5 group transition cursor-pointer"
            >
              <Heart
                className={`h-5 w-5 transition-transform group-hover:scale-115 ${
                  isLiked ? 'fill-[#A63D46] text-[#A63D46]' : 'text-white'
                }`}
              />
              <span className={`text-xs font-bold ${isLiked ? 'text-[#A63D46]' : 'text-white'}`}>
                {likesCount}
              </span>
            </button>

            {/* Comments */}
            <button
              onClick={() => onOpenComments(post)}
              className="flex items-center space-x-1.5 text-white hover:text-[#A63D46] transition cursor-pointer"
            >
              <MessageCircle className="h-5 w-5" />
              <span className="text-xs font-bold">{post.commentsCount || 0}</span>
            </button>

            {/* Share */}
            <button
              onClick={() => onOpenShare(post)}
              className="text-white hover:text-[#A63D46] transition cursor-pointer"
            >
              <Share2 className="h-5 w-5" />
            </button>
          </div>

          {/* Bookmark */}
          <button
            onClick={handleToggleSave}
            className="text-white hover:text-[#A63D46] transition cursor-pointer"
          >
            <Bookmark className={`h-5 w-5 ${isSaved ? 'fill-[#A63D46] text-[#A63D46]' : ''}`} />
          </button>
        </div>

        {/* Tagged Habit Milestone Badge */}
        {post.habitRef && (
          <div className="inline-flex items-center space-x-1.5 bg-[#A63D46]/15 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#A63D46] mb-2 border border-[#A63D46]/30">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Habit Milestone: {post.habitRef.name}</span>
            <span className="text-[10px] bg-black/40 px-1.5 rounded-sm text-[#FFB547]">
              🔥 {post.habitRef.currentStreak}d
            </span>
          </div>
        )}

        {/* Caption (when media was present) */}
        {mediaList.length > 0 && post.caption && (
          <div className="text-xs sm:text-sm text-white leading-relaxed whitespace-pre-wrap">
            <span className="font-extrabold mr-1.5 text-white">{post.user.username}</span>
            <span className="text-[#8A8D93]">{post.caption}</span>
          </div>
        )}

        {/* Clickable Hashtags */}
        {post.hashtags && post.hashtags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {post.hashtags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectHashtag?.(tag)}
                className="inline-flex items-center text-[11px] font-bold text-[#A63D46] bg-[#1A1A1D] hover:bg-[#A63D46]/20 hover:text-white px-2 py-0.5 rounded-full border border-[#2C2D31] transition cursor-pointer"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}

        {/* View Comments link */}
        {(post.commentsCount || 0) > 0 && (
          <button
            onClick={() => onOpenComments(post)}
            className="text-[11px] font-medium text-[#8A8D93] mt-1.5 block hover:text-[#8A8D93] hover:underline cursor-pointer"
          >
            View all {post.commentsCount} comments
          </button>
        )}

        <div className="text-[10px] text-[#8A8D93] mt-1 uppercase tracking-wider">
          {new Date(post.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
        </div>
      </div>
    </div>
  );
});
PostCard.displayName = 'PostCard';
