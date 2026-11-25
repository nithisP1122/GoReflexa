'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import { PlatformHabit } from '../../types';
import { Flame, Search } from 'lucide-react';

export default function AdminHabitsPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [habits, setHabits] = useState<PlatformHabit[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [frequencyFilter, setFrequencyFilter] = useState('All');

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadHabits = async () => {
    try {
      setLoading(true);
      const res = await adminService.getHabits({
        page,
        limit: 15,
        search: search || undefined,
        frequency: frequencyFilter !== 'All' ? frequencyFilter : undefined,
      });

      if (res.success && res.data) {
        setHabits(res.data.habits || []);
        setTotalPages(res.data.pagination?.pages || 1);
      }
    } catch (err) {
      console.error('Failed to load habits:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadHabits();
    }
  }, [isAuthenticated, page, search, frequencyFilter]);

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#FFFFFF] flex flex-col font-sans">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          <div className="border-b border-[#2C2D31] pb-4">
            <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-[#FFFFFF]">Habit Oversight</h1>
            <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
              Inspect user habits, scheduling configurations, and completion performance.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-3xl border border-[#2C2D31] bg-[#141416] p-4 shadow-xs">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8D93]" />
              <input
                type="text"
                placeholder="Search habit title..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] pl-9 pr-3 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
              />
            </div>

            <select
              value={frequencyFilter}
              onChange={(e) => {
                setFrequencyFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-2xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
            >
              <option value="All">All Frequencies</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[#2C2D31] bg-[#141416] shadow-xs">
            {loading ? (
              <div className="flex py-12 justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2C2D31] bg-[#141416] text-[#8A8D93] font-semibold uppercase">
                    <tr>
                      <th className="px-5 py-3.5">Habit Title</th>
                      <th className="px-5 py-3.5">User</th>
                      <th className="px-5 py-3.5">Category</th>
                      <th className="px-5 py-3.5">Frequency & Schedule</th>
                      <th className="px-5 py-3.5">Streak</th>
                      <th className="px-5 py-3.5">Total Done</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2C2D31]">
                    {habits.map((h) => (
                      <tr key={h._id} className="hover:bg-[#141416] transition">
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-[#FFFFFF]">{h.name}</p>
                          {h.description && (
                            <p className="text-[11px] text-[#8A8D93] truncate max-w-xs">{h.description}</p>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#FFFFFF]">{h.user?.name || 'Unknown'}</p>
                          <p className="text-[10px] text-[#8A8D93]">{h.user?.email}</p>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="rounded-md bg-[#1A1A1D] px-2 py-0.5 text-[11px] font-semibold text-[#A63D46] border border-[#2C2D31]">
                            {h.category}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-[#8A8D93]">
                          <span className="capitalize font-semibold text-[#FFFFFF]">{h.schedule.frequency}</span>
                          <span className="text-[#8A8D93] block text-[10px]">
                            {h.schedule.startTime} - {h.schedule.endTime}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center space-x-1 text-[#FFB547] font-bold">
                            <Flame className="h-3.5 w-3.5 fill-[#FFB547]" />
                            <span>{h.currentStreak || 0}d</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-bold text-[#FFFFFF]">
                          {h.totalCompletions || 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[#2C2D31] px-5 py-3 text-xs text-[#8A8D93]">
              <span>Page {page} of {totalPages}</span>
              <div className="flex space-x-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-xl border border-[#2C2D31] px-3 py-1 font-semibold disabled:opacity-40 hover:bg-[#141416]"
                >
                  Previous
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-xl border border-[#2C2D31] px-3 py-1 font-semibold disabled:opacity-40 hover:bg-[#141416]"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
