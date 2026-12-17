/**
 * Client-side chat image optimizer for GoReflexa (Web + Android Capacitor WebView).
 *
 * Goals:
 * 1. Resize oversized phone camera photos (e.g. 4000x3000 5–12 MB) down to crisp HD chat dimensions
 *    (max 1600px longest edge) so uploads finish 5–15x faster on mobile networks and never hit
 *    Vercel Serverless Functions' 4.5 MB request payload ceiling (413 FUNCTION_PAYLOAD_TOO_LARGE).
 * 2. Preserve animated GIFs untouched so animations never break.
 * 3. Skip unnecessary re-encoding for already-small images (<= 280 KB and <= 1600px) to save CPU.
 * 4. Gracefully fall back in non-DOM / headless test environments.
 */

export const SUPPORTED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // Accept up to 15 MB raw phone photos before compression
export const VERCEL_SAFE_UPLOAD_BYTES = Math.floor(3.8 * 1024 * 1024); // Stay safely under Vercel's 4.5 MB limit
export const SMALL_IMAGE_PASSTHROUGH_BYTES = 280 * 1024; // 280 KB
export const DEFAULT_MAX_IMAGE_DIMENSION = 1600;
export const DEFAULT_IMAGE_QUALITY = 0.82;

export interface ImagePolicyFile {
  type: string;
  size: number;
  name?: string;
}

export interface ImageOptimizationPolicy {
  supported: boolean;
  isGif: boolean;
  exceedsRawLimit: boolean;
  exceedsServerlessLimit: boolean;
  shouldOptimize: boolean;
  reason: string;
}

export function evaluateImageOptimizationPolicy(file: ImagePolicyFile): ImageOptimizationPolicy {
  const mime = (file.type || '').toLowerCase();
  const supported = (SUPPORTED_IMAGE_MIME_TYPES as readonly string[]).includes(mime);
  const isGif = mime === 'image/gif';
  const exceedsRawLimit = file.size > MAX_RAW_IMAGE_BYTES;
  const exceedsServerlessLimit = file.size > VERCEL_SAFE_UPLOAD_BYTES;

  if (!supported) {
    return {
      supported: false,
      isGif,
      exceedsRawLimit,
      exceedsServerlessLimit,
      shouldOptimize: false,
      reason: 'unsupported-type',
    };
  }

  if (isGif) {
    return {
      supported: true,
      isGif: true,
      exceedsRawLimit,
      exceedsServerlessLimit,
      shouldOptimize: false,
      reason: exceedsServerlessLimit ? 'gif-too-large' : 'preserve-gif-animation',
    };
  }

  if (exceedsRawLimit) {
    return {
      supported: true,
      isGif: false,
      exceedsRawLimit: true,
      exceedsServerlessLimit: true,
      shouldOptimize: false,
      reason: 'exceeds-raw-limit',
    };
  }

  if (file.size <= SMALL_IMAGE_PASSTHROUGH_BYTES) {
    return {
      supported: true,
      isGif: false,
      exceedsRawLimit: false,
      exceedsServerlessLimit: false,
      shouldOptimize: false,
      reason: 'small-image-passthrough',
    };
  }

  return {
    supported: true,
    isGif: false,
    exceedsRawLimit: false,
    exceedsServerlessLimit,
    shouldOptimize: true,
    reason: exceedsServerlessLimit ? 'compress-for-serverless-limit' : 'compress-for-speed',
  };
}

export function computeTargetDimensions(
  width: number,
  height: number,
  maxDimension = DEFAULT_MAX_IMAGE_DIMENSION
): { width: number; height: number; resized: boolean } {
  if (width <= 0 || height <= 0 || maxDimension <= 0) {
    return { width: Math.max(0, width), height: Math.max(0, height), resized: false };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width, height, resized: false };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  };
}

export interface OptimizeImageOptions {
  maxDimension?: number;
  quality?: number;
  maxOutputBytes?: number;
}

export interface OptimizeImageResult {
  file: File;
  originalBytes: number;
  optimizedBytes: number;
  didOptimize: boolean;
  width?: number;
  height?: number;
  durationMs: number;
}

function renameWithExtension(filename: string, mime: string): string {
  const extMap: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'image/png': '.png',
  };
  const nextExt = extMap[mime];
  if (!nextExt) return filename || 'chat-image.jpg';
  const base = (filename || 'chat-image').replace(/\.[^.]+$/, '');
  return `${base}${nextExt}`;
}

async function decodeImageForCanvas(
  file: File
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // ignore
          }
        },
      };
    } catch {
      // Fall back to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode image'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mime, quality);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Optimizes a chat image before upload using browser Canvas APIs.
 * Keeps crisp HD visual quality while slashing upload payloads for fast delivery.
 */
export async function optimizeChatImage(
  file: File,
  options: OptimizeImageOptions = {}
): Promise<OptimizeImageResult> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_IMAGE_DIMENSION;
  const baseQuality = options.quality ?? DEFAULT_IMAGE_QUALITY;
  const maxOutputBytes = options.maxOutputBytes ?? VERCEL_SAFE_UPLOAD_BYTES;

  const policy = evaluateImageOptimizationPolicy(file);
  const elapsed = () =>
    Math.max(0, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt));

  if (!policy.shouldOptimize) {
    return {
      file,
      originalBytes: file.size,
      optimizedBytes: file.size,
      didOptimize: false,
      durationMs: elapsed(),
    };
  }

  // Non-browser environment guard (SSR / Node test harness)
  if (typeof document === 'undefined') {
    return {
      file,
      originalBytes: file.size,
      optimizedBytes: file.size,
      didOptimize: false,
      durationMs: elapsed(),
    };
  }

  let decoded: { source: CanvasImageSource; width: number; height: number; cleanup: () => void } | null = null;
  try {
    decoded = await decodeImageForCanvas(file);
    const { width: origW, height: origH } = decoded;
    if (origW <= 0 || origH <= 0) {
      return {
        file,
        originalBytes: file.size,
        optimizedBytes: file.size,
        didOptimize: false,
        durationMs: elapsed(),
      };
    }

    // Choose optimal output format:
    // - JPEG photos stay JPEG (fast hardware encode, universal support)
    // - WebP stays WebP
    // - Large PNGs try WebP first (preserves transparency + huge savings), falling back to JPEG if WebP unsupported
    const targetMime =
      file.type === 'image/jpeg'
        ? 'image/jpeg'
        : file.type === 'image/webp'
        ? 'image/webp'
        : 'image/webp';

    const attempts: Array<{ maxDim: number; quality: number; mime: string }> = [
      { maxDim: maxDimension, quality: baseQuality, mime: targetMime },
      { maxDim: maxDimension, quality: Math.max(0.65, baseQuality - 0.12), mime: targetMime },
      { maxDim: Math.min(maxDimension, 1280), quality: 0.72, mime: 'image/jpeg' },
      { maxDim: 1024, quality: 0.64, mime: 'image/jpeg' },
    ];

    let bestBlob: Blob | null = null;
    let bestWidth = origW;
    let bestHeight = origH;

    for (const attempt of attempts) {
      const dims = computeTargetDimensions(origW, origH, attempt.maxDim);
      const canvas = document.createElement('canvas');
      canvas.width = dims.width;
      canvas.height = dims.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) break;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (attempt.mime === 'image/jpeg') {
        ctx.fillStyle = '#0B0B0C';
        ctx.fillRect(0, 0, dims.width, dims.height);
      }
      ctx.drawImage(decoded.source, 0, 0, dims.width, dims.height);

      let blob = await canvasToBlob(canvas, attempt.mime, attempt.quality);
      // If browser returned PNG fallback when WebP was requested (older Safari), retry JPEG
      if (blob && attempt.mime === 'image/webp' && blob.type !== 'image/webp') {
        blob = await canvasToBlob(canvas, 'image/jpeg', attempt.quality);
      }

      if (blob && blob.size > 0) {
        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
          bestWidth = dims.width;
          bestHeight = dims.height;
        }
        if (blob.size <= maxOutputBytes) {
          break;
        }
      }
    }

    if (!bestBlob) {
      return {
        file,
        originalBytes: file.size,
        optimizedBytes: file.size,
        didOptimize: false,
        width: origW,
        height: origH,
        durationMs: elapsed(),
      };
    }

    // Keep original if optimization didn't shrink AND original is already safely below upload cap
    if (bestBlob.size >= file.size && file.size <= maxOutputBytes) {
      return {
        file,
        originalBytes: file.size,
        optimizedBytes: file.size,
        didOptimize: false,
        width: origW,
        height: origH,
        durationMs: elapsed(),
      };
    }

    const finalMime = bestBlob.type || 'image/jpeg';
    const optimizedFile = new File([bestBlob], renameWithExtension(file.name, finalMime), {
      type: finalMime,
      lastModified: Date.now(),
    });

    return {
      file: optimizedFile,
      originalBytes: file.size,
      optimizedBytes: optimizedFile.size,
      didOptimize: true,
      width: bestWidth,
      height: bestHeight,
      durationMs: elapsed(),
    };
  } catch {
    return {
      file,
      originalBytes: file.size,
      optimizedBytes: file.size,
      didOptimize: false,
      durationMs: elapsed(),
    };
  } finally {
    decoded?.cleanup();
  }
}
