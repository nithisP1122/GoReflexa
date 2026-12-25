import axios from 'axios';

/**
 * Normalizes API base URL:
 * - Trims whitespace
 * - Strips trailing slashes
 * - Ensures exactly one /api suffix
 */
export const resolveApiBaseUrl = (rawUrl?: string): string => {
  const fallback = 'http://localhost:5000/api';
  if (!rawUrl || typeof rawUrl !== 'string') {
    return fallback;
  }
  let trimmed = rawUrl.trim();
  if (!trimmed) {
    return fallback;
  }
  trimmed = trimmed.replace(/\/+$/, '');
  if (trimmed.endsWith('/api')) {
    return trimmed;
  }
  if (/\/api(?:\/.*)?$/.test(trimmed)) {
    return trimmed.replace(/\/api(?:\/.*)?$/, '/api');
  }
  return `${trimmed}/api`;
};

const getBaseUrl = (): string => {
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envUrl && !envUrl.includes('localhost')) {
    return resolveApiBaseUrl(envUrl);
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'app.goreflexa.com' ||
      window.location.hostname.endsWith('goreflexa.com'))
  ) {
    return 'https://api.goreflexa.com/api';
  }
  return resolveApiBaseUrl(envUrl || 'http://localhost:5000/api');
};

interface CacheEntry {
  timestamp: number;
  data: any;
  status: number;
  statusText: string;
  headers: any;
}

const cacheMap = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<any>>();
const CACHE_TTL_MS = 10000; // 10 seconds safe per-token TTL for non-sensitive idempotent GET requests
const MAX_CACHE_ENTRIES = 120;

const cloneResponseData = (data: any) => {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(data);
    } catch {
      // fall through
    }
  }
  return data;
};

/**
 * Clears the API cache. If pattern is provided, only matching keys are cleared.
 */
export const clearApiCache = (pattern?: string | RegExp): void => {
  if (!pattern) {
    cacheMap.clear();
    return;
  }
  for (const key of Array.from(cacheMap.keys())) {
    if (typeof pattern === 'string' ? key.includes(pattern) : pattern.test(key)) {
      cacheMap.delete(key);
    }
  }
};

const API_BASE_URL = getBaseUrl();

// Resolve default native adapter for this runtime (XHR/Fetch in browser, HTTP in node)
const getNativeAdapter = () => {
  return typeof axios.getAdapter === 'function'
    ? axios.getAdapter(axios.defaults.adapter)
    : (axios.defaults.adapter as any);
};

const LIVE_ENDPOINTS = [
  '/messages',
  '/notifications',
  '/calls',
  '/alarms',
  '/friends',
  '/social/notes',
  '/social/feed',
  '/social/user/',
  '/communities',
  '/profile/',
];

const isLiveEndpoint = (url?: string): boolean => {
  if (!url) return false;
  return LIVE_ENDPOINTS.some((prefix) => url.includes(prefix));
};

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  adapter: async (config) => {
    const method = (config.method || 'get').toLowerCase();
    const nativeAdapter = getNativeAdapter();

    // Mutations invalidate cached GET data immediately and pass directly to native adapter
    if (['post', 'put', 'patch', 'delete'].includes(method)) {
      clearApiCache();
      return nativeAdapter(config);
    }

    const skipCache =
      config.headers?.['x-skip-cache'] === 'true' ||
      config.headers?.['X-Skip-Cache'] === 'true' ||
      config.headers?.['cache-control'] === 'no-cache' ||
      isLiveEndpoint(config.url);

    // Strip internal cache-control hints before sending over the network to avoid unnecessary CORS preflight failures
    if (config.headers) {
      delete config.headers['x-skip-cache'];
      delete config.headers['X-Skip-Cache'];
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('token') || '' : '';
    const cacheKey = `${method}:${config.url}:${JSON.stringify(config.params || {})}:${token.slice(-10)}`;

    if (!skipCache) {
      const cached = cacheMap.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return {
          data: cloneResponseData(cached.data),
          status: cached.status,
          statusText: cached.statusText,
          headers: cached.headers,
          config,
          request: {},
        };
      }
    }

    // Always deduplicate identical in-flight GET requests (unless caller attached AbortSignal)
    if (!config.signal && inFlightRequests.has(cacheKey)) {
      return inFlightRequests.get(cacheKey);
    }

    const requestPromise = nativeAdapter(config)
      .then((response: any) => {
        if (!skipCache && response.status >= 200 && response.status < 300) {
          if (cacheMap.size >= MAX_CACHE_ENTRIES) {
            const oldest = cacheMap.keys().next().value;
            if (oldest) cacheMap.delete(oldest);
          }
          cacheMap.set(cacheKey, {
            timestamp: Date.now(),
            data: response.data,
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
          });
        }
        return response;
      })
      .finally(() => {
        if (!config.signal) {
          inFlightRequests.delete(cacheKey);
        }
      });

    if (!config.signal) {
      inFlightRequests.set(cacheKey, requestPromise);
    }
    return requestPromise;
  },
});

api.interceptors.request.use(
  (config) => {
    // Sanitize config.url to avoid any leading/trailing spaces or duplicate /api prefixes
    if (config.url && typeof config.url === 'string') {
      config.url = config.url.trim();

      if (config.url.startsWith('/api/')) {
        config.url = config.url.substring(4);
      } else if (config.url === '/api') {
        config.url = '/';
      }

      if (
        !config.url.startsWith('/') &&
        !config.url.startsWith('http://') &&
        !config.url.startsWith('https://')
      ) {
        config.url = `/${config.url}`;
      }
    }

    // Let the browser set multipart/form-data with boundary for FormData uploads
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      if (config.headers) {
        delete config.headers['Content-Type'];
        delete config.headers['content-type'];
      }
    }

    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token.trim()}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (typeof window !== 'undefined' && error.response && error.response.status === 401) {
      // Don't auto-redirect if we are already on auth or public invite preview pages
      const path = window.location.pathname;
      if (
        !path.startsWith('/login') &&
        !path.startsWith('/register') &&
        !path.startsWith('/forgot-password') &&
        !path.startsWith('/verify-otp') &&
        !path.startsWith('/change-password') &&
        !path.startsWith('/communities/join/') &&
        path !== '/'
      ) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

export default api;
