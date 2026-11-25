'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, ZoomIn, ZoomOut, RotateCcw, Check, Crop, Move } from 'lucide-react';

export interface AspectOption {
  label: string;
  value: number; // width / height
}

interface ImageCropperModalProps {
  isOpen: boolean;
  imageSrc: string;
  fileName?: string;
  title?: string;
  circular?: boolean;
  defaultAspect?: number;
  aspectOptions?: AspectOption[];
  outputWidth?: number;
  onCancel: () => void;
  onCropComplete: (croppedFile: File, previewUrl: string) => void;
}

const DEFAULT_POST_ASPECTS: AspectOption[] = [
  { label: '1:1', value: 1 },
  { label: '4:5', value: 4 / 5 },
  { label: '4:3', value: 4 / 3 },
  { label: '16:9', value: 16 / 9 },
];

export const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
  isOpen,
  imageSrc,
  fileName = 'cropped-image.jpg',
  title = 'Crop Image',
  circular = false,
  defaultAspect = 1,
  aspectOptions,
  outputWidth = 900,
  onCancel,
  onCropComplete,
}) => {
  const [aspect, setAspect] = useState<number>(defaultAspect);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [imgNatural, setImgNatural] = useState<{ w: number; h: number } | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [processing, setProcessing] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; startX: number; startY: number }>({
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
  });

  // Reset controls whenever modal opens with a new image
  useEffect(() => {
    if (isOpen) {
      setAspect(defaultAspect);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setPreviewDataUrl('');
    }
  }, [isOpen, imageSrc, defaultAspect]);

  // Compute crop viewport dimensions inside modal
  const maxBoxW = 360;
  const maxBoxH = 320;
  let cropW = maxBoxW;
  let cropH = cropW / aspect;
  if (cropH > maxBoxH) {
    cropH = maxBoxH;
    cropW = cropH * aspect;
  }

  // Base scale so image covers the entire crop box at zoom = 1
  const getBaseScale = useCallback(() => {
    if (!imgNatural) return 1;
    const scaleX = cropW / imgNatural.w;
    const scaleY = cropH / imgNatural.h;
    return Math.max(scaleX, scaleY);
  }, [imgNatural, cropW, cropH]);

  const clampOffset = useCallback(
    (nx: number, ny: number, targetZoom: number) => {
      if (!imgNatural) return { x: 0, y: 0 };
      const scale = getBaseScale() * targetZoom;
      const dispW = imgNatural.w * scale;
      const dispH = imgNatural.h * scale;
      const maxX = Math.max(0, (dispW - cropW) / 2);
      const maxY = Math.max(0, (dispH - cropH) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, nx)),
        y: Math.min(maxY, Math.max(-maxY, ny)),
      };
    },
    [imgNatural, getBaseScale, cropW, cropH]
  );

  // Re-clamp offset when aspect or zoom changes
  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom));
  }, [zoom, aspect, clampOffset]);

  // Render live cropped preview thumbnail on canvas
  const renderCroppedCanvas = useCallback(
    (targetWidth: number): HTMLCanvasElement | null => {
      if (!imgRef.current || !imgNatural) return null;
      const scale = getBaseScale() * zoom;
      const dispW = imgNatural.w * scale;
      const dispH = imgNatural.h * scale;

      // Top-left of crop window relative to displayed image top-left
      const imgLeft = cropW / 2 - dispW / 2 + offset.x;
      const imgTop = cropH / 2 - dispH / 2 + offset.y;

      const srcX = Math.max(0, -imgLeft / scale);
      const srcY = Math.max(0, -imgTop / scale);
      const srcW = Math.min(imgNatural.w - srcX, cropW / scale);
      const srcH = Math.min(imgNatural.h - srcY, cropH / scale);

      const outW = Math.round(targetWidth);
      const outH = Math.round(targetWidth / aspect);

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#0B0B0C';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(imgRef.current, srcX, srcY, srcW, srcH, 0, 0, outW, outH);
      return canvas;
    },
    [imgNatural, getBaseScale, zoom, cropW, cropH, offset, aspect]
  );

  useEffect(() => {
    if (!isOpen || !imgNatural) return;
    const canvas = renderCroppedCanvas(180);
    if (canvas) {
      setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.85));
    }
  }, [isOpen, imgNatural, zoom, offset, aspect, renderCroppedCanvas]);

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy, zoom));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleApplyCrop = async () => {
    const canvas = renderCroppedCanvas(outputWidth);
    if (!canvas) return;
    setProcessing(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
      );
      if (!blob) return;
      const safeBase = fileName.replace(/\.[^.]+$/, '') || 'image';
      const croppedFile = new File([blob], `${safeBase}-cropped.jpg`, { type: 'image/jpeg' });
      const previewUrl = URL.createObjectURL(blob);
      onCropComplete(croppedFile, previewUrl);
    } finally {
      setProcessing(false);
    }
  };

  if (!isOpen || !imageSrc) return null;

  const scale = getBaseScale() * zoom;
  const dispW = imgNatural ? imgNatural.w * scale : cropW;
  const dispH = imgNatural ? imgNatural.h * scale : cropH;
  const effectiveAspects = circular ? [{ label: '1:1', value: 1 }] : aspectOptions || DEFAULT_POST_ASPECTS;

  return (
    <div
      data-testid="image-cropper-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-xl rounded-3xl border border-[#2C2D31] bg-[#141416] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2C2D31] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-[#A63D46]" />
            <h3 className="text-sm font-bold">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white transition"
            aria-label="Close cropper"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Main Workspace */}
        <div className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-5">
            {/* Interactive Crop Canvas */}
            <div className="flex flex-col items-center gap-2">
              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{ width: cropW, height: cropH }}
                className="relative overflow-hidden bg-[#0B0B0C] border border-[#2C2D31] rounded-2xl select-none touch-none cursor-grab active:cursor-grabbing shadow-inner"
              >
                <img
                  ref={imgRef}
                  src={imageSrc}
                  alt="Crop source"
                  draggable={false}
                  crossOrigin="anonymous"
                  onLoad={(e) => {
                    const el = e.currentTarget;
                    setImgNatural({ w: el.naturalWidth, h: el.naturalHeight });
                  }}
                  style={{
                    width: dispW,
                    height: dispH,
                    maxWidth: 'none',
                    transform: `translate(${cropW / 2 - dispW / 2 + offset.x}px, ${
                      cropH / 2 - dispH / 2 + offset.y
                    }px)`,
                  }}
                  className="pointer-events-none select-none"
                />

                {/* Overlay Guide (Circular for Avatar, Rule-of-Thirds grid for Post) */}
                {circular ? (
                  <div
                    className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/80"
                    style={{ boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)' }}
                  />
                ) : (
                  <div className="pointer-events-none absolute inset-0 border-2 border-white/70 rounded-2xl">
                    <div className="absolute inset-x-0 top-1/3 border-t border-white/25" />
                    <div className="absolute inset-x-0 top-2/3 border-t border-white/25" />
                    <div className="absolute inset-y-0 left-1/3 border-l border-white/25" />
                    <div className="absolute inset-y-0 left-2/3 border-l border-white/25" />
                  </div>
                )}
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#8A8D93]">
                <Move className="h-3 w-3" /> Drag to reposition
              </span>
            </div>

            {/* Live Final Preview */}
            <div className="flex flex-col items-center gap-2 shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A8D93]">
                Preview
              </span>
              <div
                className={`overflow-hidden border border-[#2C2D31] bg-[#0B0B0C] shadow-md ${
                  circular ? 'h-24 w-24 rounded-full' : 'w-28 rounded-xl'
                }`}
                style={circular ? undefined : { aspectRatio: `${aspect}` }}
              >
                {previewDataUrl && (
                  <img
                    src={previewDataUrl}
                    alt="Cropped preview"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Aspect Ratio Selector (for post images) */}
          {!circular && effectiveAspects.length > 1 && (
            <div className="flex items-center justify-center gap-2">
              {effectiveAspects.map((opt) => {
                const active = Math.abs(aspect - opt.value) < 0.01;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setAspect(opt.value)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                      active
                        ? 'bg-[#A63D46] border-[#A63D46] text-white'
                        : 'bg-[#1A1A1D] border-[#2C2D31] text-[#8A8D93] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Zoom Slider */}
          <div className="flex items-center gap-3 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] px-4 py-2.5">
            <ZoomOut className="h-4 w-4 text-[#8A8D93] shrink-0" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              aria-label="Zoom"
              className="flex-1 accent-[#A63D46] cursor-pointer"
            />
            <ZoomIn className="h-4 w-4 text-[#8A8D93] shrink-0" />
            <span className="text-xs font-mono text-[#8A8D93] w-11 text-right">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              title="Reset crop"
              className="rounded-lg p-1.5 text-[#8A8D93] hover:bg-[#141416] hover:text-white transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 border-t border-[#2C2D31] px-5 py-3.5 bg-[#0B0B0C]/60">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#2C2D31] bg-[#1A1A1D] px-4 py-2 text-xs font-semibold text-[#8A8D93] hover:text-white transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApplyCrop}
            disabled={processing || !imgNatural}
            data-testid="crop-apply-btn"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] px-5 py-2 text-xs font-bold text-white transition disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            <span>{processing ? 'Applying...' : 'Apply Crop'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
