'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import { MobileBottomNav } from '../../components/MobileBottomNav';
import { MomentsExperience } from '../../components/moments/MomentsExperience';
import { PostCard } from '../../components/social/PostCard';
import type { CreatePostType } from '../../components/social/CreatePostModal';
import { socialService, Post } from '../../services/socialService';
import { StoryGroup } from '../../services/storyService';
import { Camera, Plus, Sparkles, Lock, Crown, ArrowRight, ImagePlus, Loader2, ChevronLeft } from 'lucide-react';
import { isAccountActivatedUser } from '../../utils/roleUtils';
import LoadingScreen from '../../components/LoadingScreen';

const MomentViewerModal = dynamic(
  () => import('../../components/moments/MomentViewerModal').then((m) => m.MomentViewerModal),
  { ssr: false }
);
const CaptureMomentModal = dynamic(
  () => import('../../components/moments/CaptureMomentModal').then((m) => m.CaptureMomentModal),
  { ssr: false }
);
const MyMomentsModal = dynamic(
  () => import('../../components/moments/MyMomentsModal').then((m) => m.MyMomentsModal),
  { ssr: false }
);
const CreatePostModal = dynamic(
  () => import('../../components/social/CreatePostModal').then((m) => m.CreatePostModal),
  { ssr: false }
);
const EditPostModal = dynamic(
  () => import('../../components/social/EditPostModal').then((m) => m.EditPostModal),
  { ssr: false }
);
const CommentDrawer = dynamic(
  () => import('../../components/social/CommentDrawer').then((m) => m.CommentDrawer),
  { ssr: false }
);
const ShareModal = dynamic(
  () => import('../../components/social/ShareModal').then((m) => m.ShareModal),
  { ssr: false }
);

interface FeedCacheSnapshot {
  userId: string;
  tagKey: string;
  posts: Post[];
  nextCursor: string | null;
  hasMore: boolean;
  scrollY: number;
  cachedAt: number;
}

const FEED_CACHE_TTL_MS = 45_000;
const feedMemoryCache = new Map<string, FeedCacheSnapshot>();

function getFeedCacheKey(userId: string, tag: string | null): string {
  return `feed_snap:${userId}:${tag || 'all'}`;
}

function readFeedCache(userId: string, tag: string | null): FeedCacheSnapshot | null {
  if (!userId) return null;
  const key = getFeedCacheKey(userId, tag);
  const mem = feedMemoryCache.get(key);
  if (mem && mem.userId === userId && Date.now() - mem.cachedAt < FEED_CACHE_TTL_MS) {
    return mem;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as FeedCacheSnapshot;
        if (parsed.userId === userId && Date.now() - parsed.cachedAt < FEED_CACHE_TTL_MS) {
          feedMemoryCache.set(key, parsed);
          return parsed;
        }
        sessionStorage.removeItem(key);
      }
    } catch {
      // ignore storage errors
    }
  }
  return null;
}

function writeFeedCache(snapshot: FeedCacheSnapshot): void {
  const key = getFeedCacheKey(snapshot.userId, snapshot.tagKey === 'all' ? null : snapshot.tagKey);
  feedMemoryCache.set(key, snapshot);
  if (typeof window !== 'undefined') {
    try {
      // Cap sessionStorage snapshot at first 30 posts to stay ultra-lightweight
      const bounded = { ...snapshot, posts: snapshot.posts.slice(0, 30) };
      sessionStorage.setItem(key, JSON.stringify(bounded));
    } catch {
      // ignore quota limits
    }
  }
}

export default function FeedPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const isActivated = isAccountActivatedUser(user);
  const currentUserId = String(user?.id || (user as any)?._id || '');

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [subscriptionLockedCode, setSubscriptionLockedCode] = useState<
    'SUBSCRIPTION_REQUIRED' | 'SUBSCRIPTION_EXPIRED' | null
  >(null);
  const pageRef = useRef<number>(1);

  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [createPostInitialType, setCreatePostInitialType] = useState<CreatePostType>('photo');
  const [selectedPostForEdit, setSelectedPostForEdit] = useState<Post | null>(null);

  const [isMomentsOverlayOpen, setIsMomentsOverlayOpen] = useState(false);
  const [isCaptureMomentOpen, setIsCaptureMomentOpen] = useState(false);
  const [isMyMomentsOpen, setIsMyMomentsOpen] = useState(false);
  const [activeMomentGroup, setActiveMomentGroup] = useState<StoryGroup | null>(null);
  const [allMomentGroups, setAllMomentGroups] = useState<StoryGroup[]>([]);
  const [initialMomentId, setInitialMomentId] = useState<string | null>(null);
  const [isMomentViewerOpen, setIsMomentViewerOpen] = useState(false);
  const [viewedMomentIds, setViewedMomentIds] = useState<Set<string>>(new Set());

  const [selectedPostForComments, setSelectedPostForComments] = useState<Post | null>(null);
  const [selectedPostForShare, setSelectedPostForShare] = useState<Post | null>(null);

  const edgeTouchStartRef = useRef<{
    x: number;
    y: number;
    startTime: number;
    lockedAxis?: 'h' | 'v' | 'ignored';
  } | null>(null);
  const feedSwipeContainerRef = useRef<HTMLDivElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const prefetchAbortRef = useRef<AbortController | null>(null);
  const prefetchedPagesRef = useRef<
    Map<string, { posts: Post[]; nextCursor: string | null; hasMore: boolean }>
  >(new Map());
  const scrollYRef = useRef<number>(0);
  const loadMoreInFlightRef = useRef<boolean>(false);

  const isAnyOverlayOpen =
    isSidebarOpen ||
    isMomentsOverlayOpen ||
    isCaptureMomentOpen ||
    isMyMomentsOpen ||
    isMomentViewerOpen ||
    isCreatePostOpen ||
    !!selectedPostForEdit ||
    !!selectedPostForComments ||
    !!selectedPostForShare;

  const openCreatePost = useCallback(
    (type: CreatePostType = 'photo') => {
      setIsCreateMenuOpen(false);
      if (!isActivated || subscriptionLockedCode) {
        const reason =
          subscriptionLockedCode === 'SUBSCRIPTION_EXPIRED' || user?.subscriptionStatus === 'expired'
            ? 'expired'
            : 'feed';
        router.push(`/payment?reason=${reason}&next=/feed`);
        return;
      }
      setCreatePostInitialType(type);
      setIsCreatePostOpen(true);
    },
    [isActivated, subscriptionLockedCode, user?.subscriptionStatus, router]
  );

  const openCaptureMoment = useCallback(() => {
    setIsCreateMenuOpen(false);
    if (!isActivated || subscriptionLockedCode) {
      const reason =
        subscriptionLockedCode === 'SUBSCRIPTION_EXPIRED' || user?.subscriptionStatus === 'expired'
          ? 'expired'
          : 'feed';
      setIsMomentsOverlayOpen(false);
      router.push(`/payment?reason=${reason}&next=/feed`);
      return;
    }
    setIsCaptureMomentOpen(true);
  }, [isActivated, subscriptionLockedCode, user?.subscriptionStatus, router]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  // Background prefetch next cursor page before user reaches the bottom
  const prefetchCursorPage = useCallback(
    async (cursor: string | null, tag: string | null) => {
      if (!cursor || !currentUserId) return;
      const prefetchKey = `${currentUserId}:${tag || 'all'}:${cursor}`;
      if (prefetchedPagesRef.current.has(prefetchKey)) return;

      prefetchAbortRef.current?.abort();
      const ctrl = new AbortController();
      prefetchAbortRef.current = ctrl;

      try {
        const res = await socialService.getFeed({
          cursor,
          limit: 10,
          tab: 'friends',
          tag: tag || undefined,
          signal: ctrl.signal,
        });
        if (res.success && res.data && !ctrl.signal.aborted) {
          prefetchedPagesRef.current.set(prefetchKey, {
            posts: res.data.posts || [],
            nextCursor: res.data.nextCursor ?? res.data.pagination?.nextCursor ?? null,
            hasMore: Boolean(res.data.hasMore ?? res.data.pagination?.hasMore),
          });
        }
      } catch {
        // Non-blocking prefetch
      }
    },
    [currentUserId]
  );

  const loadInitialFeed = useCallback(
    async (tag = selectedTag, forceRefresh = false) => {
      if (!currentUserId) return;

      abortControllerRef.current?.abort();
      prefetchAbortRef.current?.abort();

      // Instant cache hydration on back navigation (scroll & posts restored before background refresh)
      if (!forceRefresh) {
        const cached = readFeedCache(currentUserId, tag);
        if (cached && cached.posts.length > 0) {
          setPosts(cached.posts);
          setNextCursor(cached.nextCursor);
          setHasMore(cached.hasMore);
          setLoading(false);
          if (typeof window !== 'undefined' && cached.scrollY > 0) {
            requestAnimationFrame(() => window.scrollTo(0, cached.scrollY));
          }
          if (cached.nextCursor) {
            prefetchCursorPage(cached.nextCursor, tag);
          }
          return;
        }
      }

      const ctrl = new AbortController();
      abortControllerRef.current = ctrl;

      try {
        setLoading(true);
        setFeedError(null);
        const res = await socialService.getFeed({
          limit: 10,
          tab: 'friends',
          tag: tag || undefined,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return;
        if (res.success && res.data) {
          setSubscriptionLockedCode(null);
          pageRef.current = 1;
          const fetchedPosts: Post[] = res.data.posts || [];
          const nextCur: string | null =
            res.data.nextCursor ?? res.data.pagination?.nextCursor ?? null;
          const more = Boolean(
            res.data.hasMore ?? res.data.pagination?.hasNext ?? res.data.pagination?.hasMore
          );

          setPosts(fetchedPosts);
          setNextCursor(nextCur);
          setHasMore(more);

          writeFeedCache({
            userId: currentUserId,
            tagKey: tag || 'all',
            posts: fetchedPosts,
            nextCursor: nextCur,
            hasMore: more,
            scrollY: 0,
            cachedAt: Date.now(),
          });

          if (more && nextCur) {
            prefetchCursorPage(nextCur, tag);
          }
        }
      } catch (err: any) {
        if (ctrl.signal.aborted || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
          return;
        }
        const code = err?.response?.data?.code;
        if (
          err?.response?.status === 403 &&
          (code === 'SUBSCRIPTION_REQUIRED' || code === 'SUBSCRIPTION_EXPIRED')
        ) {
          setSubscriptionLockedCode(code);
          setFeedError(null);
        } else {
          setFeedError(err.response?.data?.message || 'Unable to load social feed right now.');
        }
      } finally {
        if (!ctrl.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [currentUserId, selectedTag, prefetchCursorPage]
  );

  const loadMoreFeed = useCallback(async () => {
    if (!hasMore || loadingMore || loadMoreInFlightRef.current || !currentUserId) {
      return;
    }

    loadMoreInFlightRef.current = true;
    setLoadingMore(true);

    const prefetchKey = nextCursor ? `${currentUserId}:${selectedTag || 'all'}:${nextCursor}` : '';
    const prefetched = prefetchKey ? prefetchedPagesRef.current.get(prefetchKey) : undefined;

    try {
      let incomingPosts: Post[] = [];
      let nextCur: string | null = null;
      let more = false;

      if (prefetched) {
        prefetchedPagesRef.current.delete(prefetchKey);
        incomingPosts = prefetched.posts;
        nextCur = prefetched.nextCursor;
        more = prefetched.hasMore;
      } else {
        const nextPage = nextCursor ? undefined : pageRef.current + 1;
        const res = await socialService.getFeed({
          ...(nextCursor ? { cursor: nextCursor } : { page: nextPage }),
          limit: 10,
          tab: 'friends',
          tag: selectedTag || undefined,
        });
        if (res.success && res.data) {
          if (nextPage) pageRef.current = nextPage;
          incomingPosts = res.data.posts || [];
          nextCur = res.data.nextCursor ?? res.data.pagination?.nextCursor ?? null;
          more = Boolean(
            res.data.hasMore ?? res.data.pagination?.hasNext ?? res.data.pagination?.hasMore
          );
        }
      }

      setPosts((prev) => {
        const existingIds = new Set(prev.map((p) => p._id));
        const deduped = incomingPosts.filter((p) => !existingIds.has(p._id));
        const merged = [...prev, ...deduped];
        writeFeedCache({
          userId: currentUserId,
          tagKey: selectedTag || 'all',
          posts: merged,
          nextCursor: nextCur,
          hasMore: more,
          scrollY: scrollYRef.current,
          cachedAt: Date.now(),
        });
        return merged;
      });
      setNextCursor(nextCur);
      setHasMore(more);

      if (more && nextCur) {
        prefetchCursorPage(nextCur, selectedTag);
      }
    } catch {
      // Allow retrying on subsequent scroll intersection
    } finally {
      loadMoreInFlightRef.current = false;
      setLoadingMore(false);
    }
  }, [hasMore, nextCursor, loadingMore, currentUserId, selectedTag, prefetchCursorPage]);

  useEffect(() => {
    if (isAuthenticated && currentUserId) {
      loadInitialFeed(selectedTag);
    }
    return () => {
      abortControllerRef.current?.abort();
      prefetchAbortRef.current?.abort();
    };
  }, [isAuthenticated, currentUserId, selectedTag, loadInitialFeed]);

  // Infinite scroll & prefetch trigger via IntersectionObserver
  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          loadMoreFeed();
        }
      },
      { rootMargin: '500px 0px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadMoreFeed]);

  // Preserve scroll position continuously so navigating away & returning feels seamless
  useEffect(() => {
    if (typeof window === 'undefined' || !currentUserId) return;
    let rafPending = false;
    const onScroll = () => {
      scrollYRef.current = window.scrollY;
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        const cached = readFeedCache(currentUserId, selectedTag);
        if (cached) {
          writeFeedCache({ ...cached, scrollY: window.scrollY });
        }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [currentUserId, selectedTag]);

  const handlePostUpdated = useCallback(
    (updated: Post) => {
      setPosts((prev) => {
        const next = prev.map((p) => (p._id === updated._id ? { ...p, ...updated } : p));
        if (currentUserId) {
          writeFeedCache({
            userId: currentUserId,
            tagKey: selectedTag || 'all',
            posts: next,
            nextCursor,
            hasMore,
            scrollY: scrollYRef.current,
            cachedAt: Date.now(),
          });
        }
        return next;
      });
    },
    [currentUserId, selectedTag, nextCursor, hasMore]
  );

  const handlePostDeleted = useCallback(
    (postId: string) => {
      setPosts((prev) => {
        const next = prev.filter((p) => p._id !== postId);
        if (currentUserId) {
          writeFeedCache({
            userId: currentUserId,
            tagKey: selectedTag || 'all',
            posts: next,
            nextCursor,
            hasMore,
            scrollY: scrollYRef.current,
            cachedAt: Date.now(),
          });
        }
        return next;
      });
    },
    [currentUserId, selectedTag, nextCursor, hasMore]
  );

  const handleOpenComments = useCallback((p: Post) => setSelectedPostForComments(p), []);
  const handleOpenShare = useCallback((p: Post) => setSelectedPostForShare(p), []);
  const handleEditPost = useCallback((p: Post) => setSelectedPostForEdit(p), []);
  const handleSelectTag = useCallback((tag: string) => setSelectedTag(tag), []);

  const handleMomentViewed = useCallback((momentId: string) => {
    setViewedMomentIds((prev) => {
      if (prev.has(momentId)) return prev;
      const next = new Set(prev);
      next.add(momentId);
      return next;
    });
  }, []);

  // Native non-passive horizontal swipe-left-to-right handler to open Moments Capture camera directly
  // while locking out right-to-left opens, browser horizontal back-swipe navigation, and accidental jumps
  useEffect(() => {
    const el = feedSwipeContainerRef.current;
    if (!el) return;

    const setSwipeTransform = (offsetPx: number, animate: boolean) => {
      const target = feedSwipeContainerRef.current;
      if (!target) return;
      target.style.transition = animate ? 'transform 200ms ease-out' : 'none';
      target.style.transform = offsetPx !== 0 ? `translate3d(${offsetPx}px, 0, 0)` : '';
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isAnyOverlayOpen || e.touches.length !== 1) {
        edgeTouchStartRef.current = null;
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, textarea, select, video, [data-post-carousel]')) {
        edgeTouchStartRef.current = null;
        return;
      }
      const t = e.touches[0];
      edgeTouchStartRef.current = { x: t.clientX, y: t.clientY, startTime: Date.now() };
    };

    const onTouchMove = (e: TouchEvent) => {
      const start = edgeTouchStartRef.current;
      if (!start || e.touches.length !== 1) return;
      if (start.lockedAxis === 'v' || start.lockedAxis === 'ignored') return;

      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;

      if (!start.lockedAxis) {
        if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
          start.lockedAxis = 'v';
          setSwipeTransform(0, true);
          return;
        }
        if (dx > 12 && dx > Math.abs(dy) * 1.4) {
          start.lockedAxis = 'h';
        } else if (dx < -12 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          start.lockedAxis = 'ignored';
          setSwipeTransform(0, true);
          return;
        } else {
          return;
        }
      }

      if (start.lockedAxis === 'h') {
        if (e.cancelable) {
          e.preventDefault();
        }
        if (dx > 0) {
          setSwipeTransform(Math.min(72, dx * 0.4), false);
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const start = edgeTouchStartRef.current;
      edgeTouchStartRef.current = null;
      setSwipeTransform(0, true);
      if (!start || e.changedTouches.length === 0 || start.lockedAxis !== 'h') return;

      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      const elapsed = Date.now() - start.startTime;
      const passedDistance = dx >= 56 && dx >= Math.abs(dy) * 1.6 && Math.abs(dy) < 72;
      const passedFlick = dx >= 40 && elapsed < 260 && dx > Math.abs(dy) * 1.8 && Math.abs(dy) < 56;
      if (passedDistance || passedFlick) {
        openCaptureMoment();
      }
    };

    const onTouchCancel = () => {
      edgeTouchStartRef.current = null;
      setSwipeTransform(0, true);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [isAnyOverlayOpen, openCaptureMoment]);

  // Guard back navigation while Moments Capture Camera is open so back returns cleanly to Feed
  useEffect(() => {
    if (!isCaptureMomentOpen || typeof window === 'undefined') return;
    const marker = { goreflexaCameraOverlay: true };
    try {
      window.history.pushState(marker, '');
    } catch {}
    const onPopState = () => {
      setIsCaptureMomentOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      try {
        if ((window.history.state as any)?.goreflexaCameraOverlay) {
          window.history.back();
        }
      } catch {}
    };
  }, [isCaptureMomentOpen]);

  return (
    <div
      data-testid="social-feed-page"
      className="min-h-screen bg-[#F5F0E6] text-[#263746] flex flex-col font-sans transition-colors duration-150 overscroll-x-none"
    >
      <Navbar
        onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)}
        isSidebarOpen={isSidebarOpen}
        showAvatarOnMobile
      />

      <div className="flex flex-1 min-w-0">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <div
          ref={feedSwipeContainerRef}
          data-testid="social-feed-two-column"
          className="relative flex flex-1 min-w-0 touch-pan-y overscroll-x-none transition-transform duration-200 ease-out"
        >
          {/* Small, Subtle Right-Edge Chevron Handle to Open Moments (Matches Swipe-Left Direction) */}
          {!isMomentsOverlayOpen && (
            <button
              type="button"
              data-testid="feed-moments-arrow-btn"
              onClick={() => setIsMomentsOverlayOpen(true)}
              aria-label="Open Moments"
              title="Open Moments"
              className="fixed right-0 top-1/2 -translate-y-1/2 z-30 flex h-11 w-6 items-center justify-center rounded-l-2xl border border-r-0 border-[#E3DDD0] bg-[#FAF7F0] text-[#174F4B] shadow-[0_4px_14px_rgba(23,79,75,0.14)] hover:w-7 hover:bg-[#DCE7DF] transition-all cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4 stroke-[2.4px]" />
            </button>
          )}
          <main data-testid="social-feed-posts-column" className="flex-1 min-w-0">
            <div className="max-w-xl mx-auto w-full px-4 sm:px-6 pt-4 pb-28 md:pb-12">
              {/* Feed Heading Matching Reference Image 2 Left Screen */}
              <div className="flex items-center justify-between gap-3 mb-5">
                <div className="min-w-0">
                  <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#263746] truncate">
                    Social Feed
                  </h1>
                  <p className="text-xs sm:text-sm text-[#48565C] truncate">
                    Friends-only photos, videos and moments.
                  </p>
                </div>

                {/* Camera Shortcut Button */}
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsCreateMenuOpen((prev) => !prev)}
                    data-testid="feed-camera-shortcut-btn"
                    aria-label="Open Camera or Moments"
                    className="inline-flex h-11 w-14 items-center justify-center rounded-2xl bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] shadow-card transition active:scale-95 cursor-pointer"
                  >
                    <Camera className="h-5 w-5" />
                  </button>

                  {isCreateMenuOpen && (
                    <div
                      data-testid="feed-camera-menu"
                      className="absolute right-0 top-13 z-30 w-56 rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-2 shadow-elevated space-y-1 animate-in fade-in duration-150"
                    >
                      <button
                        type="button"
                        onClick={openCaptureMoment}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#263746] hover:bg-[#DCE7DF]/70 transition text-left cursor-pointer"
                      >
                        <Camera className="h-4 w-4 text-[#174F4B]" />
                        <span>Capture the Moment</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCreateMenuOpen(false);
                          setIsMomentsOverlayOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#263746] hover:bg-[#DCE7DF]/70 transition text-left cursor-pointer"
                      >
                        <Sparkles className="h-4 w-4 text-[#174F4B]" />
                        <span>View Circle Moments</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openCreatePost('photo')}
                        data-testid="feed-create-post-btn"
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#263746] hover:bg-[#DCE7DF]/70 transition text-left cursor-pointer"
                      >
                        <ImagePlus className="h-4 w-4 text-[#174F4B]" />
                        <span>Create Photo / Video Post</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {selectedTag && (
                <div className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-2xl p-3 mb-4 shadow-subtle flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-[#48565C]">Filtered by:</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#174F4B] text-[#FAF7F0] text-xs font-extrabold">
                      #{selectedTag}
                    </span>
                  </div>
                  <button
                    onClick={() => setSelectedTag(null)}
                    className="text-xs font-semibold text-[#174F4B] hover:underline transition cursor-pointer"
                  >
                    Clear Filter ✕
                  </button>
                </div>
              )}

              {feedError && (
                <div className="mb-4 rounded-2xl border border-[#B93844]/35 bg-[#B93844]/10 p-3.5 text-xs text-[#B93844] font-medium">
                  {feedError}
                </div>
              )}

              {loading ? (
                <div className="space-y-5">
                  {[1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] p-4 space-y-3 animate-pulse shadow-card"
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-[#DCE7DF]" />
                        <div className="space-y-1.5 flex-1">
                          <div className="h-3.5 w-36 rounded bg-[#DCE7DF]" />
                          <div className="h-3 w-24 rounded bg-[#EFE8DA]" />
                        </div>
                      </div>
                      <div className="aspect-[4/3.6] rounded-2xl bg-[#EFE8DA]" />
                      <div className="h-4 w-40 rounded bg-[#DCE7DF]" />
                    </div>
                  ))}
                </div>
              ) : subscriptionLockedCode ? (
                <div
                  data-testid="feed-subscription-preview"
                  className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl p-6 sm:p-8 text-center shadow-card"
                >
                  <div className="h-14 w-14 rounded-2xl bg-[#DCE7DF] text-[#174F4B] flex items-center justify-center mx-auto mb-4">
                    <Crown className="h-7 w-7" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCE7DF] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#174F4B] mb-3">
                    <Lock className="h-3 w-3" />
                    {subscriptionLockedCode === 'SUBSCRIPTION_EXPIRED'
                      ? 'Subscription Expired'
                      : 'GoReflexa Active Membership'}
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-[#263746]">
                    Unlock Social Feed &amp; Moments
                  </h3>
                  <p className="text-xs sm:text-sm text-[#48565C] max-w-md mx-auto mt-2 leading-relaxed">
                    Share daily habit photos, videos, filtered Moments, likes, comments, and accountability updates with your accepted friends.
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <Link
                      href={`/payment?reason=${
                        subscriptionLockedCode === 'SUBSCRIPTION_EXPIRED' ? 'expired' : 'feed'
                      }&next=/feed`}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] text-xs sm:text-sm font-bold rounded-full transition"
                    >
                      <span>Continue to Checkout</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#E3DDD0] bg-[#F5F0E6] hover:bg-[#DCE7DF]/60 text-[#263746] text-xs sm:text-sm font-semibold rounded-full transition"
                    >
                      Back to Home
                    </Link>
                  </div>
                </div>
              ) : posts.length === 0 ? (
                <div className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl p-6 sm:p-8 text-center shadow-card">
                  <div className="h-14 w-14 rounded-full bg-[#DCE7DF] text-[#174F4B] flex items-center justify-center mx-auto mb-3">
                    <Sparkles className="h-7 w-7" />
                  </div>
                  <h3 className="text-base font-extrabold text-[#263746]">
                    {selectedTag ? `No Posts Tagged #${selectedTag}` : 'Your Friends Feed'}
                  </h3>
                  <p className="text-xs text-[#48565C] max-w-sm mx-auto mt-1 mb-5">
                    {selectedTag
                      ? 'There are no visible posts with this hashtag yet.'
                      : 'Share a photo or video with your accepted friends right here.'}
                  </p>
                  <div className="flex justify-center space-x-3">
                    {selectedTag ? (
                      <button
                        onClick={() => setSelectedTag(null)}
                        className="px-4 py-2 bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] text-xs font-bold rounded-full cursor-pointer"
                      >
                        Clear Filter
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCreatePost('photo')}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] text-xs font-bold rounded-full transition cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Create Post</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {posts.map((post, idx) => (
                    <div
                      key={post._id}
                      style={
                        idx >= 2
                          ? { contentVisibility: 'auto', containIntrinsicSize: '540px' }
                          : undefined
                      }
                    >
                      <PostCard
                        post={post}
                        prioritizeMedia={idx < 2}
                        onPostDeleted={handlePostDeleted}
                        onPostUpdated={handlePostUpdated}
                        onEditPost={handleEditPost}
                        onOpenComments={handleOpenComments}
                        onOpenShare={handleOpenShare}
                        onSelectHashtag={handleSelectTag}
                      />
                    </div>
                  ))}

                  {/* Infinite Scroll Intersection Sentinel */}
                  {hasMore && (
                    <div
                      ref={loadMoreSentinelRef}
                      data-testid="feed-infinite-sentinel"
                      className="py-5 flex items-center justify-center"
                    >
                      {loadingMore ? (
                        <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#48565C]">
                          <Loader2 className="h-4 w-4 animate-spin text-[#174F4B]" />
                          <span>Loading more posts...</span>
                        </span>
                      ) : (
                        <button
                          onClick={loadMoreFeed}
                          className="px-5 py-2.5 bg-[#FAF7F0] border border-[#E3DDD0] rounded-full text-xs font-bold text-[#174F4B] hover:bg-[#DCE7DF]/60 transition shadow-subtle cursor-pointer"
                        >
                          Load More Posts
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </main>
        </div>
      </div>

      {!isMomentsOverlayOpen && <MobileBottomNav />}

      {isMomentsOverlayOpen && (
        <MomentsExperience
          showBlurredBackdrop
          viewedMomentIds={viewedMomentIds}
          onClose={() => setIsMomentsOverlayOpen(false)}
          onOpenCaptureMoment={openCaptureMoment}
          onOpenMyMomentsProfile={() => {
            setIsMomentsOverlayOpen(false);
            setIsMyMomentsOpen(true);
          }}
          onOpenMomentViewer={(group, orderedGroups) => {
            setAllMomentGroups(orderedGroups);
            setInitialMomentId(null);
            setActiveMomentGroup(group);
            setIsMomentViewerOpen(true);
          }}
        />
      )}

      <CaptureMomentModal
        isOpen={isCaptureMomentOpen}
        onClose={() => setIsCaptureMomentOpen(false)}
        onMomentCreated={() => {
          setIsMomentsOverlayOpen(false);
        }}
        onOpenMyMomentsProfile={() => {
          setIsMomentsOverlayOpen(false);
          setIsMyMomentsOpen(true);
        }}
      />

      <MyMomentsModal
        isOpen={isMyMomentsOpen}
        onClose={() => setIsMyMomentsOpen(false)}
        onOpenCaptureMoment={openCaptureMoment}
        onOpenMomentViewer={(ownGroup, storyId) => {
          setAllMomentGroups([ownGroup]);
          setInitialMomentId(storyId);
          setActiveMomentGroup(ownGroup);
          setIsMomentViewerOpen(true);
        }}
      />

      <MomentViewerModal
        isOpen={isMomentViewerOpen}
        onClose={() => {
          setIsMomentViewerOpen(false);
          setActiveMomentGroup(null);
          setInitialMomentId(null);
        }}
        momentGroup={activeMomentGroup}
        allGroups={allMomentGroups}
        initialStoryId={initialMomentId}
        onSwitchGroup={(nextGroup) => {
          setInitialMomentId(null);
          setActiveMomentGroup(nextGroup);
        }}
        onMomentViewed={handleMomentViewed}
        onMomentDeleted={() => {
          window.dispatchEvent(new Event('goreflexa_moment_updated'));
        }}
      />

      <CreatePostModal
        isOpen={isCreatePostOpen}
        onClose={() => setIsCreatePostOpen(false)}
        initialPostType={createPostInitialType}
        onPostCreated={(newPost) => {
          if (newPost.status === 'scheduled') {
            return;
          }
          setPosts((prev) => {
            const next = [newPost, ...prev];
            if (currentUserId) {
              writeFeedCache({
                userId: currentUserId,
                tagKey: selectedTag || 'all',
                posts: next,
                nextCursor,
                hasMore,
                scrollY: scrollYRef.current,
                cachedAt: Date.now(),
              });
            }
            return next;
          });
        }}
      />

      <EditPostModal
        isOpen={!!selectedPostForEdit}
        onClose={() => setSelectedPostForEdit(null)}
        post={selectedPostForEdit}
        onPostUpdated={handlePostUpdated}
      />

      <CommentDrawer
        isOpen={!!selectedPostForComments}
        onClose={() => setSelectedPostForComments(null)}
        postId={selectedPostForComments?._id || ''}
      />

      <ShareModal
        isOpen={!!selectedPostForShare}
        onClose={() => setSelectedPostForShare(null)}
        post={selectedPostForShare}
      />
    </div>
  );
}
