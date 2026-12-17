'use client';

import React from 'react';
import { TrendingUp, Activity } from 'lucide-react';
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

interface ChartTrendPoint {
  date: string;
  completions: number;
  progressPercent: number;
}

const AdminDashboardCharts: React.FC<{ chartTrend: ChartTrendPoint[] }> = React.memo(({ chartTrend }) => {
  return (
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
            <BarChart data={chartTrend}>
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
            <AreaChart data={chartTrend}>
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
                name="Completion Rate %"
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
  );
});

AdminDashboardCharts.displayName = 'AdminDashboardCharts';

export default AdminDashboardCharts;
