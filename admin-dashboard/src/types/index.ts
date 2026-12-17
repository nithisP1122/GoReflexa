export type AdminPrivilegedRole = 'admin' | 'super_admin' | 'developer';

export interface AdminUser {
  id: string;
  name: string;
  username: string;
  email: string;
  role: AdminPrivilegedRole;
  avatar?: string;
}

export interface PlatformUser {
  _id: string;
  name: string;
  username: string;
  email: string;
  role: 'user' | 'admin';
  avatar?: string;
  bio?: string;
  xp: number;
  level: number;
  honorPoints: number;
  isActive: boolean;
  createdAt: string;
}

export interface PlatformHabit {
  _id: string;
  user: PlatformUser;
  name: string;
  description?: string;
  category: string;
  schedule: {
    frequency: 'daily' | 'weekly' | 'monthly';
    daysOfWeek: string[];
    monthlyDates: number[];
    startTime: string;
    endTime: string;
    startDate: string;
    endDate?: string | null;
  };
  currentStreak: number;
  longestStreak: number;
  totalCompletions: number;
  createdAt: string;
}

export interface PlatformProof {
  _id: string;
  user: PlatformUser;
  habit: { _id: string; name: string; category: string };
  completion?: { date: string; xpAwarded: number; completedAt: string };
  proofType: 'photo' | 'note' | 'video';
  mediaUrl?: string;
  note?: string;
  fileSize?: number;
  mimeType?: string;
  createdAt: string;
}

export interface PlatformAchievement {
  _id: string;
  key: string;
  title: string;
  description: string;
  icon: string;
  category: string;
  criteriaType: string;
  targetValue: number;
  xpReward: number;
  isActive: boolean;
}

export interface PlatformReward {
  _id: string;
  title: string;
  description: string;
  costXP: number;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  category: 'badge' | 'perk' | 'theme' | 'title';
  isActive: boolean;
}

export interface AdminDashboardData {
  stats: {
    totalUsers: number;
    activeUsers: number;
    totalHabits: number;
    totalCompletions: number;
    todayCompletions: number;
    totalProofs: number;
    todayProofs: number;
    totalAchievements: number;
    totalRewards: number;
  };
  chartTrend: Array<{ date: string; completions: number; signups: number }>;
  recentProofs: PlatformProof[];
  recentUsers: PlatformUser[];
}
