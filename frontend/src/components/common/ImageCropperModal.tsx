'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, ZoomIn, ZoomOut, RotateCcw, Check, Crop, Move } from 'lucide-react';
import {
  CameraFilterId,
  DEFAULT_CAMERA_FILTER_ID,
  getCameraFilter,
  drawWithCameraFilter,
} from '../../utils/cameraFilters';
import { FilterSelectorBar } from '../camera/FilterSelectorBar';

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
  enableFilters?: boolean;
  initialFilterId?: CameraFilterId;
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
  enableFilters = false,
  initialFilterId = DEFAULT_CAMERA_FILTER_ID,
  onCancel,
  onCropComplete,
}) => {
  const [aspect, setAspect] = useState<number>(defaultAspect);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [selectedFilter, setSelectedFilter] = useState<CameraFilterId>(initialFilterId);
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
      setSelectedFilter(initialFilterId);
      setPreviewDataUrl('');
    }
  }, [isOpen, imageSrc, defaultAspect, initialFilterId]);

  // Compute responsive crop viewport dimensions inside modal (never overflows small phones)
  const [maxBoxW, setMaxBoxW] = useState<number>(340);
  useEffect(() => {
    const updateBox = () => {
      if (typeof window !== 'undefined') {
        setMaxBoxW(Math.max(240, Math.min(360, window.innerWidth - 64)));
      }
    };
    updateBox();
    window.addEventListener('resize', updateBox);
    return () => window.removeEventListener('resize', updateBox);
  }, []);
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
      ctx.fillStyle = '#F5F0E6';
      ctx.fillRect(0, 0, outW, outH);
      drawWithCameraFilter(
        ctx,
        imgRef.current,
        enableFilters ? selectedFilter : 'natural',
        {
          sx: srcX,
          sy: srcY,
          sw: srcW,
          sh: srcH,
          dx: 0,
          dy: 0,
          dw: outW,
          dh: outH,
          mirrorX: false,
        }
      );
      return canvas;
    },
    [imgNatural, getBaseScale, zoom, cropW, cropH, offset, aspect, enableFilters, selectedFilter]
  );

  useEffect(() => {
    if (!isOpen || !imgNatural) return;
    const canvas = renderCroppedCanvas(180);
    if (canvas) {
      setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.85));
    }
  }, [isOpen, imgNatural, zoom, offset, aspect, selectedFilter, renderCroppedCanvas]);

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
  const activeFilterDef = getCameraFilter(enableFilters ? selectedFilter : 'natural');

  return (
    <div
      data-testid="image-cropper-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746] shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E3DDD0] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-[#174F4B]" />
            <h3 className="text-sm font-bold">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#263746] transition"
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
                className="relative overflow-hidden bg-[#F5F0E6] border border-[#E3DDD0] rounded-2xl select-none touch-none cursor-grab active:cursor-grabbing shadow-inner"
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
                    filter: activeFilterDef.cssFilter,
                    transform: `translate(${cropW / 2 - dispW / 2 + offset.x}px, ${
                      cropH / 2 - dispH / 2 + offset.y
                    }px)`,
                  }}
                  className="pointer-events-none select-none transition-[filter] duration-150"
                />
                {activeFilterDef.overlayColor && (
                  <div
                    aria-hidden="true"
                    style={{ backgroundColor: activeFilterDef.overlayColor }}
                    className="pointer-events-none absolute inset-0"
                  />
                )}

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
              <span className="inline-flex items-center gap-1 text-[11px] text-[#48565C]">
                <Move className="h-3 w-3" /> Drag to reposition
              </span>
            </div>

            {/* Live Final Preview */}
            <div className="flex flex-col items-center gap-2 shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#48565C]">
                Preview
              </span>
              <div
                className={`overflow-hidden border border-[#E3DDD0] bg-[#F5F0E6] shadow-md ${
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
                        ? 'bg-[#174F4B] border-[#174F4B] text-white'
                        : 'bg-[#DCE7DF]/55 border-[#E3DDD0] text-[#48565C] hover:text-[#174F4B]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Real-Time Filters (when enabled for Profile or Create Post) */}
          {enableFilters && (
            <FilterSelectorBar
              selectedFilter={selectedFilter}
              onSelectFilter={setSelectedFilter}
              previewSrc={imageSrc}
              compact
            />
          )}

          {/* Zoom Slider */}
          <div className="flex items-center gap-3 rounded-2xl bg-[#DCE7DF]/55 border border-[#E3DDD0] px-4 py-2.5">
            <ZoomOut className="h-4 w-4 text-[#48565C] shrink-0" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              aria-label="Zoom"
              className="flex-1 accent-[#174F4B] cursor-pointer"
            />
            <ZoomIn className="h-4 w-4 text-[#48565C] shrink-0" />
            <span className="text-xs font-mono text-[#48565C] w-11 text-right">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              title="Reset crop"
              className="rounded-lg p-1.5 text-[#48565C] hover:bg-[#FAF7F0] hover:text-[#263746] transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 border-t border-[#E3DDD0] px-5 py-3.5 bg-[#F5F0E6]/60">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#E3DDD0] bg-[#DCE7DF]/55 px-4 py-2 text-xs font-semibold text-[#48565C] hover:text-[#263746] transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApplyCrop}
            disabled={processing || !imgNatural}
            data-testid="crop-apply-btn"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-5 py-2 text-xs font-bold text-white transition disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            <span>{processing ? 'Applying...' : 'Apply Crop'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
