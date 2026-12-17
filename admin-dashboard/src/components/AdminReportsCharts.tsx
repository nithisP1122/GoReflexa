'use client';

import React from 'react';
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

const COLORS = ['#A63D46', '#32D296', '#FFB547', '#6C8EEF', '#B64B54', '#8A8D93'];

interface AdminReportsChartsProps {
  categoryDistribution: Array<{ _id: string; count: number }>;
  proofTypeDistribution: Array<{ _id: string; count: number }>;
}

const AdminReportsCharts: React.FC<AdminReportsChartsProps> = React.memo(
  ({ categoryDistribution, proofTypeDistribution }) => {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Category popularity */}
        <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs">
          <h3 className="text-base font-bold font-serif text-[#FFFFFF] border-b border-[#2C2D31] pb-3">
            Habits by Category
          </h3>
          <div className="h-64 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryDistribution.map((c) => ({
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
                    backgroundColor: '#141416',
                    borderRadius: '16px',
                    border: '1px solid #2C2D31',
                    fontSize: '12px',
                    color: '#FFFFFF',
                  }}
                  itemStyle={{ color: '#FFFFFF' }}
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
                  data={proofTypeDistribution.map((p) => ({
                    name: `${String(p._id || 'unknown').toUpperCase()} Proofs`,
                    value: p.count,
                  }))}
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label
                  dataKey="value"
                >
                  {proofTypeDistribution.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#141416',
                    borderRadius: '16px',
                    border: '1px solid #2C2D31',
                    fontSize: '12px',
                    color: '#FFFFFF',
                  }}
                  itemStyle={{ color: '#FFFFFF' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  }
);

AdminReportsCharts.displayName = 'AdminReportsCharts';

export default AdminReportsCharts;
