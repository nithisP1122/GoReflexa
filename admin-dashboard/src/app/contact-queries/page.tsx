'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import {
  MessageSquare,
  Search,
  RefreshCw,
  Mail,
  Phone,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  Trash2,
  Send,
  X,
  FileText,
  Globe,
  ChevronLeft,
  ChevronRight,
  Save,
} from 'lucide-react';

type ContactQueryStatus = 'new' | 'in_progress' | 'resolved';

interface ContactQueryRecord {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: ContactQueryStatus;
  adminNotes?: string;
  source: string;
  notificationSent?: boolean;
  notificationSentAt?: string | null;
  notificationProvider?: 'resend' | 'smtp' | null;
  lastUpdatedByName?: string;
  repliedAt?: string | null;
  lastReplySubject?: string | null;
  lastReplyMessage?: string | null;
  lastRepliedByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ContactSummary {
  total: number;
  newCount: number;
  inProgressCount: number;
  resolvedCount: number;
}

const STATUS_LABELS: Record<ContactQueryStatus, string> = {
  new: 'New',
  in_progress: 'In Progress',
  resolved: 'Resolved',
};

function getStatusBadgeClass(status: ContactQueryStatus): string {
  switch (status) {
    case 'resolved':
      return 'bg-[#32D296]/15 border-[#32D296]/40 text-[#32D296]';
    case 'in_progress':
      return 'bg-[#FFB547]/15 border-[#FFB547]/40 text-[#FFB547]';
    default:
      return 'bg-[#A63D46]/15 border-[#A63D46]/40 text-[#E5A3A9]';
  }
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function AdminContactQueriesPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [queries, setQueries] = useState<ContactQueryRecord[]>([]);
  const [summary, setSummary] = useState<ContactSummary>({
    total: 0,
    newCount: 0,
    inProgressCount: 0,
    resolvedCount: 0,
  });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContactQueryStatus>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);

  const [selectedQuery, setSelectedQuery] = useState<ContactQueryRecord | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  const [replySubject, setReplySubject] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [markResolvedOnReply, setMarkResolvedOnReply] = useState(true);
  const [sendingReply, setSendingReply] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ContactQueryRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadQueries = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await adminService.getContactQueries({
        status: statusFilter,
        search: search.trim() || undefined,
        sort: sortOrder,
        page,
        limit: 15,
      });

      if (res.success && res.data) {
        setQueries(res.data.queries || []);
        setSummary(
          res.data.summary || {
            total: 0,
            newCount: 0,
            inProgressCount: 0,
            resolvedCount: 0,
          }
        );
        setTotalPages(res.data.pagination?.pages || 1);
        setTotalFiltered(res.data.pagination?.total || 0);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load contact queries.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, sortOrder, page]);

  useEffect(() => {
    if (isAuthenticated) {
      const timer = setTimeout(loadQueries, 200);
      return () => clearTimeout(timer);
    }
  }, [isAuthenticated, loadQueries]);

  const openDetailModal = (query: ContactQueryRecord) => {
    setSelectedQuery(query);
    setNotesDraft(query.adminNotes || '');
    setReplySubject(`Re: ${query.subject}`);
    setReplyMessage('');
    setMarkResolvedOnReply(query.status !== 'resolved');
  };

  const handleUpdateQuery = async (
    id: string,
    payload: { status?: ContactQueryStatus; adminNotes?: string },
    successText: string
  ) => {
    try {
      setSavingUpdate(true);
      const res = await adminService.updateContactQuery(id, payload);
      if (res.success && res.data?.query) {
        const updated = res.data.query as ContactQueryRecord;
        setQueries((prev) => prev.map((q) => (q._id === id ? updated : q)));
        if (selectedQuery?._id === id) {
          setSelectedQuery(updated);
          setNotesDraft(updated.adminNotes || '');
        }
        setToast({ type: 'success', text: successText });
        loadQueries();
      }
    } catch (err: any) {
      setToast({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to update contact query.',
      });
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuery || sendingReply) return;

    try {
      setSendingReply(true);
      const res = await adminService.replyToContactQuery(selectedQuery._id, {
        subject: replySubject.trim(),
        message: replyMessage.trim(),
        markResolved: markResolvedOnReply,
      });

      if (res.success && res.data?.query) {
        const updated = res.data.query as ContactQueryRecord;
        setSelectedQuery(updated);
        setQueries((prev) =>
          prev.map((q) => (q._id === selectedQuery._id ? updated : q))
        );
        setReplyMessage('');
        setToast({
          type: 'success',
          text: `Reply sent to ${updated.email}${
            res.data?.delivery?.providerUsed ? ` via ${res.data.delivery.providerUsed}` : ''
          }.`,
        });
        loadQueries();
      }
    } catch (err: any) {
      setToast({
        type: 'error',
        text: err?.response?.data?.message || 'Unable to deliver reply email right now.',
      });
    } finally {
      setSendingReply(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    try {
      setDeleting(true);
      const res = await adminService.deleteContactQuery(deleteTarget._id);
      if (res.success) {
        if (selectedQuery?._id === deleteTarget._id) {
          setSelectedQuery(null);
        }
        setToast({ type: 'success', text: 'Contact query deleted.' });
        setDeleteTarget(null);
        loadQueries();
      }
    } catch (err: any) {
      setToast({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to delete contact query.',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col font-sans">
      <AdminNavbar
        onMenuToggle={() => setIsSidebarOpen((prev) => !prev)}
        isSidebarOpen={isSidebarOpen}
      />

      <div className="flex flex-1 min-w-0">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-[#A63D46]" />
                <h1 className="text-xl sm:text-2xl font-extrabold font-serif text-white">
                  Contact Queries
                </h1>
              </div>
              <p className="text-xs text-[#8A8D93] mt-1">
                Review, track, add internal notes, and respond to inquiries submitted on goreflexa.com/contact.
              </p>
            </div>

            <button
              onClick={loadQueries}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-[#2C2D31] bg-[#141416] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1A1A1D] hover:border-[#A63D46]/40 transition disabled:opacity-60 self-start sm:self-auto"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {toast && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
                toast.type === 'success'
                  ? 'bg-[#32D296]/10 border-[#32D296]/40 text-[#32D296]'
                  : 'bg-[#A63D46]/15 border-[#A63D46]/40 text-[#E5A3A9]'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-4">
              <p className="text-[11px] uppercase tracking-wider text-[#8A8D93] font-semibold">
                Total Queries
              </p>
              <p className="mt-2 text-2xl font-extrabold text-white">{summary.total}</p>
            </div>
            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-4">
              <p className="text-[11px] uppercase tracking-wider text-[#E5A3A9] font-semibold">
                New
              </p>
              <p className="mt-2 text-2xl font-extrabold text-white">{summary.newCount}</p>
            </div>
            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-4">
              <p className="text-[11px] uppercase tracking-wider text-[#FFB547] font-semibold">
                In Progress / Pending
              </p>
              <p className="mt-2 text-2xl font-extrabold text-white">{summary.inProgressCount}</p>
            </div>
            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-4">
              <p className="text-[11px] uppercase tracking-wider text-[#32D296] font-semibold">
                Resolved
              </p>
              <p className="mt-2 text-2xl font-extrabold text-white">{summary.resolvedCount}</p>
            </div>
          </div>

          {/* Search, Status Filter, Sort */}
          <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#8A8D93] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by customer name, email, or subject..."
                className="w-full rounded-xl border border-[#2C2D31] bg-[#0B0B0C] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#8A8D93] focus:border-[#A63D46] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap gap-3">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | ContactQueryStatus);
                  setPage(1);
                }}
                aria-label="Filter by query status"
                className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3.5 py-2.5 text-xs font-semibold text-white focus:border-[#A63D46] focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="new">New</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>

              <select
                value={sortOrder}
                onChange={(e) => {
                  setSortOrder(e.target.value as 'newest' | 'oldest');
                  setPage(1);
                }}
                aria-label="Sort contact queries"
                className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3.5 py-2.5 text-xs font-semibold text-white focus:border-[#A63D46] focus:outline-none"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>
            </div>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="rounded-2xl border border-[#A63D46]/40 bg-[#A63D46]/10 p-4 text-xs text-[#E5A3A9] flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Queries List */}
          <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] overflow-hidden">
            {loading ? (
              <div className="p-12 flex flex-col items-center justify-center gap-3 text-xs text-[#8A8D93]">
                <Loader2 className="h-6 w-6 animate-spin text-[#A63D46]" />
                <span>Loading website contact queries...</span>
              </div>
            ) : queries.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <MessageSquare className="h-8 w-8 text-[#8A8D93] mx-auto opacity-60" />
                <p className="text-sm font-semibold text-white">No contact queries found</p>
                <p className="text-xs text-[#8A8D93]">
                  {search || statusFilter !== 'all'
                    ? 'Try adjusting your search keywords or status filter.'
                    : 'Customer submissions from goreflexa.com/contact will appear here.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#2C2D31]">
                {queries.map((query) => (
                  <div
                    key={query._id}
                    className="p-4 sm:p-5 hover:bg-[#1A1A1D]/60 transition flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                            query.status
                          )}`}
                        >
                          {STATUS_LABELS[query.status]}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#2C2D31] bg-[#0B0B0C] px-2.5 py-0.5 text-[11px] text-[#8A8D93]">
                          <Globe className="h-3 w-3" />
                          {query.source || 'Website Contact Form'}
                        </span>
                        {query.repliedAt && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#32D296]/30 bg-[#32D296]/10 px-2.5 py-0.5 text-[11px] text-[#32D296]">
                            <Mail className="h-3 w-3" />
                            Replied
                          </span>
                        )}
                      </div>

                      <div>
                        <h2 className="text-sm sm:text-base font-bold text-white truncate">
                          {query.subject}
                        </h2>
                        <p className="text-xs text-[#C4C7CE] line-clamp-2 mt-1">
                          {query.message}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#8A8D93]">
                        <span className="font-semibold text-white">{query.name}</span>
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3 w-3" />
                          {query.email}
                        </span>
                        {query.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            {query.phone}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatDateTime(query.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        onClick={() => openDetailModal(query)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3 py-2 text-xs font-semibold text-white hover:border-[#A63D46]/50 hover:bg-[#1A1A1D] transition"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#E5A3A9]" />
                        <span>View &amp; Manage</span>
                      </button>

                      {query.status !== 'resolved' && (
                        <button
                          onClick={() =>
                            handleUpdateQuery(
                              query._id,
                              { status: 'resolved' },
                              'Query marked as Resolved.'
                            )
                          }
                          disabled={savingUpdate}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#32D296]/30 bg-[#32D296]/10 px-3 py-2 text-xs font-semibold text-[#32D296] hover:bg-[#32D296]/20 transition disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Resolve</span>
                        </button>
                      )}

                      <button
                        onClick={() => setDeleteTarget(query)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#A63D46]/30 bg-[#A63D46]/10 px-3 py-2 text-xs font-semibold text-[#E5A3A9] hover:bg-[#A63D46]/20 transition"
                        aria-label={`Delete query from ${query.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="border-t border-[#2C2D31] px-4 py-3 flex items-center justify-between text-xs text-[#8A8D93]">
                <span>
                  Page {page} of {totalPages} ({totalFiltered} matching queries)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2C2D31] bg-[#0B0B0C] px-2.5 py-1.5 text-white disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2C2D31] bg-[#0B0B0C] px-2.5 py-1.5 text-white disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Detailed Query Modal */}
      {selectedQuery && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="contact-query-modal-title"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-[#2C2D31] bg-[#141416] text-white shadow-2xl overflow-hidden my-8">
            <div className="flex items-start justify-between gap-4 border-b border-[#2C2D31] px-6 py-4 bg-[#0B0B0C]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                      selectedQuery.status
                    )}`}
                  >
                    {STATUS_LABELS[selectedQuery.status]}
                  </span>
                  <span className="text-[11px] text-[#8A8D93]">
                    Source: {selectedQuery.source || 'Website Contact Form'}
                  </span>
                </div>
                <h2
                  id="contact-query-modal-title"
                  className="text-lg font-bold text-white break-words"
                >
                  {selectedQuery.subject}
                </h2>
              </div>
              <button
                onClick={() => setSelectedQuery(null)}
                className="rounded-lg p-1.5 text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white"
                aria-label="Close detail modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              {/* Customer Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] p-4 text-xs">
                <div>
                  <span className="text-[#8A8D93] block">Customer Name</span>
                  <span className="font-semibold text-white">{selectedQuery.name}</span>
                </div>
                <div>
                  <span className="text-[#8A8D93] block">Email Address</span>
                  <a
                    href={`mailto:${selectedQuery.email}`}
                    className="font-semibold text-[#E5A3A9] hover:underline break-all"
                  >
                    {selectedQuery.email}
                  </a>
                </div>
                <div>
                  <span className="text-[#8A8D93] block">Phone Number</span>
                  <span className="font-semibold text-white">
                    {selectedQuery.phone ? selectedQuery.phone : 'Not provided'}
                  </span>
                </div>
                <div>
                  <span className="text-[#8A8D93] block">Submitted At</span>
                  <span className="font-semibold text-white">
                    {formatDateTime(selectedQuery.createdAt)}
                  </span>
                </div>
              </div>

              {/* Full Message */}
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8A8D93]">
                  Full Customer Message
                </p>
                <div className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] p-4 text-sm text-[#E4E4E7] whitespace-pre-wrap leading-relaxed">
                  {selectedQuery.message}
                </div>
              </div>

              {/* Status Controls */}
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8A8D93]">
                  Update Status
                </p>
                <div className="flex flex-wrap gap-2">
                  {(['new', 'in_progress', 'resolved'] as ContactQueryStatus[]).map((statusKey) => (
                    <button
                      key={statusKey}
                      onClick={() =>
                        handleUpdateQuery(
                          selectedQuery._id,
                          { status: statusKey },
                          `Status updated to ${STATUS_LABELS[statusKey]}.`
                        )
                      }
                      disabled={savingUpdate || selectedQuery.status === statusKey}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                        selectedQuery.status === statusKey
                          ? getStatusBadgeClass(statusKey)
                          : 'border-[#2C2D31] bg-[#0B0B0C] text-[#8A8D93] hover:text-white hover:border-[#A63D46]/40'
                      }`}
                    >
                      {STATUS_LABELS[statusKey]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Internal Admin Notes */}
              <div className="space-y-2">
                <label
                  htmlFor="admin-notes-input"
                  className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#8A8D93]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Internal Admin Notes</span>
                </label>
                <textarea
                  id="admin-notes-input"
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Add internal follow-up notes for the admin team..."
                  className="w-full rounded-xl border border-[#2C2D31] bg-[#0B0B0C] p-3 text-sm text-white placeholder:text-[#8A8D93] focus:border-[#A63D46] focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    onClick={() =>
                      handleUpdateQuery(
                        selectedQuery._id,
                        { adminNotes: notesDraft },
                        'Admin notes saved.'
                      )
                    }
                    disabled={savingUpdate}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E3036] hover:bg-[#3A3D45] px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingUpdate ? 'Saving...' : 'Save Notes'}</span>
                  </button>
                </div>
              </div>

              {/* Direct Reply via Email */}
              <form
                onSubmit={handleSendReply}
                className="space-y-3 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E5A3A9] flex items-center gap-1.5">
                    <Send className="h-3.5 w-3.5" />
                    <span>Reply to Customer via Email</span>
                  </h3>
                  {selectedQuery.repliedAt && (
                    <span className="text-[11px] text-[#32D296]">
                      Last replied {formatDateTime(selectedQuery.repliedAt)}
                    </span>
                  )}
                </div>

                <input
                  type="text"
                  required
                  value={replySubject}
                  onChange={(e) => setReplySubject(e.target.value)}
                  placeholder="Reply subject"
                  className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2 text-sm text-white placeholder:text-[#8A8D93] focus:border-[#A63D46] focus:outline-none"
                />

                <textarea
                  rows={4}
                  required
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  placeholder={`Write your reply to ${selectedQuery.name}...`}
                  className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] p-3 text-sm text-white placeholder:text-[#8A8D93] focus:border-[#A63D46] focus:outline-none"
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-[#C4C7CE] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markResolvedOnReply}
                      onChange={(e) => setMarkResolvedOnReply(e.target.checked)}
                      className="rounded border-[#2C2D31] bg-[#141416]"
                    />
                    <span>Mark query as Resolved after sending reply</span>
                  </label>

                  <button
                    type="submit"
                    disabled={sendingReply || replyMessage.trim().length < 5}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#A63D46] hover:bg-[#8E323A] px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-50"
                  >
                    {sendingReply ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>{sendingReply ? 'Sending Reply...' : 'Send Email Reply'}</span>
                  </button>
                </div>
              </form>
            </div>

            <div className="border-t border-[#2C2D31] px-6 py-4 bg-[#0B0B0C] flex items-center justify-between">
              <button
                onClick={() => setDeleteTarget(selectedQuery)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#A63D46]/40 bg-[#A63D46]/10 px-3.5 py-2 text-xs font-semibold text-[#E5A3A9] hover:bg-[#A63D46]/20 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Query</span>
              </button>

              <button
                onClick={() => setSelectedQuery(null)}
                className="rounded-xl border border-[#2C2D31] bg-[#141416] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1A1A1D]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#2C2D31] bg-[#141416] p-6 space-y-4 shadow-2xl">
            <h3 id="delete-confirm-title" className="text-base font-bold text-white">
              Delete Contact Query?
            </h3>
            <p className="text-xs text-[#C4C7CE] leading-relaxed">
              This will permanently remove the contact query from{' '}
              <strong className="text-white">{deleteTarget.name}</strong> ({deleteTarget.email}) regarding{' '}
              <strong className="text-white">{deleteTarget.subject}</strong>. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1A1A1D]"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#A63D46] hover:bg-[#8E323A] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{deleting ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
