import api from '../services/api';
import { User } from '../types';
import { AlarmItem } from '../services/alarmService';

export interface ShellBootstrapData {
  user: User;
  unreadMessagesCount: number;
  unreadNotificationsCount: number;
  hasOwnMoment: boolean;
  alarms: AlarmItem[];
}

const BOOTSTRAP_TTL_MS = 15_000;

let cachedData: ShellBootstrapData | null = null;
let cachedTokenKey = '';
let cachedAtMs = 0;
let inFlightPromise: Promise<ShellBootstrapData | null> | null = null;
let inFlightTokenKey = '';

function getCurrentTokenKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem('token') || '';
  } catch {
    return '';
  }
}

export function invalidateShellBootstrap(): void {
  cachedData = null;
  cachedTokenKey = '';
  cachedAtMs = 0;
  inFlightPromise = null;
  inFlightTokenKey = '';
}

/**
 * Single shared app-shell bootstrap request used across AuthProvider, Navbar,
 * MobileBottomNav, and AlarmManager so initial load issues 1 API call instead of 5-6.
 */
export async function getShellBootstrap(force = false): Promise<ShellBootstrapData | null> {
  if (typeof window === 'undefined') return null;
  const tokenKey = getCurrentTokenKey();
  if (!tokenKey) return null;

  const now = Date.now();
  if (
    !force &&
    cachedData &&
    cachedTokenKey === tokenKey &&
    now - cachedAtMs < BOOTSTRAP_TTL_MS
  ) {
    return cachedData;
  }

  if (!force && inFlightPromise && inFlightTokenKey === tokenKey) {
    return inFlightPromise;
  }

  inFlightTokenKey = tokenKey;
  inFlightPromise = api
    .get('/users/shell-bootstrap', { headers: { 'x-skip-cache': 'true' } })
    .then((res) => {
      const payload = res.data?.data;
      if (payload?.user) {
        const normalized: ShellBootstrapData = {
          user: payload.user,
          unreadMessagesCount: Number(payload.unreadMessagesCount || 0),
          unreadNotificationsCount: Number(payload.unreadNotificationsCount || 0),
          hasOwnMoment: Boolean(payload.hasOwnMoment),
          alarms: Array.isArray(payload.alarms) ? payload.alarms : [],
        };
        cachedData = normalized;
        cachedTokenKey = tokenKey;
        cachedAtMs = Date.now();
        return normalized;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      if (inFlightTokenKey === tokenKey) {
        inFlightPromise = null;
      }
    });

  return inFlightPromise;
}
