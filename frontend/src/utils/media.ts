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
    clean.startsWith('blob:') ||
    clean.startsWith('/images/')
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
  return getOptimizedImageVariantUrl(url, maxWidth);
};

const STORAGE_ALLOWED_WIDTHS = [240, 320, 480, 640, 720, 960, 1200];

function snapStorageWidth(requested: number): number {
  const clamped = Math.max(240, Math.min(1200, Math.round(requested)));
  for (const w of STORAGE_ALLOWED_WIDTHS) {
    if (w >= clamped) return w;
  }
  return 1200;
}

/**
 * Generates responsive, bandwidth-optimized WebP/AVIF thumbnail URLs for:
 * - Cloudinary hosted images (`f_auto,q_auto:good,w_<width>,c_limit`)
 * - MongoDB GridFS storage images (`/api/storage/<id>?w=<width>&fmt=webp`)
 * Always keeps animated GIFs, blob:/data: previews, and local SVG assets intact.
 */
export const getOptimizedImageVariantUrl = (
  url?: string | null,
  maxWidth = 720
): string => {
  const resolved = getMediaUrl(url);
  if (!resolved) return '';
  if (resolved.startsWith('blob:') || resolved.startsWith('data:')) {
    return resolved;
  }

  const pathWithoutQuery = resolved.split('?')[0].toLowerCase();
  if (pathWithoutQuery.endsWith('.gif') || pathWithoutQuery.endsWith('.svg')) {
    return resolved;
  }

  // 1. Cloudinary automatic WebP/AVIF + responsive width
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
    return resolved;
  }

  // 2. Backend GridFS /api/storage/:id responsive WebP resizing
  if (/\/api\/storage\/[a-f0-9]{24}$/i.test(pathWithoutQuery) && !resolved.includes('?')) {
    const snapped = snapStorageWidth(maxWidth);
    return `${resolved}?w=${snapped}&fmt=webp`;
  }

  return resolved;
};

export const getOptimizedFeedImageUrl = (url?: string | null, maxWidth = 720): string =>
  getOptimizedImageVariantUrl(url, maxWidth);

export const getOptimizedAvatarUrl = (url?: string | null): string =>
  getOptimizedImageVariantUrl(url, 240);

export const getVideoPosterUrl = (url?: string | null): string => {
  const resolved = getMediaUrl(url);
  if (!resolved) return '';
  if (resolved.includes('res.cloudinary.com') && resolved.includes('/video/upload/')) {
    return resolved
      .replace('/video/upload/', '/video/upload/so_0,f_auto,q_auto:good,w_720,c_limit/')
      .replace(/\.(mp4|mov|webm|m4v)(\?.*)?$/i, '.jpg$2');
  }
  return '';
};

/**
 * Neutral grey profile default avatar with a clean person icon.
 * Used consistently across Profile, Friends, Messages, Huddles, and Notifications
 * whenever a user has not uploaded a custom profile picture.
 */
export const getDefaultAvatar = (_name?: string): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <rect width="128" height="128" rx="64" fill="#DCE7DF"/>
    <circle cx="64" cy="48" r="21" fill="#174F4B" fill-opacity="0.72"/>
    <path d="M26 112c0-21 17-36 38-36s38 15 38 36" fill="#174F4B" fill-opacity="0.72"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const getDefaultCover = (): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400">
    <defs>
      <linearGradient id="coverGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#174F4B"/>
        <stop offset="55%" stop-color="#22635D"/>
        <stop offset="100%" stop-color="#DCE7DF"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="400" fill="url(#coverGrad)"/>
    <circle cx="140" cy="60" r="190" fill="#FAF7F0" fill-opacity="0.14"/>
    <circle cx="1080" cy="340" r="220" fill="#174F4B" fill-opacity="0.12"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};
