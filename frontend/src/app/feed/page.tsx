'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import { MobileBottomNav } from '../../components/MobileBottomNav';
import { StoryTray } from '../../components/stories/StoryTray';
import { StoryViewerModal } from '../../components/stories/StoryViewerModal';
import { CreateStoryModal } from '../../components/stories/CreateStoryModal';
import { PostCard } from '../../components/social/PostCard';
import { CreatePostModal, CreatePostType } from '../../components/social/CreatePostModal';
import { EditPostModal } from '../../components/social/EditPostModal';
import { CommentDrawer } from '../../components/social/CommentDrawer';
import { ShareModal } from '../../components/social/ShareModal';
import { socialService, Post, FeedNoteItem } from '../../services/socialService';
import { StoryGroup } from '../../services/storyService';
import { getDefaultAvatar, getMediaUrl } from '../../utils/media';
import { Plus, Sparkles, StickyNote, Edit3 } from 'lucide-react';
import LoadingScreen from '../../components/LoadingScreen';

export default function FeedPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [notes, setNotes] = useState<FeedNoteItem[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Modals & Drawers (Create Post is available directly on Social Feed)
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [createPostInitialType, setCreatePostInitialType] = useState<CreatePostType>('photo');
  const [selectedPostForEdit, setSelectedPostForEdit] = useState<Post | null>(null);
  const [isCreateStoryOpen, setIsCreateStoryOpen] = useState(false);
  const [activeStoryGroup, setActiveStoryGroup] = useState<StoryGroup | null>(null);
  const [isStoryViewerOpen, setIsStoryViewerOpen] = useState(false);
  const [selectedPostForComments, setSelectedPostForComments] = useState<Post | null>(null);
  const [selectedPostForShare, setSelectedPostForShare] = useState<Post | null>(null);

  const openCreatePost = (type: CreatePostType = 'photo') => {
    setCreatePostInitialType(type);
    setIsCreatePostOpen(true);
  };

  const loadNotes = useCallback(async () => {
    try {
      setLoadingNotes(true);
      const res = await socialService.getNotes();
      if (res.success && res.data?.notes) {
        setNotes(res.data.notes);
      }
    } catch {
      // Non-fatal
    } finally {
      setLoadingNotes(false);
    }
  }, []);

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
      loadNotes();
    }
  }, [isAuthenticated, selectedTag, loadFeed, loadNotes]);

  const currentUserId = (user as any)?._id || user?.id || '';
  const myNote = notes.find((n) => n.user?._id === currentUserId) || null;
  const friendNotes = notes.filter((n) => n.user?._id !== currentUserId);

  const handlePostUpdated = (updated: Post) => {
    setPosts((prev) => prev.map((p) => (p._id === updated._id ? { ...p, ...updated } : p)));
  };

  const handlePostDeleted = (postId: string) => {
    setPosts((prev) => prev.filter((p) => p._id !== postId));
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col font-sans transition-colors duration-150">
      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-3 md:p-6 max-w-2xl mx-auto w-full pb-24 md:pb-12">
          {/* Social Feed Header & Direct Create Post Entry Point */}
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold font-serif text-white truncate">
                Social Feed
              </h1>
              <p className="text-xs text-[#8A8D93]">
                Friends-only updates, notes, photos, and videos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCreatePost('photo')}
              data-testid="feed-create-post-btn"
              className="inline-flex items-center gap-1.5 rounded-xl sm:rounded-2xl bg-[#A63D46] hover:bg-[#8F333B] px-4 py-2.5 text-xs sm:text-sm font-bold text-white transition active:scale-95 shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create Post</span>
            </button>
          </div>

          {/* Friends-Only Notes Section (Add Note opens Create Post -> Note tab; no standalone note input) */}
          <section
            data-testid="feed-notes-section"
            aria-label="Friends Notes"
            className="mb-4 rounded-2xl border border-[#2C2D31] bg-[#141416] p-3.5 sm:p-4"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <StickyNote className="h-4 w-4 text-[#A63D46] shrink-0" />
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-white truncate">
                  Notes
                </h2>
                <span className="text-[11px] text-[#8A8D93] shrink-0">
                  Friends only · 24h
                </span>
              </div>
              <button
                type="button"
                onClick={() => openCreatePost('note')}
                data-testid="feed-add-note-btn"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] hover:border-[#A63D46] hover:text-white px-3 py-1.5 text-xs font-bold text-white transition shrink-0 cursor-pointer"
              >
                {myNote ? (
                  <>
                    <Edit3 className="h-3.5 w-3.5 text-[#A63D46]" />
                    <span>Edit Note</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5 text-[#A63D46]" />
                    <span>Add Note</span>
                  </>
                )}
              </button>
            </div>

            {loadingNotes && notes.length === 0 ? (
              <p className="text-xs text-[#8A8D93]">Loading friends&apos; notes...</p>
            ) : !myNote && friendNotes.length === 0 ? (
              <div className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3.5 py-3 flex items-center justify-between gap-3">
                <p className="text-xs text-[#8A8D93]">
                  No active notes yet. Use Add Note or Create Post → Note to share a 24-hour note with accepted friends.
                </p>
              </div>
            ) : (
              <div className="flex items-stretch gap-3 overflow-x-auto pb-1">
                {myNote && (
                  <button
                    type="button"
                    onClick={() => openCreatePost('note')}
                    data-testid="feed-my-note-card"
                    className="min-w-[180px] max-w-[230px] shrink-0 text-left rounded-2xl border border-[#A63D46]/60 bg-[#0B0B0C] p-3 hover:border-[#A63D46] transition cursor-pointer flex flex-col justify-between gap-2"
                  >
                    <p className="text-xs text-white leading-relaxed break-words">
                      {myNote.mood ? `${myNote.mood} ` : ''}
                      {myNote.text}
                    </p>
                    <div className="flex items-center gap-2 pt-1 border-t border-[#2C2D31]">
                      <img
                        src={
                          myNote.user?.avatar
                            ? getMediaUrl(myNote.user.avatar)
                            : getDefaultAvatar(myNote.user?.name || user?.name || 'You')
                        }
                        alt={myNote.user?.name || 'Your Note'}
                        className="h-5 w-5 rounded-full object-cover border border-[#2C2D31] shrink-0"
                      />
                      <span className="text-[11px] font-bold text-[#E5A3A9] truncate">
                        Your Note
                      </span>
                    </div>
                  </button>
                )}

                {friendNotes.map((note) => (
                  <div
                    key={note._id}
                    data-testid="feed-friend-note-card"
                    className="min-w-[180px] max-w-[230px] shrink-0 rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] p-3 flex flex-col justify-between gap-2"
                  >
                    <p className="text-xs text-white leading-relaxed break-words">
                      {note.mood ? `${note.mood} ` : ''}
                      {note.text}
                    </p>
                    <div className="flex items-center gap-2 pt-1 border-t border-[#2C2D31]">
                      <img
                        src={
                          note.user?.avatar
                            ? getMediaUrl(note.user.avatar)
                            : getDefaultAvatar(note.user?.name || 'Friend')
                        }
                        alt={note.user?.name || 'Friend'}
                        className="h-5 w-5 rounded-full object-cover border border-[#2C2D31] shrink-0"
                      />
                      <span className="text-[11px] font-semibold text-[#A5A8AE] truncate">
                        {note.user?.name || `@${note.user?.username}`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Stories Tray */}
          <StoryTray
            onOpenCreateStory={() => setIsCreateStoryOpen(true)}
            onOpenStoryViewer={(group) => {
              setActiveStoryGroup(group);
              setIsStoryViewerOpen(true);
            }}
          />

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

          {/* Feed Content List */}
          {loading ? (
            <LoadingScreen fullScreen={false} message="Loading feed updates..." />
          ) : posts.length === 0 ? (
            <div className="bg-[#141416] border border-[#2C2D31] rounded-3xl p-8 text-center shadow-card">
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
        </main>
      </div>

      <MobileBottomNav />

      {/* Story Modals */}
      <CreateStoryModal
        isOpen={isCreateStoryOpen}
        onClose={() => setIsCreateStoryOpen(false)}
        onStoryCreated={() => {}}
      />

      <StoryViewerModal
        isOpen={isStoryViewerOpen}
        onClose={() => {
          setIsStoryViewerOpen(false);
          setActiveStoryGroup(null);
        }}
        storyGroup={activeStoryGroup}
      />

      {/* Create Post Modal (Photo | Video | Note) */}
      <CreatePostModal
        isOpen={isCreatePostOpen}
        onClose={() => setIsCreatePostOpen(false)}
        initialPostType={createPostInitialType}
        existingNote={myNote}
        onPostCreated={(newPost) => {
          setPosts((prev) => [newPost, ...prev]);
        }}
        onNoteSaved={() => {
          loadNotes();
        }}
        onNoteDeleted={(deletedId) => {
          setNotes((prev) => prev.filter((n) => n._id !== deletedId));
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
