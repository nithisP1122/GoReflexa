/**
 * Media URL utility for GoReflexa Admin Dashboard
 * Resolves uploaded media (avatars, covers, proof media)
 * against backend server host to prevent 404s and support production deployment.
 */

export const getServerBaseUrl = (): string => {
  const envUrl = process.env.NEXT_PUBLIC_SERVER_URL;
  if (envUrl && envUrl.trim() && !envUrl.includes('localhost')) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (apiUrl && apiUrl.trim() && !apiUrl.includes('localhost')) {
    return apiUrl.trim().replace(/\/api\/?$/, '');
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'admin.goreflexa.com' ||
      window.location.hostname === 'app.goreflexa.com' ||
      window.location.hostname.endsWith('goreflexa.com'))
  ) {
    return 'https://api.goreflexa.com';
  }
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  if (apiUrl && apiUrl.trim()) {
    return apiUrl.trim().replace(/\/api\/?$/, '');
  }
  return 'http://localhost:5000';
};

export const getMediaUrl = (url?: string | null): string => {
  if (!url || typeof url !== 'string' || !url.trim()) {
    return '';
  }
  const clean = url.trim();
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:') ||
    clean.startsWith('blob:')
  ) {
    return clean;
  }
  const base = getServerBaseUrl();
  const normalizedPath = clean.startsWith('/') ? clean : `/${clean}`;
  return `${base}${normalizedPath}`;
};

/**
 * Neutral grey profile default avatar with a clean person icon.
 */
export const getDefaultAvatar = (_name?: string): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <rect width="128" height="128" rx="64" fill="#2E3036"/>
    <circle cx="64" cy="48" r="21" fill="#9CA3AF"/>
    <path d="M26 112c0-21 17-36 38-36s38 15 38 36" fill="#9CA3AF"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};
