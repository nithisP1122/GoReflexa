'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Flame,
  Award,
  Image as ImageIcon,
  MessageCircle,
  Heart,
  Users,
  UserCheck,
  Calendar,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
  Bell,
  LayoutGrid,
  Compass,
  Clock,
} from 'lucide-react';
import { activityService, ActivityFilter } from '../../services/activityService';
import { ActivityTimelineItem } from '../../types';

interface ActivityTimelineProps {
  timezone?: string;
}

const FILTER_OPTIONS: { key: ActivityFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'habits', label: 'Habits' },
  { key: 'streaks', label: 'Streaks' },
  { key: 'honor_score', label: 'Honor Score' },
  { key: 'social', label: 'Social' },
];

function getLocalDateStr(dateInput: string | Date, timezone: string): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch {
    // fallback
  }
  return d.toISOString().split('T')[0];
}

function formatReadableDate(dateInput: string | Date, timezone: string): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return d.toDateString();
  }
}

function formatTimeOrDate(dateInput: string | Date, isTodayOrYesterday: boolean, timezone: string): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  try {
    if (isTodayOrYesterday) {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(d);
    }
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}

function getActivityIcon(item: ActivityTimelineItem) {
  switch (item.category) {
    case 'habit':
      if (item.actionType.includes('schedule') || item.actionType.includes('created')) {
        return <Calendar className="h-4 w-4 text-[#174F4B]" />;
      }
      return <CheckCircle2 className="h-4 w-4 text-[#174F4B]" />;
    case 'streak':
      return <Flame className="h-4 w-4 text-[#174F4B]" />;
    case 'honor_score':
      return <Award className="h-4 w-4 text-[#174F4B]" />;
    case 'social':
      if (item.actionType === 'post_liked') return <Heart className="h-4 w-4 text-[#174F4B]" />;
      if (item.actionType === 'comment_made') return <MessageCircle className="h-4 w-4 text-[#174F4B]" />;
      if (item.actionType === 'new_follower') return <Users className="h-4 w-4 text-[#174F4B]" />;
      return <ImageIcon className="h-4 w-4 text-[#174F4B]" />;
    case 'account':
      return <UserCheck className="h-4 w-4 text-[#174F4B]" />;
    case 'platform':
    default:
      if (item.actionType === 'huddle_invite') return <Compass className="h-4 w-4 text-[#174F4B]" />;
      return <Bell className="h-4 w-4 text-[#174F4B]" />;
  }
}

export const ActivityTimeline: React.FC<ActivityTimelineProps> = ({
  timezone = 'Asia/Kolkata',
}) => {
  const router = useRouter();
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [items, setItems] = useState<ActivityTimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadActivities = useCallback(
    async (nextFilter: ActivityFilter, nextPage: number, append: boolean) => {
      try {
        if (append) setLoadingMore(true);
        else setLoading(true);
        setError(null);

        const res = await activityService.getTimeline(nextFilter, nextPage, 20);
        const incoming = res.activities || [];
        setHasMore(Boolean(res.hasMore));
        setPage(res.page || nextPage);

        setItems((prev) => {
          const base = append ? [...prev, ...incoming] : incoming;
          const seen = new Set<string>();
          return base.filter((it) => {
            if (seen.has(it._id)) return false;
            seen.add(it._id);
            return true;
          });
        });
      } catch (err: any) {
        setError(err?.response?.data?.message || 'Unable to load activity timeline.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    loadActivities(filter, 1, false);
  }, [filter, loadActivities]);

  const groupedSections = useMemo(() => {
    const now = new Date();
    const todayStr = getLocalDateStr(now, timezone);
    const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayStr = getLocalDateStr(yesterdayDate, timezone);

    const todayItems: ActivityTimelineItem[] = [];
    const yesterdayItems: ActivityTimelineItem[] = [];
    const earlierItems: ActivityTimelineItem[] = [];

    for (const item of items) {
      const dStr = item.localDate || getLocalDateStr(item.occurredAt, timezone);
      if (dStr === todayStr) {
        todayItems.push(item);
      } else if (dStr === yesterdayStr) {
        yesterdayItems.push(item);
      } else {
        earlierItems.push(item);
      }
    }

    const sections: Array<{
      key: string;
      heading: string;
      isRecent: boolean;
      items: ActivityTimelineItem[];
    }> = [];

    if (todayItems.length > 0) {
      sections.push({
        key: 'today',
        heading: `Today, ${formatReadableDate(now, timezone)}`,
        isRecent: true,
        items: todayItems,
      });
    }
    if (yesterdayItems.length > 0) {
      sections.push({
        key: 'yesterday',
        heading: `Yesterday, ${formatReadableDate(yesterdayDate, timezone)}`,
        isRecent: true,
        items: yesterdayItems,
      });
    }
    if (earlierItems.length > 0) {
      sections.push({
        key: 'earlier',
        heading: 'Earlier',
        isRecent: false,
        items: earlierItems,
      });
    }
    return sections;
  }, [items, timezone]);

  return (
    <div
      data-testid="profile-activity-timeline"
      className="bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] shadow-xs overflow-hidden mb-8"
    >
      {/* Header matching Reference Image 2 with Subtle Mountain Accent */}
      <div className="relative px-5 pt-5 pb-4 border-b border-[#E3DDD0] bg-gradient-to-br from-[#FAF7F0] via-[#F5F0E6] to-[#DCE7DF]/65 overflow-hidden">
        {/* Subtle Mountain Silhouette */}
        <svg
          viewBox="0 0 360 90"
          preserveAspectRatio="none"
          className="absolute right-0 bottom-0 h-20 w-56 opacity-25 pointer-events-none"
          aria-hidden="true"
        >
          <path d="M 0 90 L 85 28 L 160 66 L 245 14 L 360 90 Z" fill="#174F4B" />
          <path d="M 110 90 L 210 38 L 360 90 Z" fill="#1F635D" opacity="0.65" />
        </svg>

        <div className="relative z-10 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#263746]">Activity</h2>
            <p className="text-xs sm:text-sm font-medium text-[#48565C] mt-0.5">
              Your journey, all in one place.
            </p>
          </div>
          <span
            className="h-9 w-9 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] flex items-center justify-center text-[#174F4B]"
            title="Filter activity"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </span>
        </div>

        {/* Category Filter Pills */}
        <div className="relative z-10 mt-4 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                data-testid={`activity-filter-${opt.key}`}
                onClick={() => setFilter(opt.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                    : 'bg-[#FAF7F0] border border-[#E3DDD0] text-[#263746] hover:border-[#174F4B]'
                }`}
              >
                {opt.key === 'habits' && <CheckCircle2 className="h-3.5 w-3.5" />}
                {opt.key === 'streaks' && <Flame className="h-3.5 w-3.5" />}
                {opt.key === 'honor_score' && <Award className="h-3.5 w-3.5" />}
                {opt.key === 'social' && <Users className="h-3.5 w-3.5" />}
                {opt.key === 'all' && <LayoutGrid className="h-3.5 w-3.5" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Vertical Connected Timeline */}
      <div className="p-4 sm:p-6 bg-[#F5F0E6]/60 space-y-6">
        {loading ? (
          <div className="py-12 text-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#174F4B] border-t-transparent mx-auto" />
            <p className="mt-2.5 text-xs font-semibold text-[#48565C]">Loading your activity...</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-6 text-center space-y-2">
            <p className="text-xs font-semibold text-[#263746]">{error}</p>
            <button
              type="button"
              onClick={() => loadActivities(filter, 1, false)}
              className="px-4 py-1.5 rounded-full bg-[#174F4B] text-[#FAF7F0] text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : groupedSections.length === 0 ? (
          <div
            data-testid="activity-empty-state"
            className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-10 text-center space-y-2.5"
          >
            <div className="h-12 w-12 rounded-2xl bg-[#DCE7DF] text-[#174F4B] flex items-center justify-center mx-auto">
              <Sparkles className="h-6 w-6" />
            </div>
            <p className="text-sm font-extrabold text-[#263746]">No activity recorded yet</p>
            <p className="text-xs font-medium text-[#48565C] max-w-xs mx-auto">
              Complete a scheduled habit, build your streak, update your profile, or share a post to see your timeline grow.
            </p>
          </div>
        ) : (
          groupedSections.map((section) => (
            <div key={section.key} className="space-y-3">
              <h3 className="text-sm font-extrabold text-[#263746] tracking-tight">
                {section.heading}
              </h3>

              <div className="relative pl-5 space-y-3">
                {/* Vertical connector line */}
                <div
                  className="absolute left-[7px] top-3 bottom-3 w-[1.5px] bg-[#C9D5CD]"
                  aria-hidden="true"
                />

                {section.items.map((item) => (
                  <div key={item._id} className="relative">
                    {/* Circular timeline marker */}
                    <span
                      className="absolute -left-[18px] top-5 h-3 w-3 rounded-full border-2 border-[#174F4B] bg-[#FAF7F0] z-10"
                      aria-hidden="true"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        if (item.url) {
                          router.push(item.url);
                        }
                      }}
                      className="w-full text-left rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B]/50 p-3.5 shadow-[0_2px_8px_-4px_rgba(38,55,70,0.06)] flex items-center gap-3 transition cursor-pointer"
                    >
                      <div className="h-10 w-10 rounded-xl bg-[#DCE7DF]/75 border border-[#C8D7CD] flex items-center justify-center shrink-0">
                        {getActivityIcon(item)}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] font-extrabold text-[#263746] truncate">
                            {item.title}
                          </p>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#48565C] shrink-0">
                            <Clock className="h-3 w-3 opacity-70" />
                            <span>
                              {formatTimeOrDate(item.occurredAt, section.isRecent, timezone)}
                            </span>
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className="text-xs font-medium text-[#48565C] line-clamp-2 leading-snug">
                            {item.description}
                          </p>
                          {item.badgeText ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#DCE7DF] border border-[#C8D7CD] text-[10.5px] font-bold text-[#174F4B] shrink-0">
                              {item.badgeText}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {item.url ? (
                        <ChevronRight className="h-4 w-4 text-[#48565C] shrink-0" />
                      ) : null}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}

        {hasMore && (
          <div className="pt-2 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => loadActivities(filter, page + 1, true)}
              className="inline-flex items-center gap-2 rounded-full bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] px-5 py-2 text-xs font-bold shadow-xs transition disabled:opacity-60 cursor-pointer"
            >
              {loadingMore ? 'Loading more...' : 'Load Earlier Activity'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
