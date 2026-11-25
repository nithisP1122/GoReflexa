'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import {
  Users,
  CheckCircle2,
  Clock,
  CheckSquare,
  TrendingUp,
  Activity,
  Radio,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';

export default function AdminDashboardPage() {
  const { admin, isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [data, setData] = useState<any>(null);
  const [dataLoading, setDataLoading] = useState(true);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadData = async () => {
    try {
      setDataLoading(true);
      const res = await adminService.getDashboardMetrics();
      if (res.success && res.data) {
        setData(res.data);
      }
    } catch (err) {
      console.error('Failed to load admin metrics:', err);
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadData();
    }
  }, [isAuthenticated]);

  if (isLoading || (!data && dataLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0B0C]">
        <div className="flex flex-col items-center space-y-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
          <p className="text-sm font-semibold text-[#8A8D93]">Loading GoReflexa Admin Overview...</p>
        </div>
      </div>
    );
  }

  const stats = data?.stats;

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col font-sans">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#2C2D31] pb-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-white">Dashboard Overview</h1>
              <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
                Progress overview and real-time operational summary statistics.
              </p>
            </div>

            <div className="flex items-center space-x-2 bg-[#141416] px-3 py-1.5 rounded-full border border-[#2C2D31] shadow-xs">
              <span className="flex h-2.5 w-2.5 rounded-full bg-[#32D296] animate-pulse" />
              <span className="text-xs font-semibold text-white">System Live & Connected</span>
            </div>
          </div>

          {/* Progress Overview & Summary Statistics Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {/* 1. Total Registered Users */}
            <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 shadow-xs">
              <div className="flex items-center justify-between text-[#8A8D93]">
                <span className="text-xs font-bold">Total Registered</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1A1A1D] text-[#A63D46] border border-[#2C2D31]">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-black text-white">{stats?.totalUsers || 0}</p>
              <p className="mt-1 text-[11px] text-[#8A8D93]">Registered user accounts</p>
            </div>

            {/* 2. Number of Currently Logged-in Users */}
            <div className="rounded-3xl border border-[#A63D46]/30 bg-[#141416] p-5 shadow-xs">
              <div className="flex items-center justify-between text-[#A63D46]">
                <span className="text-xs font-bold">Logged-in Users</span>
                <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-[#1A1A1D] text-[#32D296] border border-[#2C2D31] shadow-xs">
                  <Radio className="h-4 w-4 animate-pulse" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-black text-white">{stats?.loggedInUsers || 1}</p>
              <p className="mt-1 text-[11px] text-[#32D296] font-semibold flex items-center space-x-1">
                <span className="h-1.5 w-1.5 rounded-full bg-[#32D296] inline-block" />
                <span>Active in past 30m</span>
              </p>
            </div>

            {/* 3. Total Habits */}
            <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 shadow-xs">
              <div className="flex items-center justify-between text-[#8A8D93]">
                <span className="text-xs font-bold">Total Habits</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1A1A1D] text-white border border-[#2C2D31]">
                  <CheckSquare className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-black text-white">{stats?.totalHabits || 0}</p>
              <p className="mt-1 text-[11px] text-[#8A8D93]">Configured disciplines</p>
            </div>

            {/* 4. Completed Habits */}
            <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 shadow-xs">
              <div className="flex items-center justify-between text-[#8A8D93]">
                <span className="text-xs font-bold">Completed Habits</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1A1A1D] text-[#32D296] border border-[#2C2D31]">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-black text-[#32D296]">{stats?.completedHabits || 0}</p>
              <p className="mt-1 text-[11px] text-[#8A8D93]">Completed today</p>
            </div>

            {/* 5. Pending Habits */}
            <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 shadow-xs">
              <div className="flex items-center justify-between text-[#8A8D93]">
                <span className="text-xs font-bold">Pending Habits</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1A1A1D] text-[#FFB547] border border-[#2C2D31]">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-black text-[#FFB547]">{stats?.pendingHabits || 0}</p>
              <p className="mt-1 text-[11px] text-[#8A8D93]">Awaiting today&apos;s proof</p>
            </div>
          </div>

          {/* Overall Progress Rate Banner */}
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold font-serif text-white">Today&apos;s Platform Completion Rate</h3>
                <p className="text-xs text-[#8A8D93]">
                  Ratio of scheduled habits successfully verified today across all active users.
                </p>
              </div>
              <div className="text-right">
                <span className="text-2xl font-black text-[#A63D46]">{stats?.overallProgressPercent || 0}%</span>
                <span className="text-xs text-[#8A8D93] ml-1">completed</span>
              </div>
            </div>

            <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#1A1A1D] border border-[#2C2D31]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#A63D46] to-[#B64B54] transition-all duration-700"
                style={{ width: `${Math.min(100, stats?.overallProgressPercent || 0)}%` }}
              />
            </div>
          </div>

          {/* Overall Progress Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: 7-Day Completion Velocity */}
            <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-[#2C2D31] pb-4">
                <div>
                  <h3 className="text-base font-bold font-serif text-white">Daily Completion Volume</h3>
                  <p className="text-xs text-[#8A8D93]">Verified habit completions over the past 7 days</p>
                </div>
                <div className="flex items-center space-x-1 rounded-xl bg-[#1A1A1D] px-3 py-1 text-xs font-bold text-[#A63D46] border border-[#2C2D31]">
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>Velocity</span>
                </div>
              </div>

              <div className="h-64 w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.chartTrend || []}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2C2D31" />
                    <XAxis dataKey="date" stroke="#8A8D93" fontSize={11} tickLine={false} />
                    <YAxis allowDecimals={false} stroke="#8A8D93" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#141416',
                        borderRadius: '16px',
                        border: '1px solid #2C2D31',
                        fontSize: '12px',
                        color: '#FFFFFF',
                        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5)',
                      }}
                    />
                    <Bar dataKey="completions" name="Completions" fill="#A63D46" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: 7-Day Completion Rate Percentage Curve */}
            <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-[#2C2D31] pb-4">
                <div>
                  <h3 className="text-base font-bold font-serif text-white">Completion Rate Percentage</h3>
                  <p className="text-xs text-[#8A8D93]">Daily percentage of scheduled habits completed</p>
                </div>
                <div className="flex items-center space-x-1 rounded-xl bg-[#1A1A1D] px-3 py-1 text-xs font-bold text-[#8A8D93] border border-[#2C2D31]">
                  <Activity className="h-3.5 w-3.5 text-[#A63D46]" />
                  <span>Consistency</span>
                </div>
              </div>

              <div className="h-64 w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.chartTrend || []}>
                    <defs>
                      <linearGradient id="rateGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#A63D46" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#A63D46" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2C2D31" />
                    <XAxis dataKey="date" stroke="#8A8D93" fontSize={11} tickLine={false} />
                    <YAxis unit="%" stroke="#8A8D93" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#141416',
                        borderRadius: '16px',
                        border: '1px solid #2C2D31',
                        fontSize: '12px',
                        color: '#FFFFFF',
                        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5)',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="progressPercent"
                      name="Completion Rate (%)"
                      stroke="#A63D46"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#rateGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
