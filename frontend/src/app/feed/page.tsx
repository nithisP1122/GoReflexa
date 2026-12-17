'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import { MobileBottomNav } from '../../components/MobileBottomNav';
import { MomentsPanel } from '../../components/moments/MomentsPanel';
import { PostCard } from '../../components/social/PostCard';
import type { CreatePostType } from '../../components/social/CreatePostModal';
import { socialService, Post } from '../../services/socialService';
import { StoryGroup } from '../../services/storyService';
import { Plus, Sparkles } from 'lucide-react';
import LoadingScreen from '../../components/LoadingScreen';

const MomentViewerModal = dynamic(
  () => import('../../components/moments/MomentViewerModal').then((m) => m.MomentViewerModal),
  { ssr: false }
);
const CaptureMomentModal = dynamic(
  () => import('../../components/moments/CaptureMomentModal').then((m) => m.CaptureMomentModal),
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

export default function FeedPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Modals & Drawers
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [createPostInitialType, setCreatePostInitialType] = useState<CreatePostType>('photo');
  const [selectedPostForEdit, setSelectedPostForEdit] = useState<Post | null>(null);

  // Moments state (Left-side vertical Moments panel & full-view viewer)
  const [isCaptureMomentOpen, setIsCaptureMomentOpen] = useState(false);
  const [activeMomentGroup, setActiveMomentGroup] = useState<StoryGroup | null>(null);
  const [allMomentGroups, setAllMomentGroups] = useState<StoryGroup[]>([]);
  const [isMomentViewerOpen, setIsMomentViewerOpen] = useState(false);
  const [viewedMomentIds, setViewedMomentIds] = useState<Set<string>>(new Set());

  const [selectedPostForComments, setSelectedPostForComments] = useState<Post | null>(null);
  const [selectedPostForShare, setSelectedPostForShare] = useState<Post | null>(null);

  const openCreatePost = (type: CreatePostType = 'photo') => {
    setCreatePostInitialType(type);
    setIsCreatePostOpen(true);
  };

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadFeed = useCallback(
    async (pageNum = 1, tag = selectedTag) => {
      try {
        if (pageNum === 1) {
          setLoading(true);
          setFeedError(null);
        } else {
          setLoadingMore(true);
        }

        const res = await socialService.getFeed(pageNum, 10, 'friends', tag || undefined);
        if (res.success && res.data) {
          if (pageNum === 1) {
            setPosts(res.data.posts || []);
          } else {
            setPosts((prev) => [...prev, ...(res.data.posts || [])]);
          }
          setHasMore(pageNum < (res.data.pagination?.totalPages || 1));
          setPage(pageNum);
        }
      } catch (err: any) {
        setFeedError(err.response?.data?.message || 'Unable to load social feed right now.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [selectedTag]
  );

  useEffect(() => {
    if (isAuthenticated) {
      loadFeed(1, selectedTag);
    }
  }, [isAuthenticated, selectedTag, loadFeed]);

  const handlePostUpdated = (updated: Post) => {
    setPosts((prev) => prev.map((p) => (p._id === updated._id ? { ...p, ...updated } : p)));
  };

  const handlePostDeleted = (postId: string) => {
    setPosts((prev) => prev.filter((p) => p._id !== postId));
  };

  const handleMomentViewed = useCallback((momentId: string) => {
    setViewedMomentIds((prev) => {
      if (prev.has(momentId)) return prev;
      const next = new Set(prev);
      next.add(momentId);
      return next;
    });
  }, []);

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col font-sans transition-colors duration-150">
      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1 min-w-0">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        {/* Two-Column Social Feed Layout: Left Vertical Moments Rail + Right Main Posts Feed */}
        <div
          data-testid="social-feed-two-column"
          className="flex flex-1 min-w-0 items-start"
        >
          {/* LEFT COLUMN: Dedicated Independently Scrollable Vertical Moments Panel */}
          <MomentsPanel
            viewedMomentIds={viewedMomentIds}
            onOpenCaptureMoment={() => setIsCaptureMomentOpen(true)}
            onOpenMomentViewer={(group, orderedGroups) => {
              setAllMomentGroups(orderedGroups);
              setActiveMomentGroup(group);
              setIsMomentViewerOpen(true);
            }}
          />

          {/* RIGHT COLUMN: Independently Scrollable Main Social Feed Posts */}
          <main
            data-testid="social-feed-posts-column"
            className="flex-1 min-w-0 h-[calc(100dvh-4rem-4rem)] md:h-[calc(100vh-4rem)] overflow-y-auto overscroll-contain scroll-smooth"
          >
            <div className="max-w-2xl mx-auto w-full px-3 sm:px-5 md:px-6 py-4 md:py-6 pb-20 md:pb-12">
              {/* Social Feed Header & Direct Create Post Entry Point */}
              <div className="flex items-center justify-between gap-3 mb-5">
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-2xl font-extrabold font-serif text-white truncate">
                    Social Feed
                  </h1>
                  <p className="text-[11px] sm:text-xs text-[#8A8D93] truncate">
                    Friends-only photos, videos, and permanent notes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openCreatePost('photo')}
                  data-testid="feed-create-post-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl sm:rounded-2xl bg-[#A63D46] hover:bg-[#8F333B] px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-white transition active:scale-95 shrink-0 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden xs:inline sm:inline">Create Post</span>
                </button>
              </div>

              {/* Active Hashtag Filter Banner */}
              {selectedTag && (
                <div className="bg-[#141416] border border-[#2C2D31] rounded-2xl p-3 mb-4 shadow-xs flex items-center justify-between transition-colors">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-[#8A8D93]">Filtered by:</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#A63D46] text-white text-xs font-extrabold">
                      #{selectedTag}
                    </span>
                  </div>
                  <button
                    onClick={() => setSelectedTag(null)}
                    className="text-xs font-semibold text-[#C77D84] hover:text-white transition cursor-pointer"
                  >
                    Clear Filter ✕
                  </button>
                </div>
              )}

              {feedError && (
                <div className="mb-4 rounded-2xl border border-[#A63D46]/40 bg-[#A63D46]/10 p-3.5 text-xs text-[#E5A3A9]">
                  {feedError}
                </div>
              )}

              {/* Regular User Posts List (Right Side Only) */}
              {loading ? (
                <LoadingScreen fullScreen={false} message="Loading feed updates..." />
              ) : posts.length === 0 ? (
                <div className="bg-[#141416] border border-[#2C2D31] rounded-3xl p-6 sm:p-8 text-center shadow-card">
                  <div className="h-14 w-14 rounded-full bg-[#1A1A1D] text-[#A63D46] flex items-center justify-center mx-auto mb-3 border border-[#2C2D31]">
                    <Sparkles className="h-7 w-7 text-[#A63D46]" />
                  </div>

                  <h3 className="text-base font-extrabold text-white">
                    {selectedTag ? `No Posts Tagged #${selectedTag}` : 'Your Friends Feed'}
                  </h3>

                  <p className="text-xs text-[#8A8D93] max-w-sm mx-auto mt-1 mb-5">
                    {selectedTag
                      ? 'There are no visible posts with this hashtag yet.'
                      : 'Share a photo or video with your accepted friends right here.'}
                  </p>

                  <div className="flex justify-center space-x-3">
                    {selectedTag ? (
                      <button
                        onClick={() => setSelectedTag(null)}
                        className="px-4 py-2 bg-[#A63D46] hover:bg-[#B64B54] text-white text-xs font-bold rounded-xl cursor-pointer"
                      >
                        Clear Filter
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCreatePost('photo')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#A63D46] hover:bg-[#8F333B] text-white text-xs font-bold rounded-xl transition cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Create Post</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {posts.map((post) => (
                    <PostCard
                      key={post._id}
                      post={post}
                      onPostDeleted={handlePostDeleted}
                      onEditPost={(p) => setSelectedPostForEdit(p)}
                      onOpenComments={(p) => setSelectedPostForComments(p)}
                      onOpenShare={(p) => setSelectedPostForShare(p)}
                      onSelectHashtag={(tag) => setSelectedTag(tag)}
                    />
                  ))}

                  {hasMore && (
                    <div className="text-center pt-2">
                      <button
                        onClick={() => loadFeed(page + 1)}
                        disabled={loadingMore}
                        className="px-5 py-2.5 bg-[#141416] border border-[#2C2D31] rounded-2xl text-xs font-bold text-[#C77D84] hover:bg-[#1A1A1D] transition shadow-xs cursor-pointer"
                      >
                        {loadingMore ? 'Loading more posts...' : 'Load More Posts'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </main>
        </div>
      </div>

      <MobileBottomNav />

      {/* Instant Camera Capture Modal (Capture the moment) */}
      <CaptureMomentModal
        isOpen={isCaptureMomentOpen}
        onClose={() => setIsCaptureMomentOpen(false)}
        onMomentCreated={() => {}}
      />

      {/* Full-View Moments Viewer Modal (with Swipe & Seen/Unseen Sync) */}
      <MomentViewerModal
        isOpen={isMomentViewerOpen}
        onClose={() => {
          setIsMomentViewerOpen(false);
          setActiveMomentGroup(null);
        }}
        momentGroup={activeMomentGroup}
        allGroups={allMomentGroups}
        onSwitchGroup={(nextGroup) => setActiveMomentGroup(nextGroup)}
        onMomentViewed={handleMomentViewed}
        onMomentDeleted={() => {
          window.dispatchEvent(new Event('goreflexa_moment_updated'));
        }}
      />

      {/* Create Post Modal (Photo | Video | Note) */}
      <CreatePostModal
        isOpen={isCreatePostOpen}
        onClose={() => setIsCreatePostOpen(false)}
        initialPostType={createPostInitialType}
        onPostCreated={(newPost) => {
          setPosts((prev) => [newPost, ...prev]);
        }}
      />

      {/* Edit Post Modal */}
      <EditPostModal
        isOpen={!!selectedPostForEdit}
        onClose={() => setSelectedPostForEdit(null)}
        post={selectedPostForEdit}
        onPostUpdated={handlePostUpdated}
      />

      {/* Comment Drawer */}
      <CommentDrawer
        isOpen={!!selectedPostForComments}
        onClose={() => setSelectedPostForComments(null)}
        postId={selectedPostForComments?._id || ''}
      />

      {/* Share Modal */}
      <ShareModal
        isOpen={!!selectedPostForShare}
        onClose={() => setSelectedPostForShare(null)}
        post={selectedPostForShare}
      />
    </div>
  );
}
