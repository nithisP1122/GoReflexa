import axios from 'axios';

/**
 * Centralized API Base URL Resolver:
 * - Trims leading and trailing whitespace/newlines/tabs.
 * - Strips any trailing slashes.
 * - If it contains /api (e.g. https://api.goreflexa.com/api), does not append another /api.
 * - If it does not contain /api (e.g. https://api.goreflexa.com), appends it exactly once.
 * - Falls back safely to 'http://localhost:5000/api' if undefined or empty.
 */
export const resolveApiBaseUrl = (rawUrl?: string): string => {
  const fallback = 'http://localhost:5000/api';
  if (!rawUrl || typeof rawUrl !== 'string') {
    return fallback;
  }

  // 1. Trim all whitespace (spaces, newlines, tabs)
  let trimmed = rawUrl.trim();
  if (!trimmed) {
    return fallback;
  }

  // 2. Remove all trailing slashes
  trimmed = trimmed.replace(/\/+$/, '');

  // 3. If it ends with /api, return as is (do not append another /api)
  if (trimmed.endsWith('/api')) {
    return trimmed;
  }

  // 4. If it contains /api with trailing slashes or subpaths, normalize to /api
  if (/\/api(?:\/.*)?$/.test(trimmed)) {
    return trimmed.replace(/\/api(?:\/.*)?$/, '/api');
  }

  // 5. If it does not contain /api, append /api exactly once
  return `${trimmed}/api`;
};

const getAdminApiBaseUrl = (): string => {
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envUrl && !envUrl.includes('localhost')) {
    return resolveApiBaseUrl(envUrl);
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'admin.goreflexa.com' ||
      window.location.hostname.endsWith('goreflexa.com'))
  ) {
    return 'https://api.goreflexa.com/api';
  }
  return resolveApiBaseUrl(envUrl || 'http://localhost:5001/api');
};

export const API_BASE_URL = getAdminApiBaseUrl();

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Centralized request interceptor:
// Sanitizes endpoint path, prevents duplicate /api prefixes or whitespace, attaches auth token
api.interceptors.request.use(
  (config) => {
    if (config.url && typeof config.url === 'string') {
      config.url = config.url.trim();

      // If config.url already starts with /api/, strip the duplicate /api since baseURL already includes /api
      if (config.url.startsWith('/api/')) {
        config.url = config.url.substring(4);
      } else if (config.url === '/api') {
        config.url = '/';
      }

      // Ensure leading slash for relative endpoints
      if (
        !config.url.startsWith('/') &&
        !config.url.startsWith('http://') &&
        !config.url.startsWith('https://')
      ) {
        config.url = `/${config.url}`;
      }
    }

    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('admin_token');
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
      const path = window.location.pathname;
      if (!path.startsWith('/login')) {
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
