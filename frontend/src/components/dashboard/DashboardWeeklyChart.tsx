'use client';

import React, { useId, useMemo, useState } from 'react';

interface DashboardWeeklyChartProps {
  data: Array<{ date?: string; dayName: string; completed: number }>;
}

const CHART_WIDTH = 340;
const CHART_HEIGHT = 156;
const PAD_LEFT = 24;
const PAD_RIGHT = 12;
const PAD_TOP = 12;
const PAD_BOTTOM = 24;

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

const DashboardWeeklyChart: React.FC<DashboardWeeklyChartProps> = React.memo(({ data }) => {
  const gradId = useId().replace(/:/g, '');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const safeData = useMemo(
    () => (Array.isArray(data) && data.length > 0 ? data : [{ dayName: '', completed: 0 }]),
    [data]
  );

  const { maxVal, yTicks, points, linePath, areaPath, baselineY } = useMemo(() => {
    const rawMax = Math.max(...safeData.map((d) => Number(d.completed) || 0), 1);
    const step = Math.max(1, Math.ceil(rawMax / 3));
    const top = step * 3;
    const ticks = [0, step, step * 2, top];

    const plotW = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
    const plotH = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
    const base = PAD_TOP + plotH;

    const pts = safeData.map((item, idx) => {
      const ratioX = safeData.length > 1 ? idx / (safeData.length - 1) : 0.5;
      const val = Math.max(0, Number(item.completed) || 0);
      const ratioY = top > 0 ? val / top : 0;
      return {
        x: PAD_LEFT + ratioX * plotW,
        y: base - ratioY * plotH,
        dayName: item.dayName,
        completed: val,
      };
    });

    const line = buildSmoothPath(pts);
    const area =
      pts.length > 0
        ? `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${base.toFixed(1)} L ${pts[0].x.toFixed(1)} ${base.toFixed(1)} Z`
        : '';

    return { maxVal: top, yTicks: ticks, points: pts, linePath: line, areaPath: area, baselineY: base };
  }, [safeData]);

  const activePoint = activeIdx !== null && points[activeIdx] ? points[activeIdx] : null;

  return (
    <div
      className="relative h-44 w-full pt-1 select-none"
      onMouseLeave={() => setActiveIdx(null)}
    >
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
        role="img"
        aria-label="Weekly completions chart"
      >
        <defs>
          <linearGradient id={`completionGrad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#174F4B" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#174F4B" stopOpacity={0.02} />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const plotH = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
          const y = baselineY - (maxVal > 0 ? (tick / maxVal) * plotH : 0);
          return (
            <g key={tick}>
              <line
                x1={PAD_LEFT}
                y1={y}
                x2={CHART_WIDTH - PAD_RIGHT}
                y2={y}
                stroke="#DCE7DF"
                strokeOpacity={0.85}
                strokeDasharray="3 3"
              />
              <text
                x={PAD_LEFT - 6}
                y={y + 3}
                textAnchor="end"
                fill="#48565C"
                fontSize={10}
              >
                {tick}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill={`url(#completionGrad-${gradId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#174F4B"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {activePoint && (
          <line
            x1={activePoint.x}
            y1={PAD_TOP}
            x2={activePoint.x}
            y2={baselineY}
            stroke="#174F4B"
            strokeOpacity={0.25}
            strokeWidth={1}
          />
        )}

        {points.map((pt, idx) => (
          <g key={`${pt.dayName}-${idx}`}>
            <text
              x={pt.x}
              y={CHART_HEIGHT - 6}
              textAnchor="middle"
              fill="#48565C"
              fontSize={10}
            >
              {pt.dayName}
            </text>
            {activeIdx === idx && (
              <circle
                cx={pt.x}
                cy={pt.y}
                r={4}
                fill="#FAF7F0"
                stroke="#174F4B"
                strokeWidth={2.2}
              />
            )}
            <rect
              x={pt.x - 16}
              y={PAD_TOP}
              width={32}
              height={baselineY - PAD_TOP}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
            />
          </g>
        ))}
      </svg>

      {activePoint && (
        <div
          className="pointer-events-none absolute top-1 z-10 rounded-[14px] border border-[#E3DDD0] bg-[#FAF7F0] px-2.5 py-1.5 text-[11px] text-[#263746] shadow-[0_8px_24px_-4px_rgba(23,79,75,0.16)]"
          style={{
            left: `${Math.min(72, Math.max(8, (activePoint.x / CHART_WIDTH) * 100 - 12))}%`,
          }}
        >
          <p className="font-semibold leading-tight">{activePoint.dayName}</p>
          <p className="font-bold text-[#174F4B] leading-tight">
            Completions: {activePoint.completed}
          </p>
        </div>
      )}
    </div>
  );
});

DashboardWeeklyChart.displayName = 'DashboardWeeklyChart';

export default DashboardWeeklyChart;
