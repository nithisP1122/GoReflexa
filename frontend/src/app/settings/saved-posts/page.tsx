'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import { Navbar } from '../../../components/Navbar';
import { Sidebar } from '../../../components/Sidebar';
import { PostCard } from '../../../components/social/PostCard';
import { CommentDrawer } from '../../../components/social/CommentDrawer';
import { ShareModal } from '../../../components/social/ShareModal';
import { EditPostModal } from '../../../components/social/EditPostModal';
import { socialService, Post } from '../../../services/socialService';
import {
  Bookmark,
  ArrowLeft,
  Sparkles,
  RefreshCw,
  Compass,
  AlertCircle,
} from 'lucide-react';

export default function SavedPostsPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [selectedPostForComments, setSelectedPostForComments] = useState<Post | null>(null);
  const [selectedPostForShare, setSelectedPostForShare] = useState<Post | null>(null);
  const [editingPost, setEditingPost] = useState<Post | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadSavedPosts = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await socialService.getSavedPosts();
      if (res.success && res.data) {
        // Ensure posts have isSaved flag set to true
        const savedList = (res.data.posts || []).map((p: Post) => ({
          ...p,
          isSaved: true,
        }));
        setPosts(savedList);
      } else {
        setPosts([]);
      }
    } catch (err: any) {
      console.error('Failed to load saved posts:', err);
      setError(err?.response?.data?.message || 'Could not load your saved posts. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadSavedPosts();
    }
  }, [isAuthenticated]);

  const handlePostDeleted = (deletedPostId: string) => {
    setPosts((prev) => prev.filter((p) => p._id !== deletedPostId));
  };

  const handlePostUpdated = (updatedPost: Post) => {
    setPosts((prev) => prev.map((p) => (p._id === updatedPost._id ? updatedPost : p)));
    setEditingPost(null);
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-white selection:bg-[#174F4B] selection:text-white flex flex-col font-sans text-white transition-colors">
      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-3.5 sm:p-5 md:p-8 pb-24 md:pb-12 max-w-4xl mx-auto w-full space-y-5">
          {/* Top Breadcrumb & Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3DDD0] pb-4">
            <div className="flex items-center space-x-3">
              <Link
                href="/settings"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] text-[#263746] hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] transition"
                title="Back to Settings"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div className="flex items-center space-x-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#174F4B] border border-[#E3DDD0]">
                  <Bookmark className="h-5 w-5 fill-[#174F4B] dark:fill-[#174F4B]" />
                </div>
                <div>
                  <h1 className="text-lg sm:text-xl font-bold font-serif text-[#263746] flex items-center gap-2">
                    <span>Saved Posts</span>
                    {!loading && (
                      <span className="text-xs px-2 py-0.5 rounded-full font-sans font-semibold bg-[#FAF7F0] dark:bg-[#DCE7DF]/55 text-[#174F4B]">
                        {posts.length}
                      </span>
                    )}
                  </h1>
                  <p className="text-xs text-[#48565C]">
                    Your private collection of bookmarked community posts and habit proofs.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={loadSavedPosts}
                disabled={loading}
                className="flex items-center space-x-1.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3.5 py-2 text-xs font-semibold text-[#263746] hover:bg-[#F5F0E6] dark:hover:bg-[#FAF7F0] transition shadow-xs disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[#174F4B] ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <Link
                href="/feed"
                className="flex items-center space-x-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-3.5 py-2 text-xs font-bold text-white shadow-card transition"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Feed</span>
              </Link>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 p-4 flex items-center gap-3 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Posts List or Loading or Empty State */}
          {loading ? (
            <div className="space-y-4 max-w-xl mx-auto">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 shadow-xs animate-pulse space-y-4"
                >
                  <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 rounded-full bg-[#FAF7F0] dark:bg-[#FAF7F0]" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-28 bg-[#FAF7F0] dark:bg-[#FAF7F0] rounded-md" />
                      <div className="h-2.5 w-16 bg-[#FAF7F0] dark:bg-[#FAF7F0] rounded-md" />
                    </div>
                  </div>
                  <div className="h-48 w-full rounded-2xl bg-[#FAF7F0] dark:bg-[#FAF7F0]" />
                  <div className="space-y-2">
                    <div className="h-3 w-3/4 bg-[#FAF7F0] dark:bg-[#FAF7F0] rounded-md" />
                    <div className="h-3 w-1/2 bg-[#FAF7F0] dark:bg-[#FAF7F0] rounded-md" />
                  </div>
                </div>
              ))}
            </div>
          ) : posts.length > 0 ? (
            <div className="space-y-4 max-w-xl mx-auto">
              {posts.map((post) => (
                <PostCard
                  key={post._id}
                  post={post}
                  onPostDeleted={handlePostDeleted}
                  onEditPost={(p) => setEditingPost(p)}
                  onOpenComments={(p) => setSelectedPostForComments(p)}
                  onOpenShare={(p) => setSelectedPostForShare(p)}
                />
              ))}
            </div>
          ) : (
            /* Clean Empty State */
            <div className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-8 sm:p-12 text-center max-w-xl mx-auto shadow-xs space-y-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#174F4B] mx-auto border border-[#E3DDD0]">
                <Bookmark className="h-8 w-8" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base sm:text-lg font-bold font-serif text-[#263746]">
                  No saved posts yet
                </h3>
                <p className="text-xs sm:text-sm text-[#48565C] max-w-md mx-auto leading-relaxed">
                  When you tap the bookmark icon on any post in the community feed, it will be saved here for your private reference and daily inspiration.
                </p>
              </div>

              <div className="pt-2">
                <Link
                  href="/feed"
                  className="inline-flex items-center space-x-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-card transition active:scale-98"
                >
                  <Sparkles className="h-4 w-4 text-[#174F4B]" />
                  <span>Explore Community Feed</span>
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Comment Drawer Modal */}
      <CommentDrawer
        isOpen={!!selectedPostForComments}
        onClose={() => setSelectedPostForComments(null)}
        postId={selectedPostForComments?._id || ''}
        onCommentAdded={() => {
          if (selectedPostForComments) {
            setPosts((prev) =>
              prev.map((p) =>
                p._id === selectedPostForComments._id
                  ? { ...p, commentsCount: (p.commentsCount || 0) + 1 }
                  : p
              )
            );
          }
        }}
      />

      {/* Share Modal */}
      <ShareModal
        isOpen={!!selectedPostForShare}
        onClose={() => setSelectedPostForShare(null)}
        post={selectedPostForShare}
      />

      {/* Edit Post Modal */}
      <EditPostModal
        isOpen={!!editingPost}
        onClose={() => setEditingPost(null)}
        post={editingPost}
        onPostUpdated={handlePostUpdated}
      />
    </div>
  );
}
