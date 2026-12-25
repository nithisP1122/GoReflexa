export type PostFilterId = 'original' | 'warm' | 'cinematic' | 'vivid' | 'bw';

export interface PostFilterPreset {
  id: PostFilterId;
  label: string;
  cssFilter: string;
  swatchColor: string;
}

export const POST_FILTER_PRESETS: PostFilterPreset[] = [
  { id: 'original', label: 'Original', cssFilter: 'none', swatchColor: '#DCE7DF' },
  {
    id: 'warm',
    label: 'Warm',
    cssFilter: 'sepia(0.24) saturate(1.18) brightness(1.03)',
    swatchColor: '#D99B52',
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    cssFilter: 'contrast(1.14) saturate(0.86) brightness(0.95)',
    swatchColor: '#263746',
  },
  {
    id: 'vivid',
    label: 'Vivid',
    cssFilter: 'saturate(1.38) contrast(1.08) brightness(1.02)',
    swatchColor: '#174F4B',
  },
  {
    id: 'bw',
    label: 'B&W',
    cssFilter: 'grayscale(1) contrast(1.12)',
    swatchColor: '#48565C',
  },
];

export const POST_STICKERS = ['🔥', '💪', '🎯', '✨', '🏆', '🌿', '🚀', '❤️'];

export const POST_TEXT_COLORS = ['#FAF7F0', '#174F4B', '#263746', '#DCE7DF', '#E8B84B'];

export type CropAspectId = 'original' | '1:1' | '4:5' | '4:3' | '16:9';

export interface PostMediaEditState {
  filterId: PostFilterId;
  brightness: number; // 70 - 130 (%)
  contrast: number; // 70 - 130 (%)
  saturation: number; // 40 - 160 (%)
  aspect: CropAspectId;
  zoom: number; // 1 - 2.5
  offsetX: number; // -0.5 to 0.5 normalized pan
  offsetY: number; // -0.5 to 0.5 normalized pan
  overlayText: string;
  overlayColor: string;
  overlayPositionY: 'top' | 'center' | 'bottom';
  sticker: string;
  stickerX: number; // 0.1 to 0.9
  stickerY: number; // 0.1 to 0.9
  trimStartSec: number;
  trimEndSec: number;
  durationSec: number;
}

export function createDefaultEditState(durationSec = 0): PostMediaEditState {
  return {
    filterId: 'original',
    brightness: 100,
    contrast: 100,
    saturation: 100,
    aspect: 'original',
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    overlayText: '',
    overlayColor: '#FAF7F0',
    overlayPositionY: 'bottom',
    sticker: '',
    stickerX: 0.82,
    stickerY: 0.18,
    trimStartSec: 0,
    trimEndSec: durationSec,
    durationSec,
  };
}

export function getFilterCss(filterId: PostFilterId): string {
  return POST_FILTER_PRESETS.find((f) => f.id === filterId)?.cssFilter || 'none';
}

/**
 * Combines the selected filter preset and brightness/contrast/saturation sliders
 * into a single deterministic CSS filter string for both live preview and Canvas export.
 */
export function composeCombinedCssFilter(edit: Pick<PostMediaEditState, 'filterId' | 'brightness' | 'contrast' | 'saturation'>): string {
  const parts: string[] = [];
  const base = getFilterCss(edit.filterId);
  if (base && base !== 'none') {
    parts.push(base);
  }
  if (edit.brightness !== 100) {
    parts.push(`brightness(${(edit.brightness / 100).toFixed(2)})`);
  }
  if (edit.contrast !== 100) {
    parts.push(`contrast(${(edit.contrast / 100).toFixed(2)})`);
  }
  if (edit.saturation !== 100) {
    parts.push(`saturate(${(edit.saturation / 100).toFixed(2)})`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function getTargetAspectRatio(aspect: CropAspectId, naturalWidth: number, naturalHeight: number): number {
  switch (aspect) {
    case '1:1':
      return 1;
    case '4:5':
      return 4 / 5;
    case '4:3':
      return 4 / 3;
    case '16:9':
      return 16 / 9;
    case 'original':
    default:
      return naturalHeight > 0 ? naturalWidth / naturalHeight : 1;
  }
}

export function isEditModified(edit: PostMediaEditState): boolean {
  return (
    edit.filterId !== 'original' ||
    edit.brightness !== 100 ||
    edit.contrast !== 100 ||
    edit.saturation !== 100 ||
    edit.aspect !== 'original' ||
    edit.zoom > 1.01 ||
    Math.abs(edit.offsetX) > 0.01 ||
    Math.abs(edit.offsetY) > 0.01 ||
    Boolean(edit.overlayText.trim()) ||
    Boolean(edit.sticker)
  );
}

/**
 * Renders real cropped, zoomed, filtered, adjusted, text-overlaid & sticker-overlaid pixels
 * onto an HTML5 canvas and exports a new JPEG File for upload.
 */
export async function renderEditedImageToFile(
  imageSrc: string,
  originalFileName: string,
  edit: PostMediaEditState
): Promise<{ file: File; previewUrl: string }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to load image for editing'));
    el.src = imageSrc;
  });

  const natW = img.naturalWidth || 1080;
  const natH = img.naturalHeight || 1080;
  const ratio = getTargetAspectRatio(edit.aspect, natW, natH);

  // Target dimensions capped at 1440px along longest axis
  const maxDim = 1440;
  let outW = ratio >= 1 ? maxDim : Math.round(maxDim * ratio);
  let outH = ratio >= 1 ? Math.round(maxDim / ratio) : maxDim;
  outW = Math.max(320, outW);
  outH = Math.max(320, outH);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Compute source crop box preserving cover aspect + zoom + pan
  const natRatio = natW / natH;
  let cropW = natW;
  let cropH = natH;
  if (natRatio > ratio) {
    cropH = natH;
    cropW = natH * ratio;
  } else {
    cropW = natW;
    cropH = natW / ratio;
  }

  const safeZoom = Math.max(1, Math.min(2.5, edit.zoom || 1));
  cropW = cropW / safeZoom;
  cropH = cropH / safeZoom;

  const maxShiftX = Math.max(0, (natW - cropW) / 2);
  const maxShiftY = Math.max(0, (natH - cropH) / 2);
  const sx = Math.max(0, Math.min(natW - cropW, (natW - cropW) / 2 - edit.offsetX * maxShiftX * 2));
  const sy = Math.max(0, Math.min(natH - cropH, (natH - cropH) / 2 - edit.offsetY * maxShiftY * 2));

  ctx.save();
  ctx.filter = composeCombinedCssFilter(edit);
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, outW, outH);
  ctx.restore();

  // Render optional sticker overlay
  if (edit.sticker) {
    const stickerSize = Math.round(Math.min(outW, outH) * 0.14);
    ctx.save();
    ctx.font = `${stickerSize}px system-ui, Apple Color Emoji, Segoe UI Emoji, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(20, 35, 34, 0.35)';
    ctx.shadowBlur = 12;
    ctx.fillText(edit.sticker, outW * edit.stickerX, outH * edit.stickerY);
    ctx.restore();
  }

  // Render optional text overlay
  const trimmedText = edit.overlayText.trim();
  if (trimmedText) {
    const fontSize = Math.round(Math.min(outW, outH) * 0.056);
    ctx.save();
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const yPos =
      edit.overlayPositionY === 'top'
        ? outH * 0.14
        : edit.overlayPositionY === 'center'
        ? outH * 0.5
        : outH * 0.86;

    // Subtle dark pill behind text for guaranteed crisp readability
    const metrics = ctx.measureText(trimmedText.slice(0, 60));
    const pillW = Math.min(outW * 0.88, metrics.width + fontSize * 1.4);
    const pillH = fontSize * 1.8;
    const rx = (outW - pillW) / 2;
    const ry = yPos - pillH / 2;
    ctx.fillStyle = 'rgba(20, 35, 34, 0.58)';
    ctx.beginPath();
    ctx.roundRect(rx, ry, pillW, pillH, pillH / 2);
    ctx.fill();

    ctx.fillStyle = edit.overlayColor || '#FAF7F0';
    ctx.fillText(trimmedText.slice(0, 60), outW / 2, yPos, outW * 0.82);
    ctx.restore();
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export edited image'))),
      'image/jpeg',
      0.88
    );
  });

  const cleanBase = originalFileName.replace(/\.[^.]+$/, '') || 'goreflexa-post';
  const file = new File([blob], `${cleanBase}-edited.jpg`, { type: 'image/jpeg' });
  const previewUrl = URL.createObjectURL(blob);
  return { file, previewUrl };
}

/**
 * Generates a crisp 1080x1920 GoReflexa Story image card from a Note or Voice post
 * so "Share to Story" uses the existing /api/stories pipeline seamlessly.
 */
export async function renderTextPostToStoryFile(params: {
  caption: string;
  label?: string;
  habitName?: string;
  authorName?: string;
}): Promise<File> {
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // GoReflexa Deep Teal -> Forest gradient backdrop
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#174F4B');
  grad.addColorStop(1, '#263746');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft Warm Ivory central quote card
  ctx.fillStyle = '#FAF7F0';
  ctx.beginPath();
  ctx.roundRect(90, 420, w - 180, 1020, 48);
  ctx.fill();

  // Brand tag
  ctx.fillStyle = '#174F4B';
  ctx.font = '800 42px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(params.label || 'GoReflexa Moment', 160, 540);

  // Wrapped caption lines
  ctx.fillStyle = '#263746';
  ctx.font = '600 50px "Plus Jakarta Sans", system-ui, sans-serif';
  const words = (params.caption || 'Shared from GoReflexa').split(/\s+/);
  let line = '';
  let y = 680;
  const maxWidth = w - 320;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, 160, y);
      line = word;
      y += 72;
      if (y > 1240) break;
    } else {
      line = test;
    }
  }
  if (line && y <= 1240) {
    ctx.fillText(line, 160, y);
  }

  if (params.habitName) {
    ctx.fillStyle = '#DCE7DF';
    ctx.beginPath();
    ctx.roundRect(160, 1280, Math.min(maxWidth, 680), 84, 42);
    ctx.fill();
    ctx.fillStyle = '#174F4B';
    ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Habit: ${params.habitName}`, 196, 1334);
  }

  if (params.authorName) {
    ctx.fillStyle = '#DCE7DF';
    ctx.font = '600 36px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`@${params.authorName}`, 160, 1560);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to create Story image'))),
      'image/png',
      0.92
    );
  });

  return new File([blob], `goreflexa-story-${Date.now()}.png`, { type: 'image/png' });
}
