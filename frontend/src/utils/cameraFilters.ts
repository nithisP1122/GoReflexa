import {
  FaceLandmarkPoint,
  MakeupParams,
  renderMakeupOnCanvas,
} from './faceMakeupEngine';

export type CameraFilterId =
  | 'original'
  | 'beauty'
  | 'soft_makeup'
  | 'foundation'
  | 'blush'
  | 'lip_tint'
  | 'eyeliner'
  | 'eye_enhance'
  | 'dewy_glow'
  // Legacy aliases retained cleanly so existing callers/crops remain compatible
  | 'natural'
  | 'vintage'
  | 'warm'
  | 'cool'
  | 'bw'
  | 'cinematic'
  | 'bright'
  | 'soft';

export interface CameraFilterDefinition {
  id: CameraFilterId;
  label: string;
  cssFilter: string;
  accent: string;
  /** Optional subtle color wash overlay */
  overlayColor?: string;
  /** Facial landmark makeup parameters applied live & baked into saved photos */
  makeup?: MakeupParams;
}

export const CAMERA_FILTERS: CameraFilterDefinition[] = [
  {
    id: 'original',
    label: 'Original',
    cssFilter: 'none',
    accent: '#48565C',
  },
  {
    id: 'beauty',
    label: 'Natural Beauty',
    cssFilter: 'brightness(1.04) contrast(1.02) saturate(1.04)',
    accent: '#E9B59F',
    makeup: {
      skinSmooth: 0.28,
      skinToneAlpha: 0.05,
      skinToneColor: 'rgba(246, 214, 190, 1)',
      blushAlpha: 0.1,
      blushColor: 'rgba(232, 128, 138, 1)',
      eyeBright: 0.16,
      glowAlpha: 0.12,
    },
  },
  {
    id: 'soft_makeup',
    label: 'Soft Makeup',
    cssFilter: 'brightness(1.04) contrast(1.03) saturate(1.07)',
    accent: '#E07C92',
    makeup: {
      skinSmooth: 0.24,
      skinToneAlpha: 0.09,
      skinToneColor: 'rgba(244, 206, 178, 1)',
      blushAlpha: 0.26,
      blushColor: 'rgba(226, 102, 128, 1)',
      lipAlpha: 0.34,
      lipColor: 'rgba(188, 66, 92, 1)',
      eyelinerAlpha: 0.42,
      eyeBright: 0.22,
      glowAlpha: 0.16,
    },
  },
  {
    id: 'foundation',
    label: 'Foundation',
    cssFilter: 'brightness(1.03) contrast(1.04) saturate(1.02)',
    accent: '#D8A47F',
    makeup: {
      skinSmooth: 0.34,
      skinToneAlpha: 0.16,
      skinToneColor: 'rgba(232, 190, 154, 1)',
      eyeBright: 0.1,
      glowAlpha: 0.08,
    },
  },
  {
    id: 'blush',
    label: 'Blush',
    cssFilter: 'brightness(1.03) saturate(1.06)',
    accent: '#EB6B88',
    makeup: {
      skinSmooth: 0.12,
      blushAlpha: 0.38,
      blushColor: 'rgba(228, 92, 122, 1)',
      glowAlpha: 0.1,
    },
  },
  {
    id: 'lip_tint',
    label: 'Lip Tint',
    cssFilter: 'brightness(1.02) contrast(1.04) saturate(1.05)',
    accent: '#C4385A',
    makeup: {
      skinSmooth: 0.1,
      lipAlpha: 0.52,
      lipColor: 'rgba(186, 42, 74, 1)',
      eyeBright: 0.1,
    },
  },
  {
    id: 'eyeliner',
    label: 'Eyeliner',
    cssFilter: 'contrast(1.05) brightness(1.02)',
    accent: '#263746',
    makeup: {
      skinSmooth: 0.1,
      eyelinerAlpha: 0.78,
      eyeBright: 0.18,
    },
  },
  {
    id: 'eye_enhance',
    label: 'Bright Eyes',
    cssFilter: 'contrast(1.05) brightness(1.04) saturate(1.05)',
    accent: '#5CA4D6',
    makeup: {
      skinSmooth: 0.1,
      eyeBright: 0.44,
      eyelinerAlpha: 0.24,
      glowAlpha: 0.1,
    },
  },
  {
    id: 'dewy_glow',
    label: 'Subtle Glow',
    cssFilter: 'brightness(1.07) saturate(1.1) contrast(1.02)',
    accent: '#F5C469',
    overlayColor: 'rgba(255, 224, 178, 0.05)',
    makeup: {
      skinSmooth: 0.2,
      blushAlpha: 0.14,
      blushColor: 'rgba(238, 128, 118, 1)',
      eyeBright: 0.2,
      glowAlpha: 0.45,
    },
  },
];

export const DEFAULT_CAMERA_FILTER_ID: CameraFilterId = 'original';

export function getCameraFilter(id: CameraFilterId | string | undefined): CameraFilterDefinition {
  if (id === 'natural') return CAMERA_FILTERS[0];
  if (id === 'soft') return CAMERA_FILTERS.find((f) => f.id === 'soft_makeup') || CAMERA_FILTERS[0];
  if (id === 'bright') return CAMERA_FILTERS.find((f) => f.id === 'dewy_glow') || CAMERA_FILTERS[0];
  if (id === 'warm') return CAMERA_FILTERS.find((f) => f.id === 'foundation') || CAMERA_FILTERS[0];
  return CAMERA_FILTERS.find((f) => f.id === id) || CAMERA_FILTERS[0];
}

let cachedCanvasFilterSupport: boolean | null = null;

export function isCanvasContextFilterSupported(): boolean {
  if (cachedCanvasFilterSupport !== null) return cachedCanvasFilterSupport;
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.filter = 'grayscale(1)';
    cachedCanvasFilterSupport = ctx.filter === 'grayscale(1)';
    return cachedCanvasFilterSupport;
  } catch {
    cachedCanvasFilterSupport = false;
    return false;
  }
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function applyLightweightToneFallback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  filterId: CameraFilterId
) {
  if (filterId === 'original' || filterId === 'natural') return;
  try {
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    const isWarm =
      filterId === 'foundation' || filterId === 'dewy_glow' || filterId === 'soft_makeup' || filterId === 'warm';
    const gain = filterId === 'dewy_glow' ? 1.06 : 1.03;

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];
      if (isWarm) {
        r = clampByte(r * gain + 4);
        g = clampByte(g * (gain - 0.01) + 2);
        b = clampByte(b * 0.99);
      } else {
        r = clampByte(r * 1.02 + 2);
        g = clampByte(g * 1.02 + 2);
        b = clampByte(b * 1.02 + 2);
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
    ctx.putImageData(imageData, 0, 0);
  } catch {
    // Non-blocking if canvas tainted
  }
}

/**
 * Draws video/image onto canvas with the selected color grading AND landmark makeup baked permanently.
 */
export function drawWithCameraFilter(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  filterId: CameraFilterId,
  options: {
    sx?: number;
    sy?: number;
    sw?: number;
    sh?: number;
    dx: number;
    dy: number;
    dw: number;
    dh: number;
    mirrorX?: boolean;
    landmarks?: FaceLandmarkPoint[] | null;
    blurScratchCanvas?: HTMLCanvasElement | null;
  }
) {
  const filter = getCameraFilter(filterId);
  const useNativeFilter = filter.id !== 'original' && filter.cssFilter !== 'none' && isCanvasContextFilterSupported();

  ctx.save();
  if (options.mirrorX) {
    ctx.setTransform(-1, 0, 0, 1, options.dx + options.dw, options.dy);
  } else {
    ctx.setTransform(1, 0, 0, 1, options.dx, options.dy);
  }

  ctx.filter = useNativeFilter ? filter.cssFilter : 'none';

  if (
    options.sx !== undefined &&
    options.sy !== undefined &&
    options.sw !== undefined &&
    options.sh !== undefined
  ) {
    ctx.drawImage(source, options.sx, options.sy, options.sw, options.sh, 0, 0, options.dw, options.dh);
  } else {
    ctx.drawImage(source, 0, 0, options.dw, options.dh);
  }
  ctx.restore();

  if (filter.id !== 'original' && !useNativeFilter) {
    applyLightweightToneFallback(ctx, Math.round(options.dw), Math.round(options.dh), filter.id);
  }

  // Apply real-time / baked face-landmark makeup layers if landmarks are available
  if (filter.makeup && options.landmarks && options.landmarks.length >= 468) {
    renderMakeupOnCanvas(ctx, options.landmarks, filter.makeup, {
      dx: options.dx,
      dy: options.dy,
      dw: options.dw,
      dh: options.dh,
      sx: options.sx,
      sy: options.sy,
      sw: options.sw,
      sh: options.sh,
      srcW:
        source instanceof HTMLVideoElement
          ? source.videoWidth
          : source instanceof HTMLImageElement
          ? source.naturalWidth
          : source.width,
      srcH:
        source instanceof HTMLVideoElement
          ? source.videoHeight
          : source instanceof HTMLImageElement
          ? source.naturalHeight
          : source.height,
      mirrorX: Boolean(options.mirrorX),
      blurScratchCanvas: options.blurScratchCanvas,
    });
  }

  if (filter.overlayColor) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = filter.overlayColor;
    ctx.fillRect(options.dx, options.dy, options.dw, options.dh);
    ctx.restore();
  }
}

/**
 * Applies selected makeup + color filter permanently to an image File/URL and returns a new JPEG File + preview blob URL.
 */
export async function bakeFilterToImageFile(
  source: File | string,
  filterId: CameraFilterId,
  fileName = `filtered_${Date.now()}.jpg`,
  quality = 0.92,
  landmarks?: FaceLandmarkPoint[] | null
): Promise<{ file: File; previewUrl: string }> {
  const objectUrl = typeof source === 'string' ? source : URL.createObjectURL(source);
  const shouldRevoke = typeof source !== 'string';

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image for filter processing'));
      el.src = objectUrl;
    });

    let resolvedLandmarks = landmarks;
    const filter = getCameraFilter(filterId);
    if (!resolvedLandmarks && filter.makeup) {
      const { detectFaceLandmarksImage } = await import('./faceMakeupEngine');
      resolvedLandmarks = await detectFaceLandmarksImage(img).catch(() => null);
    }

    const width = img.naturalWidth || 1080;
    const height = img.naturalHeight || 1080;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    drawWithCameraFilter(ctx, img, filterId, {
      dx: 0,
      dy: 0,
      dw: width,
      dh: height,
      mirrorX: false,
      landmarks: resolvedLandmarks,
    });

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    );
    if (!blob) throw new Error('Failed to export filtered image');

    const safeBase = fileName.replace(/\.[^.]+$/, '') || 'photo';
    const suffix = filterId === 'original' || filterId === 'natural' ? '' : `-${filterId}`;
    const file = new File([blob], `${safeBase}${suffix}.jpg`, { type: 'image/jpeg' });
    const previewUrl = URL.createObjectURL(blob);
    return { file, previewUrl };
  } finally {
    if (shouldRevoke) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
