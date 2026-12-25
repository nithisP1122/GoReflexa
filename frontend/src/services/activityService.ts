import api from './api';
import { ActivityTimelineItem } from '../types';

export type ActivityFilter = 'all' | 'habits' | 'streaks' | 'honor_score' | 'social';

export interface ActivityTimelineResponse {
  activities: ActivityTimelineItem[];
  filter: ActivityFilter | string;
  page: number;
  limit: number;
  totalCount: number;
  hasMore: boolean;
  nextPage: number | null;
  timezone: string;
}

export const activityService = {
  async getTimeline(
    filter: ActivityFilter = 'all',
    page = 1,
    limit = 20
  ): Promise<ActivityTimelineResponse> {
    const res = await api.get('/activity', {
      params: { filter, page, limit },
      headers: { 'x-skip-cache': 'true' },
    });
    return res.data?.data || res.data;
  },
};
