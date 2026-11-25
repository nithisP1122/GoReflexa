'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import { Award, Download } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

const COLORS = ['#A63D46', '#8A8D93', '#8A8D93', '#FFB547', '#A63D46', '#8A8D93'];

export default function AdminReportsPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [reports, setReports] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    const fetchReports = async () => {
      try {
        setLoading(true);
        const res = await adminService.getReports();
        if (res.success && res.data) {
          setReports(res.data);
        }
      } catch (err) {
        console.error('Failed to load reports:', err);
      } finally {
        setLoading(false);
      }
    };
    if (isAuthenticated) {
      fetchReports();
    }
  }, [isAuthenticated]);

  const handleExportCSV = () => {
    if (!reports?.topUsers) return;
    const headers = 'Name,Username,Email,Level,XP,HonorPoints\n';
    const rows = reports.topUsers
      .map((u: any) => `"${u.name}","${u.username}","${u.email}",${u.level},${u.xp},${u.honorPoints}`)
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `goreflexa_top_users_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#FFFFFF] flex flex-col font-sans">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2C2D31] pb-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-[#FFFFFF]">Reports & Analytics</h1>
              <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
                In-depth behavioral distributions, habit category popularity, and top consistency leaders.
              </p>
            </div>

            <button
              onClick={handleExportCSV}
              className="flex items-center space-x-2 rounded-xl border border-[#2C2D31] bg-[#141416] px-4 py-2.5 text-xs font-bold text-[#FFFFFF] shadow-xs hover:bg-[#141416] transition"
            >
              <Download className="h-4 w-4 text-[#A63D46]" />
              <span>Export Leaderboard CSV</span>
            </button>
          </div>

          {loading ? (
            <div className="flex py-12 justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
            </div>
          ) : (
            <>
              {/* Category Breakdown & Proof Breakdown Charts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Category popularity */}
                <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs">
                  <h3 className="text-base font-bold font-serif text-[#FFFFFF] border-b border-[#2C2D31] pb-3">
                    Habits by Category
                  </h3>
                  <div className="h-64 w-full pt-4">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={(reports?.categoryDistribution || []).map((c: any) => ({
                          name: c._id,
                          count: c.count,
                        }))}
                        layout="vertical"
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#2C2D31" />
                        <XAxis type="number" stroke="#8A8D93" fontSize={11} />
                        <YAxis type="category" dataKey="name" stroke="#8A8D93" fontSize={11} width={100} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#ffffff',
                            borderRadius: '16px',
                            border: '1px solid #2C2D31',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="count" name="Habits" fill="#A63D46" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Proof Type Breakdown */}
                <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs">
                  <h3 className="text-base font-bold font-serif text-[#FFFFFF] border-b border-[#2C2D31] pb-3">
                    Verification Mode Distribution
                  </h3>
                  <div className="h-64 w-full pt-4">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={(reports?.proofTypeDistribution || []).map((p: any) => ({
                            name: `${p._id.toUpperCase()} Proofs`,
                            value: p.count,
                          }))}
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          label
                          dataKey="value"
                        >
                          {(reports?.proofTypeDistribution || []).map((_: any, index: number) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#ffffff',
                            borderRadius: '16px',
                            border: '1px solid #2C2D31',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Top Users Leaderboard */}
              <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs">
                <div className="flex items-center justify-between border-b border-[#2C2D31] pb-4">
                  <div className="flex items-center space-x-2">
                    <Award className="h-5 w-5 text-[#FFB547]" />
                    <h3 className="text-base font-bold font-serif text-[#FFFFFF]">Top Disciplined Users</h3>
                  </div>
                  <span className="text-xs text-[#8A8D93]">Ranked by Lifetime Honor XP</span>
                </div>

                <div className="overflow-x-auto mt-4">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#141416] text-[#8A8D93] font-semibold uppercase border-b border-[#2C2D31]">
                      <tr>
                        <th className="px-4 py-3">Rank</th>
                        <th className="px-4 py-3">User</th>
                        <th className="px-4 py-3">Level</th>
                        <th className="px-4 py-3">Lifetime XP</th>
                        <th className="px-4 py-3">Honor Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2C2D31]">
                      {reports?.topUsers?.map((u: any, idx: number) => (
                        <tr key={u._id} className="hover:bg-[#141416] transition">
                          <td className="px-4 py-3 font-bold text-[#8A8D93]">#{idx + 1}</td>
                          <td className="px-4 py-3">
                            <span className="font-bold text-[#FFFFFF]">{u.name}</span>
                            <span className="text-[#8A8D93] block text-[10px]">@{u.username}</span>
                          </td>
                          <td className="px-4 py-3 font-bold text-[#A63D46]">Level {u.level || 1}</td>
                          <td className="px-4 py-3 font-semibold text-[#FFFFFF]">{u.xp} XP</td>
                          <td className="px-4 py-3 font-bold text-[#FFB547]">{u.honorPoints} HP</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
