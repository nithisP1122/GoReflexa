'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import { getMediaUrl } from '../../utils/media';
import {
  ShieldAlert,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Trash2,
  Lock,
  Eye,
  FileText,
  UserX,
  MessageSquare,
  Image as ImageIcon,
  Check,
} from 'lucide-react';

export default function ModerationPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'reports' | 'all_posts'>('reports');

  // Reports state
  const [reports, setReports] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'resolved' | 'dismissed'>('pending');
  const [loadingReports, setLoadingReports] = useState(true);

  // All posts state
  const [posts, setPosts] = useState<any[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  // Action modal
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [resolutionAction, setResolutionAction] = useState<'dismiss' | 'delete_content' | 'suspend_user'>('dismiss');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadReports = async () => {
    try {
      setLoadingReports(true);
      const res = await adminService.getModerationReports({
        status: statusFilter === 'all' ? undefined : statusFilter,
      });
      if (res.success && res.data) {
        setReports(res.data.reports || []);
      }
    } catch (err) {
      console.error('Failed to load moderation reports:', err);
    } finally {
      setLoadingReports(false);
    }
  };

  const loadPosts = async () => {
    try {
      setLoadingPosts(true);
      const res = await adminService.getModerationPosts({ page: 1, limit: 30 });
      if (res.success && res.data) {
        setPosts(res.data.posts || []);
      }
    } catch (err) {
      console.error('Failed to load posts for moderation:', err);
    } finally {
      setLoadingPosts(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      if (activeTab === 'reports') {
        loadReports();
      } else {
        loadPosts();
      }
    }
  }, [isAuthenticated, activeTab, statusFilter]);

  const handleResolveReport = async () => {
    if (!selectedReport) return;
    try {
      setIsSubmitting(true);
      await adminService.resolveContentReport(selectedReport._id, {
        action: resolutionAction,
        resolutionNotes,
      });
      setSelectedReport(null);
      setResolutionNotes('');
      loadReports();
    } catch (err) {
      console.error('Failed to resolve report:', err);
      alert('Failed to resolve report. Check console for details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!confirm('Are you sure you want to delete this post? This cannot be undone.')) return;
    try {
      await adminService.deleteModeratedPost(postId);
      setPosts((prev) => prev.filter((p) => p._id !== postId));
    } catch (err) {
      console.error('Failed to delete post:', err);
      alert('Failed to delete post.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] dark:bg-[#0B0B0C] text-[#FFFFFF] dark:text-[#FFFFFF] flex flex-col font-sans">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8 max-w-7xl mx-auto w-full space-y-6">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#2C2D31] dark:border-[#2C2D31] pb-5">
            <div>
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-[#A63D46] text-white dark:bg-[#8A8D93] dark:text-[#0B0B0C]">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <h1 className="text-2xl font-bold font-serif text-[#FFFFFF] dark:text-[#FFFFFF]">
                  Content Moderation & Reports
                </h1>
              </div>
              <p className="text-xs md:text-sm text-[#8A8D93] dark:text-[#8A8D93] mt-1">
                Review flagged posts, comments, communities, and safety reports.
              </p>
            </div>

            {/* View tabs */}
            <div className="flex items-center space-x-2 bg-[#141416] dark:bg-[#141416] p-1 rounded-2xl border border-[#2C2D31] dark:border-[#2C2D31]">
              <button
                onClick={() => setActiveTab('reports')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                  activeTab === 'reports'
                    ? 'bg-[#A63D46] dark:bg-[#8A8D93] text-white dark:text-[#0B0B0C]'
                    : 'text-[#8A8D93] dark:text-[#8A8D93] hover:text-[#FFFFFF]'
                }`}
              >
                Flagged Reports
              </button>
              <button
                onClick={() => setActiveTab('all_posts')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                  activeTab === 'all_posts'
                    ? 'bg-[#A63D46] dark:bg-[#8A8D93] text-white dark:text-[#0B0B0C]'
                    : 'text-[#8A8D93] dark:text-[#8A8D93] hover:text-[#FFFFFF]'
                }`}
              >
                All Social Posts
              </button>
            </div>
          </div>

          {/* Privacy Guarantee Banner */}
          <div className="rounded-2xl border border-[#2C2D31] dark:border-[#2C2D31] bg-[#1A1A1D] dark:bg-[#141416] p-4 flex items-center space-x-3 text-xs text-[#A63D46] dark:text-[#FFFFFF]">
            <Lock className="w-4 h-4 text-[#A63D46] dark:text-[#8A8D93] flex-shrink-0" />
            <p>
              <strong>Strict Privacy Partitioning:</strong> User personal journals and private data are
              strictly confidential, encrypted, and isolated from administrative moderation endpoints.
            </p>
          </div>

          {activeTab === 'reports' ? (
            <div className="space-y-4">
              {/* Status Filter */}
              <div className="flex items-center space-x-2 overflow-x-auto pb-1">
                {(['pending', 'resolved', 'dismissed', 'all'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition ${
                      statusFilter === st
                        ? 'bg-[#A63D46] dark:bg-[#8A8D93] text-white dark:text-[#0B0B0C]'
                        : 'bg-[#141416] dark:bg-[#141416] border border-[#2C2D31] dark:border-[#2C2D31] text-[#8A8D93] dark:text-[#8A8D93]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {loadingReports ? (
                <div className="py-16 text-center">
                  <div className="w-8 h-8 mx-auto border-3 border-[#A63D46] dark:border-[#8A8D93] border-t-transparent rounded-full animate-spin" />
                </div>
              ) : reports.length === 0 ? (
                <div className="rounded-3xl border border-[#2C2D31] dark:border-[#2C2D31] bg-[#141416] dark:bg-[#141416] p-12 text-center text-[#8A8D93] dark:text-[#8A8D93]">
                  <CheckCircle2 className="w-12 h-12 mx-auto text-[#A63D46] dark:text-[#8A8D93] mb-3 opacity-60" />
                  <h3 className="text-base font-bold text-[#FFFFFF] dark:text-[#FFFFFF]">No {statusFilter} reports</h3>
                  <p className="text-xs mt-1">There are no flagged items needing attention right now.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {reports.map((report) => (
                    <div
                      key={report._id}
                      className="bg-[#141416] dark:bg-[#141416] rounded-3xl border border-[#2C2D31] dark:border-[#2C2D31] p-5 space-y-3 shadow-xs"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#141416] dark:bg-[#141416] text-[#A63D46] dark:text-[#8A8D93] border border-[#2C2D31] dark:border-[#2C2D31]">
                            {report.targetType}
                          </span>
                          <span
                            className={`ml-2 inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              report.status === 'pending'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                : report.status === 'resolved'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300'
                            }`}
                          >
                            {report.status}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#8A8D93] dark:text-[#8A8D93]">
                          {new Date(report.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <div className="bg-[#141416] dark:bg-[#141416] rounded-2xl p-3 border border-[#2C2D31] dark:border-[#2C2D31] text-xs">
                        <p className="font-bold text-[#A63D46] dark:text-[#8A8D93]">Reason: {report.reason}</p>
                        {report.details && (
                          <p className="text-[#8A8D93] dark:text-[#8A8D93] mt-1 italic">&ldquo;{report.details}&rdquo;</p>
                        )}
                        <p className="text-[10px] text-[#8A8D93] dark:text-[#8A8D93] mt-2">
                          Reported by: <span className="font-bold text-[#FFFFFF] dark:text-[#FFFFFF]">{report.reporter?.username || report.reporter?.name || 'Anonymous'}</span>
                        </p>
                      </div>

                      {/* Target Info */}
                      {report.targetSnapshot && (
                        <div className="text-xs text-[#8A8D93] dark:text-[#8A8D93] line-clamp-2">
                          <strong>Preview:</strong> {report.targetSnapshot.caption || report.targetSnapshot.content || report.targetSnapshot.name || 'Content item'}
                        </div>
                      )}

                      {/* Resolution controls */}
                      {report.status === 'pending' ? (
                        <div className="pt-2 flex items-center space-x-2">
                          <button
                            onClick={() => {
                              setSelectedReport(report);
                              setResolutionAction('dismiss');
                            }}
                            className="flex-1 py-2 px-3 rounded-xl border border-[#2C2D31] dark:border-[#2C2D31] text-xs font-bold text-[#FFFFFF] dark:text-[#FFFFFF] hover:bg-[#141416] dark:hover:bg-[#141416] transition"
                          >
                            Dismiss
                          </button>
                          <button
                            onClick={() => {
                              setSelectedReport(report);
                              setResolutionAction('delete_content');
                            }}
                            className="flex-1 py-2 px-3 rounded-xl bg-[#A63D46] hover:bg-[#AA4033] text-white text-xs font-bold transition"
                          >
                            Take Action
                          </button>
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#8A8D93] dark:text-[#8A8D93] pt-1">
                          Resolved: <span className="font-bold">{report.actionTaken || report.status}</span>
                          {report.resolutionNotes && <span> — {report.resolutionNotes}</span>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {loadingPosts ? (
                <div className="py-16 text-center">
                  <div className="w-8 h-8 mx-auto border-3 border-[#A63D46] dark:border-[#8A8D93] border-t-transparent rounded-full animate-spin" />
                </div>
              ) : posts.length === 0 ? (
                <div className="rounded-3xl border border-[#2C2D31] dark:border-[#2C2D31] bg-[#141416] dark:bg-[#141416] p-12 text-center text-[#8A8D93] dark:text-[#8A8D93]">
                  <ImageIcon className="w-12 h-12 mx-auto text-[#A63D46] dark:text-[#8A8D93] mb-3 opacity-60" />
                  <h3 className="text-base font-bold text-[#FFFFFF] dark:text-[#FFFFFF]">No posts found</h3>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {posts.map((post) => (
                    <div
                      key={post._id}
                      className="bg-[#141416] dark:bg-[#141416] rounded-3xl border border-[#2C2D31] dark:border-[#2C2D31] p-4 flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <div className="w-7 h-7 rounded-full bg-[#1A1A1D] dark:bg-[#141416] flex items-center justify-center font-bold text-xs text-[#A63D46] dark:text-[#8A8D93]">
                              {post.user?.name?.charAt(0) || 'U'}
                            </div>
                            <div>
                              <p className="text-xs font-bold text-[#FFFFFF] dark:text-[#FFFFFF]">{post.user?.name}</p>
                              <p className="text-[10px] text-[#8A8D93] dark:text-[#8A8D93]">@{post.user?.username}</p>
                            </div>
                          </div>
                          <span className="text-[10px] text-[#8A8D93] dark:text-[#8A8D93]">
                            {new Date(post.createdAt).toLocaleDateString()}
                          </span>
                        </div>

                        {post.media && post.media.length > 0 && (
                          <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-[#141416] dark:bg-[#141416] border border-[#2C2D31] dark:border-[#2C2D31]">
                            {post.media[0].type === 'video' ? (
                              <video src={getMediaUrl(post.media[0].url)} className="w-full h-full object-cover" />
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={getMediaUrl(post.media[0].url)}
                                alt="Post media"
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                        )}

                        <p className="text-xs text-[#FFFFFF] dark:text-[#FFFFFF] line-clamp-3">
                          {post.caption || <span className="italic text-[#8A8D93]">No caption</span>}
                        </p>
                      </div>

                      <div className="border-t border-[#2C2D31] dark:border-[#2C2D31] pt-2 flex items-center justify-between">
                        <div className="text-[11px] text-[#8A8D93] dark:text-[#8A8D93] space-x-3">
                          <span>❤️ {post.likesCount || 0}</span>
                          <span>💬 {post.commentsCount || 0}</span>
                        </div>
                        <button
                          onClick={() => handleDeletePost(post._id)}
                          className="p-1.5 rounded-lg text-[#A63D46] hover:bg-[#FDF4F2] dark:hover:bg-[#2B1918] transition"
                          title="Delete Post"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Resolution Dialog Modal */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#141416] dark:bg-[#141416] border border-[#2C2D31] dark:border-[#2C2D31] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold font-serif text-[#FFFFFF] dark:text-[#FFFFFF]">
              Resolve Flagged Report
            </h3>
            <p className="text-xs text-[#8A8D93] dark:text-[#8A8D93]">
              Target: <span className="font-bold capitalize">{selectedReport.targetType}</span> | Reason: &ldquo;{selectedReport.reason}&rdquo;
            </p>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#FFFFFF] dark:text-[#FFFFFF]">Action to Take</label>
              <div className="space-y-1.5">
                {[
                  { value: 'dismiss', label: 'Dismiss (No violation found)' },
                  { value: 'delete_content', label: 'Delete Content' },
                  { value: 'suspend_user', label: 'Suspend Offending User' },
                ].map((act) => (
                  <label
                    key={act.value}
                    className={`flex items-center space-x-2.5 p-3 rounded-xl border text-xs cursor-pointer transition ${
                      resolutionAction === act.value
                        ? 'border-[#A63D46] dark:border-[#8A8D93] bg-[#1A1A1D] dark:bg-[#141416] font-bold'
                        : 'border-[#2C2D31] dark:border-[#2C2D31] hover:bg-[#141416] dark:hover:bg-[#141416]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="resolutionAction"
                      checked={resolutionAction === act.value}
                      onChange={() => setResolutionAction(act.value as any)}
                      className="accent-[#A63D46]"
                    />
                    <span>{act.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-[#FFFFFF] dark:text-[#FFFFFF]">Resolution Note (Internal)</label>
              <textarea
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Optional explanation of action taken..."
                rows={3}
                className="w-full text-xs rounded-xl border border-[#2C2D31] dark:border-[#2C2D31] bg-[#141416] dark:bg-[#141416] p-3 text-[#FFFFFF] dark:text-[#FFFFFF] focus:outline-hidden focus:ring-1 focus:ring-[#A63D46]"
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#8A8D93] hover:bg-[#141416] dark:hover:bg-[#141416]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleResolveReport}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#A63D46] dark:bg-[#8A8D93] text-white dark:text-[#0B0B0C] hover:opacity-90 disabled:opacity-50"
              >
                {isSubmitting ? 'Resolving...' : 'Confirm Resolution'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
