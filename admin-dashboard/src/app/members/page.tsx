'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';
import {
  Users2,
  Search,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

export default function AdminMembersPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [actions, setActions] = useState<any[]>([]);
  const [adminMembers, setAdminMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'All' | 'Approved' | 'Rejected'>('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await adminService.getAdminMembersAndActions({
        status: statusFilter !== 'All' ? statusFilter : undefined,
        search: search || undefined,
        page,
        limit: 15,
      });

      if (res.success && res.data) {
        setActions(res.data.actions || []);
        setAdminMembers(res.data.adminMembers || []);
        setTotalPages(res.data.pagination?.pages || 1);
      }
    } catch (err) {
      console.error('Failed to load admin audit records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadData();
    }
  }, [isAuthenticated, statusFilter, search, page]);

  const getAvatarUrl = (url?: string) => {
    return getMediaUrl(url);
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col font-sans">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          {/* Header */}
          <div className="border-b border-[#2C2D31] pb-4">
            <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-white">Admin Members & Audit Log</h1>
            <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
              Active system administrators and verifiable audit history of review actions and recorded rejection reasons.
            </p>
          </div>

          {/* Active Admin Members Cards */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8A8D93] mb-3">
              Administrator Team ({adminMembers.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {adminMembers.map((m) => (
                <div
                  key={m._id}
                  className="flex items-center space-x-3.5 rounded-3xl border border-[#2C2D31] bg-[#141416] p-4 shadow-xs"
                >
                  <img
                    src={m.avatar ? getAvatarUrl(m.avatar) : getDefaultAvatar(m.name)}
                    alt={m.name}
                    className="h-11 w-11 rounded-full object-cover border border-[#2C2D31] bg-[#2E3036]"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(m.name); }}
                  />
                  <div className="overflow-hidden">
                    <p className="truncate text-sm font-bold font-serif text-white">{m.name}</p>
                    <p className="truncate text-xs text-[#8A8D93]">{m.email}</p>
                    <span className="mt-1 inline-block rounded-md bg-[#1A1A1D] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#A63D46] border border-[#A63D46]/30">
                      Super Admin
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Audit History Section */}
          <div className="space-y-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold font-serif text-white">Action & Review Audit History</h2>
                <p className="text-xs text-[#8A8D93]">
                  Persistent database logs tracking which administrator approved or rejected habit proofs.
                </p>
              </div>

              {/* Status filter & Search */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center space-x-1 rounded-2xl bg-[#0B0B0C] p-1 border border-[#2C2D31]">
                  {(['All', 'Approved', 'Rejected'] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => {
                        setStatusFilter(st);
                        setPage(1);
                      }}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                        statusFilter === st
                          ? 'bg-[#A63D46] text-white shadow-xs'
                          : 'text-[#8A8D93] hover:text-white'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8D93]" />
                  <input
                    type="text"
                    placeholder="Search admin, user, or reason..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] pl-9 pr-3 py-1.5 text-xs text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/10"
                  />
                </div>
              </div>
            </div>

            {/* Audit Log Table */}
            <div className="overflow-hidden rounded-3xl border border-[#2C2D31] bg-[#141416] shadow-xs">
              {loading ? (
                <div className="flex py-12 justify-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
                </div>
              ) : actions.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#2C2D31] bg-[#1A1A1D] text-[#8A8D93] font-semibold uppercase">
                      <tr>
                        <th className="px-4 py-3.5">Admin Member</th>
                        <th className="px-4 py-3.5">Action Executed</th>
                        <th className="px-4 py-3.5">Action Date</th>
                        <th className="px-4 py-3.5">Related User</th>
                        <th className="px-4 py-3.5">Related Habit</th>
                        <th className="px-4 py-3.5">Review Status</th>
                        <th className="px-4 py-3.5">Rejection Reason / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2C2D31]">
                      {actions.map((act) => {
                        const isApproved = act.reviewStatus === 'Approved';
                        const isRejected = act.reviewStatus === 'Rejected';

                        return (
                          <tr key={act._id} className="hover:bg-[#1A1A1D] transition">
                            {/* Admin Member */}
                            <td className="px-4 py-3.5">
                              <div className="flex items-center space-x-2.5">
                                <img
                                  src={act.adminAvatar ? getAvatarUrl(act.adminAvatar) : getDefaultAvatar(act.adminName)}
                                  alt={act.adminName}
                                  className="h-8 w-8 rounded-full object-cover border border-[#2C2D31] bg-[#2E3036]"
                                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(act.adminName); }}
                                />
                                <div>
                                  <p className="font-bold text-white">{act.adminName}</p>
                                  <p className="text-[11px] text-[#8A8D93]">{act.adminEmail}</p>
                                </div>
                              </div>
                            </td>

                            {/* Action Type */}
                            <td className="px-4 py-3.5 font-semibold text-white">
                              {act.actionType}
                            </td>

                            {/* Action Date */}
                            <td className="px-4 py-3.5 text-[#8A8D93] text-[11px]">
                              {new Date(act.actionDate).toLocaleDateString()}{' '}
                              <span className="text-[#8A8D93] block text-[10px]">
                                {new Date(act.actionDate).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </td>

                            {/* Related User */}
                            <td className="px-4 py-3.5">
                              <p className="font-bold text-white">
                                {act.relatedUserName || 'User'}
                              </p>
                            </td>

                            {/* Related Habit */}
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-white">
                                {act.relatedHabitName || 'Habit Session'}
                              </p>
                            </td>

                            {/* Review Status */}
                            <td className="px-4 py-3.5">
                              {isApproved && (
                                <span className="inline-flex items-center space-x-1 rounded-full bg-[#32D296]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#32D296] border border-[#32D296]/30">
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>Approved</span>
                                </span>
                              )}
                              {isRejected && (
                                <span className="inline-flex items-center space-x-1 rounded-full bg-[#A63D46]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#A63D46] border border-[#A63D46]/30">
                                  <XCircle className="h-3 w-3" />
                                  <span>Rejected</span>
                                </span>
                              )}
                            </td>

                            {/* Rejection Reason */}
                            <td className="px-4 py-3.5 max-w-xs">
                              {act.rejectionReason ? (
                                <p className="text-xs text-[#A63D46] font-medium italic">
                                  &quot;{act.rejectionReason}&quot;
                                </p>
                              ) : (
                                <span className="text-[#8A8D93] text-[11px]">None (Approved)</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-3xl border-2 border-dashed border-[#2C2D31] bg-[#141416] p-12 text-center">
                  <Users2 className="mx-auto h-12 w-12 text-[#8A8D93] mb-3" />
                  <h3 className="text-base font-bold font-serif text-white">No Audit Records Found</h3>
                  <p className="text-xs text-[#8A8D93] mt-1">
                    When administrators approve or reject submissions, audit logs will be permanently recorded here.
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
          </div>
        </main>
      </div>
    </div>
  );
}
