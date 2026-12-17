'use client';

import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

interface DashboardWeeklyChartProps {
  data: Array<{ date?: string; dayName: string; completed: number }>;
}

const DashboardWeeklyChart: React.FC<DashboardWeeklyChartProps> = React.memo(({ data }) => {
  return (
    <div className="h-44 w-full pt-1">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="completionGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#A63D46" stopOpacity={0.4} />
              <stop offset="95%" stopColor="#A63D46" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#2C2D31" strokeOpacity={0.6} />
          <XAxis dataKey="dayName" stroke="#8A8D93" fontSize={10} tickLine={false} />
          <YAxis allowDecimals={false} stroke="#8A8D93" fontSize={10} tickLine={false} />
          <Tooltip
            contentStyle={{
              backgroundColor: '#141416',
              borderRadius: '12px',
              border: '1px solid #2C2D31',
              boxShadow: '0 8px 24px -2px rgba(0, 0, 0, 0.7)',
              fontSize: '11px',
              color: '#FFFFFF',
            }}
            itemStyle={{ color: '#A63D46' }}
          />
          <Area
            type="monotone"
            dataKey="completed"
            name="Completions"
            stroke="#A63D46"
            strokeWidth={2}
            fillOpacity={1}
            fill="url(#completionGrad)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
});

DashboardWeeklyChart.displayName = 'DashboardWeeklyChart';

export default DashboardWeeklyChart;
