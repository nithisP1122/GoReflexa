'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import { getMediaUrl as resolveMediaUrl, getDefaultAvatar } from '../../utils/media';
import {
  ShieldCheck,
  Search,
  Check,
  X,
  Camera,
  Video,
  FileText,
  Eye,
  AlertCircle,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from 'lucide-react';

export default function SubmissionsPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Preview Modal
  const [previewSubmission, setPreviewSubmission] = useState<any | null>(null);

  // Rejection Modal
  const [rejectionSubmission, setRejectionSubmission] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadSubmissions = async () => {
    try {
      setLoading(true);
      const res = await adminService.getSubmissions({
        status: statusFilter,
        search: search || undefined,
        page,
        limit: 15,
      });

      if (res.success && res.data) {
        setSubmissions(res.data.submissions || []);
        if (res.data.counts) {
          setCounts(res.data.counts);
        }
        setTotalPages(res.data.pagination?.pages || 1);
      }
    } catch (err) {
      console.error('Failed to load submissions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadSubmissions();
    }
  }, [isAuthenticated, statusFilter, search, page]);

  const handleApprove = async (subId: string) => {
    try {
      setIsSubmittingReview(true);
      await adminService.reviewSubmission(subId, { status: 'approved' });
      await loadSubmissions();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to approve submission');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionSubmission) return;

    if (!rejectionReason.trim()) {
      alert('Please provide a reason for rejecting this submission.');
      return;
    }

    try {
      setIsSubmittingReview(true);
      await adminService.reviewSubmission(rejectionSubmission._id, {
        status: 'rejected',
        rejectionReason: rejectionReason.trim(),
      });
      setRejectionSubmission(null);
      setRejectionReason('');
      await loadSubmissions();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to reject submission');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const getMediaUrl = (url?: string) => {
    return resolveMediaUrl(url);
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col font-sans">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2C2D31] pb-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-white">Proof Submissions</h1>
              <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
                Review, approve, or reject user habit proof submissions with recorded audit reasons.
              </p>
            </div>
          </div>

          {/* Controls: Filter Pills & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-[#2C2D31] bg-[#141416] p-4 shadow-xs">
            {/* Status Filter Tabs */}
            <div className="flex items-center space-x-1 rounded-2xl bg-[#0B0B0C] p-1 border border-[#2C2D31]">
              <button
                onClick={() => {
                  setStatusFilter('all');
                  setPage(1);
                }}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === 'all'
                    ? 'bg-[#A63D46] text-white shadow-xs'
                    : 'text-[#8A8D93] hover:text-white'
                }`}
              >
                All ({counts.all})
              </button>

              <button
                onClick={() => {
                  setStatusFilter('pending');
                  setPage(1);
                }}
                className={`flex items-center space-x-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === 'pending'
                    ? 'bg-[#FFB547]/20 text-[#FFB547] border border-[#FFB547]/30 shadow-xs'
                    : 'text-[#8A8D93] hover:text-[#FFB547]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Pending ({counts.pending})</span>
              </button>

              <button
                onClick={() => {
                  setStatusFilter('approved');
                  setPage(1);
                }}
                className={`flex items-center space-x-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === 'approved'
                    ? 'bg-[#32D296]/20 text-[#32D296] border border-[#32D296]/30 shadow-xs'
                    : 'text-[#8A8D93] hover:text-[#32D296]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Approved ({counts.approved})</span>
              </button>

              <button
                onClick={() => {
                  setStatusFilter('rejected');
                  setPage(1);
                }}
                className={`flex items-center space-x-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === 'rejected'
                    ? 'bg-[#A63D46]/20 text-[#A63D46] border border-[#A63D46]/30 shadow-xs'
                    : 'text-[#8A8D93] hover:text-[#A63D46]'
                }`}
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>Rejected ({counts.rejected})</span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8D93]" />
              <input
                type="text"
                placeholder="Search user, habit, or ID..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] pl-9 pr-3 py-2 text-xs text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/10"
              />
            </div>
          </div>

          {/* Submissions Table */}
          <div className="overflow-hidden rounded-3xl border border-[#2C2D31] bg-[#141416] shadow-xs">
            {loading ? (
              <div className="flex py-12 justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
              </div>
            ) : submissions.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2C2D31] bg-[#1A1A1D] text-[#8A8D93] font-semibold uppercase">
                    <tr>
                      <th className="px-4 py-3.5">Submission ID</th>
                      <th className="px-4 py-3.5">User</th>
                      <th className="px-4 py-3.5">Habit</th>
                      <th className="px-4 py-3.5">Proof Type</th>
                      <th className="px-4 py-3.5">Date</th>
                      <th className="px-4 py-3.5">Preview</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5 text-right">Review Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2C2D31]">
                    {submissions.map((s) => {
                      const isPending = !s.status || s.status === 'pending';
                      const isApproved = s.status === 'approved';
                      const isRejected = s.status === 'rejected';

                      return (
                        <tr key={s._id} className="hover:bg-[#1A1A1D] transition">
                          {/* Submission ID */}
                          <td className="px-4 py-3.5 font-mono text-[11px] text-[#8A8D93]">
                            #{s._id.substring(s._id.length - 8)}
                          </td>

                          {/* User info */}
                          <td className="px-4 py-3.5">
                            <div className="flex items-center space-x-2.5">
                              <img
                                src={s.user?.avatar ? getMediaUrl(s.user.avatar) : getDefaultAvatar(s.user?.name)}
                                alt={s.user?.name || 'User'}
                                className="h-8 w-8 rounded-full object-cover border border-[#2C2D31] bg-[#2E3036]"
                                onError={(e) => { (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(s.user?.name); }}
                              />
                              <div>
                                <p className="font-bold text-white">{s.user?.name || 'Unknown User'}</p>
                                <p className="text-[11px] text-[#8A8D93]">{s.user?.email || 'N/A'}</p>
                              </div>
                            </div>
                          </td>

                          {/* Habit Name */}
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-white">{s.habit?.name || 'Habit Session'}</p>
                            <span className="text-[10px] text-[#A63D46] font-semibold">
                              {s.habit?.category || 'General'}
                            </span>
                          </td>

                          {/* Proof Type */}
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center space-x-1 rounded-xl bg-[#1A1A1D] border border-[#2C2D31] px-2.5 py-1 text-[11px] font-semibold text-[#8A8D93] capitalize">
                              {s.proofType === 'photo' ? (
                                <Camera className="h-3 w-3 mr-1 text-[#8A8D93]" />
                              ) : s.proofType === 'video' ? (
                                <Video className="h-3 w-3 mr-1 text-[#8A8D93]" />
                              ) : (
                                <FileText className="h-3 w-3 mr-1 text-[#8A8D93]" />
                              )}
                              <span>{s.proofType}</span>
                            </span>
                          </td>

                          {/* Submission Date */}
                          <td className="px-4 py-3.5 text-[#8A8D93] text-[11px]">
                            {new Date(s.createdAt).toLocaleDateString()}{' '}
                            <span className="text-[#8A8D93] block text-[10px]">
                              {new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </td>

                          {/* Proof Preview Button */}
                          <td className="px-4 py-3.5">
                            <button
                              onClick={() => setPreviewSubmission(s)}
                              className="inline-flex items-center space-x-1 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#222226] shadow-xs transition"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#A63D46]" />
                              <span>View</span>
                            </button>
                          </td>

                          {/* Status Badge & Rejection Reason */}
                          <td className="px-4 py-3.5">
                            {isPending && (
                              <span className="inline-flex items-center space-x-1 rounded-full bg-[#FFB547]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#FFB547] border border-[#FFB547]/30">
                                <Clock className="h-3 w-3" />
                                <span>Pending</span>
                              </span>
                            )}
                            {isApproved && (
                              <span className="inline-flex items-center space-x-1 rounded-full bg-[#32D296]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#32D296] border border-[#32D296]/30">
                                <Check className="h-3 w-3" />
                                <span>Approved</span>
                              </span>
                            )}
                            {isRejected && (
                              <div>
                                <span className="inline-flex items-center space-x-1 rounded-full bg-[#A63D46]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#A63D46] border border-[#A63D46]/30">
                                  <X className="h-3 w-3" />
                                  <span>Rejected</span>
                                </span>
                                {s.rejectionReason && (
                                  <p className="mt-1 text-[10px] text-[#A63D46] italic line-clamp-1 max-w-xs">
                                    &quot;{s.rejectionReason}&quot;
                                  </p>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Approve / Reject Actions */}
                          <td className="px-4 py-3.5 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              {isPending ? (
                                <>
                                  <button
                                    onClick={() => handleApprove(s._id)}
                                    disabled={isSubmittingReview}
                                    className="flex items-center space-x-1 rounded-xl bg-[#32D296] px-3 py-1 text-xs font-bold text-black hover:bg-[#2ABF85] shadow-xs transition disabled:opacity-50"
                                    title="Approve Submission"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Approve</span>
                                  </button>

                                  <button
                                    onClick={() => {
                                      setRejectionSubmission(s);
                                      setRejectionReason('');
                                    }}
                                    disabled={isSubmittingReview}
                                    className="flex items-center space-x-1 rounded-xl bg-[#A63D46]/15 border border-[#A63D46]/40 px-3 py-1 text-xs font-bold text-[#A63D46] hover:bg-[#A63D46] hover:text-white transition disabled:opacity-50"
                                    title="Reject with Reason"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                    <span>Reject</span>
                                  </button>
                                </>
                              ) : (
                                <span className="text-[11px] text-[#8A8D93] font-medium">
                                  Reviewed
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-3xl border-2 border-dashed border-[#2C2D31] bg-[#141416] p-12 text-center">
                <ShieldCheck className="mx-auto h-12 w-12 text-[#8A8D93] mb-3" />
                <h3 className="text-base font-bold font-serif text-white">No Submissions Found</h3>
                <p className="text-xs text-[#8A8D93] mt-1">
                  {statusFilter !== 'all'
                    ? `There are no ${statusFilter} submissions at this time.`
                    : 'User proof submissions will appear here for administrator verification.'}
                </p>
              </div>
            )}

            {/* Pagination footer */}
            <div className="flex items-center justify-between border-t border-[#2C2D31] px-5 py-3 text-xs text-[#8A8D93]">
              <span>Page {page} of {totalPages}</span>
              <div className="flex space-x-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-xl border border-[#2C2D31] px-3 py-1 font-semibold disabled:opacity-40 hover:bg-[#1A1A1D] text-white"
                >
                  Previous
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-xl border border-[#2C2D31] px-3 py-1 font-semibold disabled:opacity-40 hover:bg-[#1A1A1D] text-white"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* PROOF PREVIEW MODAL */}
      {previewSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-xl rounded-3xl bg-[#141416] p-6 shadow-2xl border border-[#2C2D31] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A63D46]">
                  Proof Verification Review
                </span>
                <h2 className="text-base font-bold font-serif text-white">
                  {previewSubmission.habit?.name || 'Habit Session'}
                </h2>
              </div>
              <button
                onClick={() => setPreviewSubmission(null)}
                className="rounded-xl p-1.5 text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* User details header */}
              <div className="flex items-center justify-between rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] p-3 text-xs">
                <div className="flex items-center space-x-3">
                  <img
                    src={previewSubmission.user?.avatar ? getMediaUrl(previewSubmission.user.avatar) : getDefaultAvatar(previewSubmission.user?.name)}
                    alt="User Avatar"
                    className="h-9 w-9 rounded-full object-cover border border-[#2C2D31] bg-[#2E3036]"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(previewSubmission.user?.name); }}
                  />
                  <div>
                    <p className="font-bold text-white">{previewSubmission.user?.name}</p>
                    <p className="text-[#8A8D93]">@{previewSubmission.user?.username} • {previewSubmission.user?.email}</p>
                  </div>
                </div>

                <div className="text-right text-[#8A8D93]">
                  <p className="font-semibold">{new Date(previewSubmission.createdAt).toLocaleDateString()}</p>
                  <span className="inline-block mt-0.5 rounded-md bg-[#141416] px-2 py-0.5 text-[10px] font-bold text-[#A63D46] uppercase border border-[#2C2D31]">
                    {previewSubmission.proofType} proof
                  </span>
                </div>
              </div>

              {/* Photo preview */}
              {previewSubmission.proofType === 'photo' && previewSubmission.mediaUrl && (
                <div className="overflow-hidden rounded-2xl border border-[#2C2D31] bg-black max-h-80 flex items-center justify-center">
                  <img
                    src={getMediaUrl(previewSubmission.mediaUrl)}
                    alt="Photo Proof"
                    className="max-h-80 w-auto object-contain"
                  />
                </div>
              )}

              {/* Video preview */}
              {previewSubmission.proofType === 'video' && previewSubmission.mediaUrl && (
                <div className="overflow-hidden rounded-2xl border border-[#2C2D31] bg-black">
                  <video src={getMediaUrl(previewSubmission.mediaUrl)} controls className="max-h-80 w-full" />
                </div>
              )}

              {/* Note reflection */}
              {previewSubmission.note && (
                <div className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-4">
                  <p className="text-xs font-bold text-white mb-1 flex items-center space-x-1">
                    <FileText className="h-3.5 w-3.5 text-[#8A8D93]" />
                    <span>User Reflection & Notes:</span>
                  </p>
                  <p className="text-xs text-white whitespace-pre-wrap leading-relaxed">
                    {previewSubmission.note}
                  </p>
                </div>
              )}

              {/* If Rejected, show recorded rejection reason */}
              {previewSubmission.status === 'rejected' && previewSubmission.rejectionReason && (
                <div className="rounded-2xl border border-[#A63D46]/30 bg-[#A63D46]/10 p-4 text-xs">
                  <p className="font-bold text-[#A63D46] flex items-center space-x-1 mb-1">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Recorded Rejection Reason:</span>
                  </p>
                  <p className="text-[#A63D46]">{previewSubmission.rejectionReason}</p>
                </div>
              )}

              {/* Action buttons */}
              <div className="flex items-center justify-between border-t border-[#2C2D31] pt-3">
                <button
                  onClick={() => setPreviewSubmission(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white"
                >
                  Close
                </button>

                {(!previewSubmission.status || previewSubmission.status === 'pending') && (
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => {
                        setRejectionSubmission(previewSubmission);
                        setPreviewSubmission(null);
                        setRejectionReason('');
                      }}
                      className="rounded-xl border border-[#A63D46]/40 bg-[#A63D46]/15 px-4 py-2 text-xs font-bold text-[#A63D46] hover:bg-[#A63D46] hover:text-white transition"
                    >
                      Reject Proof
                    </button>
                    <button
                      onClick={() => {
                        handleApprove(previewSubmission._id);
                        setPreviewSubmission(null);
                      }}
                      className="rounded-xl bg-[#32D296] px-5 py-2 text-xs font-bold text-black hover:bg-[#2ABF85] shadow-xs transition"
                    >
                      Approve Proof
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REJECTION REASON MODAL */}
      {rejectionSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-3xl bg-[#141416] p-6 shadow-2xl border border-[#2C2D31]">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
              <div className="flex items-center space-x-2 text-[#A63D46]">
                <AlertCircle className="h-5 w-5" />
                <h3 className="text-base font-bold font-serif text-white">Reject Habit Submission</h3>
              </div>
              <button
                onClick={() => setRejectionSubmission(null)}
                className="rounded-xl p-1.5 text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="mt-4 space-y-4">
              <p className="text-xs text-[#8A8D93]">
                You are rejecting the submission for <strong className="text-white">{rejectionSubmission.habit?.name}</strong> by{' '}
                <strong className="text-white">{rejectionSubmission.user?.name}</strong>. Please provide a clear rejection reason that will be recorded in the audit history and sent to the user.
              </p>

              <div>
                <label className="block text-xs font-bold text-white mb-1">
                  Rejection Reason <span className="text-[#A63D46]">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Blurry photo, cannot verify habit completion. Please provide clear photographic evidence."
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-3 text-xs text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/20"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-[#2C2D31]">
                <button
                  type="button"
                  onClick={() => setRejectionSubmission(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview || !rejectionReason.trim()}
                  className="rounded-xl bg-[#A63D46] px-5 py-2 text-xs font-bold text-white hover:bg-[#B64B54] shadow-xs transition disabled:opacity-50"
                >
                  {isSubmittingReview ? 'Recording...' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
