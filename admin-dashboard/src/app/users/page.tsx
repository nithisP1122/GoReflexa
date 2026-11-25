'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import { PlatformUser } from '../../types';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';
import {
  Search,
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Flame,
  Trophy,
  Calendar,
  Sparkles,
  X,
  Copy,
  Check,
  Award,
  BookOpen,
} from 'lucide-react';

export default function AdminUsersPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Inspector Modal State
  const [inspectingUser, setInspectingUser] = useState<any | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const res = await adminService.getUsers({
        page,
        limit: 15,
        search: search || undefined,
        status: statusFilter || undefined,
      });

      if (res.success && res.data) {
        setUsers(res.data.users || []);
        setTotalPages(res.data.pagination?.pages || 1);
      }
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadUsers();
    }
  }, [isAuthenticated, page, search, statusFilter]);

  const handleToggleStatus = async (userId: string) => {
    try {
      await adminService.toggleUserStatus(userId);
      await loadUsers();
      if (inspectingUser && inspectingUser.user?._id === userId) {
        setInspectingUser({
          ...inspectingUser,
          user: { ...inspectingUser.user, isActive: !inspectingUser.user.isActive },
        });
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update user status');
    }
  };

  const handleInspectUser = async (user: PlatformUser) => {
    try {
      setInspectLoading(true);
      setInspectingUser({ user, habits: [], completionsCount: 0, proofs: [] });
      const res = await adminService.getUserDetails(user._id);
      if (res.success && res.data) {
        setInspectingUser(res.data);
      }
    } catch (err) {
      console.error('Failed to load user details:', err);
    } finally {
      setInspectLoading(false);
    }
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col font-sans transition-colors duration-150">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          <div className="border-b border-[#2C2D31] pb-4">
            <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-white">
              User & Habit Management
            </h1>
            <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
              Search, moderate, inspect user habits, frequencies, schedules, and active statuses.
            </p>
          </div>

          {/* Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-3xl border border-[#2C2D31] bg-[#141416] p-4 shadow-xs">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8D93]" />
              <input
                type="text"
                placeholder="Search name, email, or username..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] pl-9 pr-3 py-2 text-xs text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none"
              />
            </div>

            <div className="flex items-center space-x-2 w-full sm:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] px-3.5 py-2 text-xs text-white focus:border-[#A63D46] focus:outline-none"
              >
                <option value="">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Deactivated Only</option>
              </select>
            </div>
          </div>

          {/* Users Table */}
          <div className="overflow-hidden rounded-3xl border border-[#2C2D31] bg-[#141416] shadow-xs">
            {loading ? (
              <div className="flex py-12 justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2C2D31] bg-[#1A1A1D] text-[#8A8D93] font-semibold uppercase">
                    <tr>
                      <th className="px-5 py-3.5">User</th>
                      <th className="px-5 py-3.5">User ID</th>
                      <th className="px-5 py-3.5">Level & XP</th>
                      <th className="px-5 py-3.5">HP Points</th>
                      <th className="px-5 py-3.5">Role</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2C2D31]">
                    {users.map((u) => {
                      const avatarUrl = getMediaUrl(u.avatar);
                      const displayId = (u as any).userId || u._id.slice(-8).toUpperCase();

                      return (
                        <tr
                          key={u._id}
                          className="hover:bg-[#1A1A1D] transition cursor-pointer"
                          onClick={() => handleInspectUser(u)}
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center space-x-3">
                              <img
                                src={avatarUrl || getDefaultAvatar(u.name)}
                                alt={u.name}
                                className="h-9 w-9 rounded-full object-cover border border-[#2C2D31] bg-[#2E3036]"
                                onError={(e) => { (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(u.name); }}
                              />
                              <div>
                                <p className="font-bold text-white">{u.name}</p>
                                <p className="text-[11px] text-[#8A8D93]">
                                  @{u.username} • {u.email}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 font-mono text-[11px] text-[#8A8D93]">
                            #{displayId}
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="font-bold text-white">Lvl {u.level || 1}</span>
                            <span className="text-[#8A8D93] ml-1.5">({u.xp || 0} XP)</span>
                          </td>
                          <td className="px-5 py-3.5 font-bold text-[#A63D46]">
                            {(u as any).hpPoints || u.honorPoints || 0} HP
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                u.role === 'admin'
                                  ? 'bg-[#A63D46]/20 text-[#A63D46] border border-[#A63D46]/30'
                                  : 'bg-[#1A1A1D] text-[#8A8D93] border border-[#2C2D31]'
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex items-center space-x-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                u.isActive
                                  ? 'bg-[#32D296]/20 text-[#32D296] border border-[#32D296]/30'
                                  : 'bg-[#A63D46]/20 text-[#A63D46] border border-[#A63D46]/30'
                              }`}
                            >
                              <span>{u.isActive ? 'Active' : 'Deactivated'}</span>
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleInspectUser(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] hover:bg-[#222226] text-xs font-semibold text-white transition shadow-xs"
                                title="Inspect User Habits & Details"
                              >
                                <Eye className="h-3.5 w-3.5 text-[#A63D46]" />
                                <span>Inspect</span>
                              </button>
                              <button
                                onClick={() => handleToggleStatus(u._id)}
                                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition shadow-xs ${
                                  u.isActive
                                    ? 'bg-[#A63D46]/15 border border-[#A63D46]/40 text-[#A63D46] hover:bg-[#A63D46] hover:text-white'
                                    : 'bg-[#32D296]/15 border border-[#32D296]/40 text-[#32D296] hover:bg-[#32D296] hover:text-black'
                                }`}
                              >
                                {u.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination footer */}
            <div className="flex items-center justify-between border-t border-[#2C2D31] px-5 py-3 text-xs text-[#8A8D93]">
              <span>
                Page {page} of {totalPages}
              </span>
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

      {/* USER DETAILS & HABITS INSPECTOR MODAL */}
      {inspectingUser && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setInspectingUser(null)}
        >
          <div
            className="relative w-full max-w-3xl max-h-[90vh] bg-[#141416] border border-[#2C2D31] rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-6 border-b border-[#2C2D31] flex items-center justify-between bg-[#0B0B0C]">
              <div className="flex items-center gap-3">
                <img
                  src={inspectingUser.user?.avatar ? getMediaUrl(inspectingUser.user.avatar) : getDefaultAvatar(inspectingUser.user?.name)}
                  alt={inspectingUser.user?.name || 'User'}
                  className="h-12 w-12 rounded-full object-cover border border-[#2C2D31] bg-[#2E3036]"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(inspectingUser.user?.name); }}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold font-serif text-white">
                      {inspectingUser.user?.name}
                    </h3>
                    <span className="text-xs text-[#8A8D93]">
                      @{inspectingUser.user?.username}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[11px] font-mono text-[#8A8D93] flex items-center gap-1">
                      ID: #{inspectingUser.user?.userId || inspectingUser.user?._id?.slice(-8).toUpperCase()}
                      <button
                        onClick={() =>
                          handleCopyId(
                            inspectingUser.user?.userId || inspectingUser.user?._id?.slice(-8).toUpperCase()
                          )
                        }
                        className="hover:text-[#A63D46]"
                        title="Copy User ID"
                      >
                        {copiedId ? <Check className="h-3 w-3 text-[#32D296]" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </span>
                    <span className="text-[11px] text-[#8A8D93]">• {inspectingUser.user?.email}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setInspectingUser(null)}
                className="h-9 w-9 rounded-xl bg-[#1A1A1D] border border-[#2C2D31] text-[#8A8D93] hover:text-white flex items-center justify-center transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* Quick Metrics Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31]">
                  <p className="text-[11px] font-semibold text-[#8A8D93] uppercase">Level & XP</p>
                  <p className="text-base font-bold text-white mt-1">
                    Level {inspectingUser.user?.level || 1}
                    <span className="text-xs font-normal text-[#8A8D93] ml-1">({inspectingUser.user?.xp || 0} XP)</span>
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31]">
                  <p className="text-[11px] font-semibold text-[#8A8D93] uppercase">HP Points</p>
                  <p className="text-base font-bold text-[#A63D46] mt-1">
                    {inspectingUser.user?.hpPoints || inspectingUser.user?.honorPoints || 0} HP
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31]">
                  <p className="text-[11px] font-semibold text-[#8A8D93] uppercase">Habits Created</p>
                  <p className="text-base font-bold text-white mt-1">
                    {inspectingUser.habits?.length || 0}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31]">
                  <p className="text-[11px] font-semibold text-[#8A8D93] uppercase">Account Status</p>
                  <p className="text-xs font-bold mt-1.5">
                    <span
                      className={`inline-flex items-center space-x-1 rounded-full px-2.5 py-0.5 text-[11px] ${
                        inspectingUser.user?.isActive
                          ? 'bg-[#32D296]/20 text-[#32D296] border border-[#32D296]/30'
                          : 'bg-[#A63D46]/20 text-[#A63D46] border border-[#A63D46]/30'
                      }`}
                    >
                      {inspectingUser.user?.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Created Habits List */}
              <div>
                <h4 className="text-sm font-bold font-serif text-white mb-3 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#A63D46]" />
                  <span>Created Habits ({inspectingUser.habits?.length || 0})</span>
                </h4>

                {inspectLoading ? (
                  <div className="py-8 text-center">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#A63D46] border-t-transparent mx-auto" />
                  </div>
                ) : !inspectingUser.habits || inspectingUser.habits.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-center text-xs text-[#8A8D93]">
                    No habits created yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {inspectingUser.habits.map((habit: any) => (
                      <div
                        key={habit._id}
                        className="p-4 rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-white">{habit.name}</span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#A63D46]/20 text-[#A63D46] border border-[#A63D46]/30">
                              {habit.category}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#141416] text-[#8A8D93] border border-[#2C2D31]">
                              {habit.schedule?.frequency || 'Daily'}
                            </span>
                          </div>
                          {habit.description && (
                            <p className="text-xs text-[#8A8D93]">{habit.description}</p>
                          )}
                          <div className="flex items-center gap-3 text-[11px] text-[#8A8D93]">
                            <span>
                              Schedule: {habit.schedule?.startTime || '06:00'} - {habit.schedule?.endTime || '23:59'}
                            </span>
                            {habit.schedule?.frequency === 'Weekly' && habit.schedule?.daysOfWeek?.length > 0 && (
                              <span>Days: {habit.schedule.daysOfWeek.join(', ')}</span>
                            )}
                            {habit.schedule?.frequency === 'Monthly' && habit.schedule?.monthlyDay && (
                              <span>Day of month: {habit.schedule.monthlyDay}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 text-xs">
                          <div className="flex items-center gap-1 text-[#A63D46] font-bold">
                            <Flame className="h-3.5 w-3.5" />
                            <span>{habit.streak || 0} streak</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              habit.isActive !== false
                                ? 'bg-[#32D296]/20 text-[#32D296] border border-[#32D296]/30'
                                : 'bg-[#141416] text-[#8A8D93] border border-[#2C2D31]'
                            }`}
                          >
                            {habit.isActive !== false ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Proof Submissions */}
              <div>
                <h4 className="text-sm font-bold font-serif text-white mb-3 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#A63D46]" />
                  <span>Recent Proof Submissions</span>
                </h4>

                {!inspectingUser.proofs || inspectingUser.proofs.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-center text-xs text-[#8A8D93]">
                    No proofs submitted yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {inspectingUser.proofs.map((proof: any) => (
                      <div
                        key={proof._id}
                        className="p-3 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-bold text-white">
                            {proof.habit?.name || 'Habit Proof'}
                          </span>
                          <span className="text-[#8A8D93] ml-2">
                            {new Date(proof.createdAt).toLocaleDateString()}
                          </span>
                          {proof.note && (
                            <p className="text-[11px] text-[#8A8D93] italic mt-0.5">
                              &ldquo;{proof.note}&rdquo;
                            </p>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            proof.status === 'approved'
                              ? 'bg-[#32D296]/20 text-[#32D296] border border-[#32D296]/30'
                              : proof.status === 'rejected'
                              ? 'bg-[#A63D46]/20 text-[#A63D46] border border-[#A63D46]/30'
                              : 'bg-[#FFB547]/20 text-[#FFB547] border border-[#FFB547]/30'
                          }`}
                        >
                          {proof.status ? proof.status.toUpperCase() : 'PENDING'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#2C2D31] bg-[#0B0B0C] flex items-center justify-between">
              <button
                onClick={() => handleToggleStatus(inspectingUser.user._id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                  inspectingUser.user?.isActive
                    ? 'bg-[#A63D46]/15 text-[#A63D46] border border-[#A63D46]/40 hover:bg-[#A63D46] hover:text-white'
                    : 'bg-[#32D296]/15 text-[#32D296] border border-[#32D296]/40 hover:bg-[#32D296] hover:text-black'
                }`}
              >
                {inspectingUser.user?.isActive ? 'Deactivate User Account' : 'Activate User Account'}
              </button>

              <button
                onClick={() => setInspectingUser(null)}
                className="px-5 py-2 rounded-xl bg-[#A63D46] text-white text-xs font-bold hover:bg-[#B64B54] transition"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
