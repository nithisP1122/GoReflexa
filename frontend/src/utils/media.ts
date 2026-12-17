/**
 * Media URL utility for GoReflexa
 * Resolves uploaded media (avatars, covers, message attachments, proof media)
 * against backend server host to prevent 404s in Next.js frontend and Android APK.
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
    (window.location.hostname === 'app.goreflexa.com' ||
      window.location.hostname === 'admin.goreflexa.com' ||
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
 * Returns a fast, bandwidth-optimized chat bubble thumbnail URL while preserving the
 * original full-resolution URL for Lightbox viewing.
 * - For Cloudinary image URLs without existing transforms, injects `f_auto,q_auto:good,w_<maxWidth>,c_limit`.
 * - Preserves animated GIFs, blob:/data: previews, and GridFS /api/storage/:id URLs untouched.
 */
export const getOptimizedChatThumbnailUrl = (
  url?: string | null,
  maxWidth = 640
): string => {
  const resolved = getMediaUrl(url);
  if (!resolved) return '';
  if (resolved.startsWith('blob:') || resolved.startsWith('data:')) {
    return resolved;
  }

  // Keep animated GIFs intact so animation frames are preserved
  const pathWithoutQuery = resolved.split('?')[0].toLowerCase();
  if (pathWithoutQuery.endsWith('.gif')) {
    return resolved;
  }

  // Inject responsive Cloudinary delivery transforms only when not already transformed
  const cloudinaryMarker = '/image/upload/';
  const markerIdx = resolved.indexOf(cloudinaryMarker);
  if (markerIdx !== -1 && resolved.includes('res.cloudinary.com')) {
    const afterMarker = resolved.slice(markerIdx + cloudinaryMarker.length);
    const firstSegment = afterMarker.split('/')[0] || '';
    const alreadyTransformed =
      firstSegment.includes('f_') ||
      firstSegment.includes('q_') ||
      firstSegment.includes('w_') ||
      firstSegment.includes('c_');
    if (!alreadyTransformed) {
      const clampedWidth = Math.max(160, Math.min(1200, Math.round(maxWidth)));
      return `${resolved.slice(0, markerIdx + cloudinaryMarker.length)}f_auto,q_auto:good,w_${clampedWidth},c_limit/${afterMarker}`;
    }
  }

  return resolved;
};

/**
 * Neutral grey profile default avatar with a clean person icon.
 * Used consistently across Profile, Friends, Messages, Huddles, and Notifications
 * whenever a user has not uploaded a custom profile picture.
 */
export const getDefaultAvatar = (_name?: string): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <rect width="128" height="128" rx="64" fill="#2E3036"/>
    <circle cx="64" cy="48" r="21" fill="#9CA3AF"/>
    <path d="M26 112c0-21 17-36 38-36s38 15 38 36" fill="#9CA3AF"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const getDefaultCover = (): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400">
    <defs>
      <linearGradient id="coverGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#251A1D"/>
        <stop offset="50%" stop-color="#1C1D22"/>
        <stop offset="100%" stop-color="#141519"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="400" fill="url(#coverGrad)"/>
    <circle cx="100" cy="50" r="180" fill="#A63D46" fill-opacity="0.08"/>
    <circle cx="1100" cy="350" r="220" fill="white" fill-opacity="0.03"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};
