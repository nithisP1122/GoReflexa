'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Scissors,
  Crop,
  Sliders,
  Sparkles,
  Type,
  Smile,
  ChevronLeft,
  RotateCcw,
} from 'lucide-react';
import {
  POST_FILTER_PRESETS,
  POST_STICKERS,
  POST_TEXT_COLORS,
  CropAspectId,
  PostMediaEditState,
  composeCombinedCssFilter,
  getTargetAspectRatio,
  isEditModified,
  renderEditedImageToFile,
} from '../../utils/postMediaEditor';

export interface PostDraftMediaItem {
  id: string;
  file: File;
  originalFile: File;
  previewUrl: string;
  originalPreviewUrl: string;
  kind: 'image' | 'video' | 'audio';
  edit: PostMediaEditState;
}

type EditorToolTab = 'trim' | 'crop' | 'filters' | 'adjust' | 'text' | 'stickers';

interface PostMediaEditorStageProps {
  items: PostDraftMediaItem[];
  onUpdateItemEdit: (id: string, patch: Partial<PostMediaEditState>) => void;
  onUpdateBakedMedia: (id: string, file: File, previewUrl: string) => void;
  onBack: () => void;
  onNext: () => void;
}

const ASPECT_OPTIONS: Array<{ id: CropAspectId; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '4:3', label: '4:3' },
  { id: '16:9', label: '16:9' },
];

export const PostMediaEditorStage: React.FC<PostMediaEditorStageProps> = ({
  items,
  onUpdateItemEdit,
  onUpdateBakedMedia,
  onBack,
  onNext,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = items[activeIndex] || items[0];
  const [activeTool, setActiveTool] = useState<EditorToolTab>(
    current?.kind === 'image' ? 'filters' : 'trim'
  );
  const [isApplying, setIsApplying] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; startOx: number; startOy: number } | null>(
    null
  );

  useEffect(() => {
    if (!current) return;
    if (current.kind === 'audio' && activeTool !== 'trim') {
      setActiveTool('trim');
    } else if (current.kind === 'image' && activeTool === 'trim') {
      setActiveTool('filters');
    }
  }, [current?.id, current?.kind]);

  if (!current) return null;

  const edit = current.edit;
  const cssFilter = composeCombinedCssFilter(edit);
  const isVisual = current.kind === 'image' || current.kind === 'video';

  const handleTimeUpdate = (el: HTMLMediaElement | null) => {
    if (!el || edit.durationSec <= 0) return;
    const start = Math.max(0, edit.trimStartSec);
    const end = edit.trimEndSec > start ? edit.trimEndSec : edit.durationSec;
    if (el.currentTime < start || el.currentTime >= end) {
      el.currentTime = start;
    }
  };

  const handleLoadedMetadata = (el: HTMLMediaElement | null) => {
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    const rounded = Math.round(el.duration * 10) / 10;
    if (edit.durationSec === 0) {
      onUpdateItemEdit(current.id, {
        durationSec: rounded,
        trimStartSec: 0,
        trimEndSec: rounded,
      });
    }
  };

  const handlePreviewPointerDown = (e: React.PointerEvent) => {
    if (current.kind !== 'image' || activeTool !== 'crop') return;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startOx: edit.offsetX,
      startOy: edit.offsetY,
    };
  };

  const handlePreviewPointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current || current.kind !== 'image' || activeTool !== 'crop') return;
    const dx = (e.clientX - dragStartRef.current.x) / 180;
    const dy = (e.clientY - dragStartRef.current.y) / 180;
    onUpdateItemEdit(current.id, {
      offsetX: Math.max(-0.5, Math.min(0.5, dragStartRef.current.startOx + dx)),
      offsetY: Math.max(-0.5, Math.min(0.5, dragStartRef.current.startOy + dy)),
    });
  };

  const handlePreviewPointerUp = () => {
    dragStartRef.current = null;
  };

  const handleContinueNext = async () => {
    setIsApplying(true);
    try {
      for (const item of items) {
        if (item.kind === 'image' && isEditModified(item.edit)) {
          const baked = await renderEditedImageToFile(
            item.originalPreviewUrl,
            item.originalFile.name,
            item.edit
          );
          onUpdateBakedMedia(item.id, baked.file, baked.previewUrl);
        }
      }
      onNext();
    } finally {
      setIsApplying(false);
    }
  };

  const aspectNum = getTargetAspectRatio(edit.aspect, 1, 1);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#101C1B] text-[#FAF7F0] flex flex-col overflow-hidden"
      data-testid="post-creator-stage-edit"
    >
      {/* Screen 2 Dark Header matching Reference: <   Edit Media   [Next] */}
      <header className="shrink-0 px-4 py-3 flex items-center justify-between bg-[#101C1B]">
        <button
          type="button"
          onClick={onBack}
          disabled={isApplying}
          data-testid="post-editor-back-btn"
          aria-label="Back to Select & Capture"
          className="h-9 w-9 rounded-full hover:bg-white/10 text-[#FAF7F0] flex items-center justify-center transition cursor-pointer"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>

        <h2 className="text-base font-extrabold tracking-tight text-[#FAF7F0]">Edit Media</h2>

        <button
          type="button"
          onClick={handleContinueNext}
          disabled={isApplying}
          data-testid="post-editor-next-btn"
          className="px-4 py-1.5 rounded-full bg-[#FAF7F0] hover:bg-[#F5F0E6] text-[#263746] text-xs font-extrabold transition cursor-pointer disabled:opacity-60 shadow-xs"
        >
          {isApplying ? 'Applying...' : 'Next'}
        </button>
      </header>

      {/* Multi-attachment Switcher Strip (if >1 media) */}
      {items.length > 1 && (
        <div className="px-4 pb-2 flex items-center justify-center gap-2 overflow-x-auto shrink-0">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`relative h-10 w-10 rounded-xl overflow-hidden shrink-0 border-2 transition cursor-pointer ${
                idx === activeIndex ? 'border-[#DCE7DF] scale-105' : 'border-white/20 opacity-65'
              }`}
            >
              {item.kind === 'video' ? (
                <video src={item.previewUrl} className="h-full w-full object-cover" muted />
              ) : item.kind === 'audio' ? (
                <div className="h-full w-full bg-[#174F4B] flex items-center justify-center text-[9px] font-bold text-[#FAF7F0]">
                  Voice
                </div>
              ) : (
                <img src={item.previewUrl} alt={`Media ${idx + 1}`} className="h-full w-full object-cover" />
              )}
              <span className="absolute bottom-0 right-0 rounded-tl bg-[#174F4B] px-1 text-[8px] font-bold text-white">
                {idx + 1}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Full-Bleed Large Media Preview Area */}
      <div
        onPointerDown={handlePreviewPointerDown}
        onPointerMove={handlePreviewPointerMove}
        onPointerUp={handlePreviewPointerUp}
        onPointerLeave={handlePreviewPointerUp}
        className="relative flex-1 w-full bg-[#101C1B] overflow-hidden flex items-center justify-center select-none touch-none px-2 pb-2"
      >
        {current.kind === 'image' && (
          <div
            className="relative overflow-hidden flex items-center justify-center w-full h-full max-w-lg mx-auto rounded-2xl"
            style={{
              aspectRatio: edit.aspect !== 'original' ? String(aspectNum) : undefined,
            }}
          >
            <img
              src={current.originalPreviewUrl}
              alt="Edited preview"
              draggable={false}
              style={{
                filter: cssFilter,
                transform: `scale(${edit.zoom}) translate(${edit.offsetX * 35}%, ${edit.offsetY * 35}%)`,
              }}
              className="max-h-full max-w-full object-contain transition-transform duration-75"
            />
          </div>
        )}

        {current.kind === 'video' && (
          <video
            ref={videoRef}
            src={current.previewUrl}
            controls
            playsInline
            onLoadedMetadata={() => handleLoadedMetadata(videoRef.current)}
            onTimeUpdate={() => handleTimeUpdate(videoRef.current)}
            style={{ filter: cssFilter }}
            className="w-full h-full max-w-lg object-contain rounded-2xl"
          />
        )}

        {current.kind === 'audio' && (
          <div className="w-full max-w-md p-6 flex flex-col items-center justify-center gap-4 text-[#FAF7F0]">
            <div className="h-16 w-16 rounded-full bg-[#174F4B] border border-[#DCE7DF]/40 flex items-center justify-center">
              <Scissors className="h-7 w-7 text-[#DCE7DF]" />
            </div>
            <p className="text-sm font-bold text-[#DCE7DF]">Voice Recording Preview</p>
            <audio
              ref={audioRef}
              src={current.previewUrl}
              controls
              onLoadedMetadata={() => handleLoadedMetadata(audioRef.current)}
              onTimeUpdate={() => handleTimeUpdate(audioRef.current)}
              className="w-full"
            />
          </div>
        )}

        {isVisual && edit.sticker && (
          <div
            style={{
              left: `${edit.stickerX * 100}%`,
              top: `${edit.stickerY * 100}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 text-4xl pointer-events-none drop-shadow-md"
          >
            {edit.sticker}
          </div>
        )}

        {isVisual && edit.overlayText.trim() && (
          <div
            className={`absolute inset-x-4 flex justify-center pointer-events-none ${
              edit.overlayPositionY === 'top'
                ? 'top-4'
                : edit.overlayPositionY === 'center'
                ? 'top-1/2 -translate-y-1/2'
                : 'bottom-4'
            }`}
          >
            <span
              style={{ color: edit.overlayColor }}
              className="px-4 py-1.5 rounded-full bg-[#101C1B]/80 text-xs sm:text-sm font-extrabold tracking-tight text-center shadow-lg max-w-[90%] truncate"
            >
              {edit.overlayText}
            </span>
          </div>
        )}
      </div>

      {/* Light Soft Cream Editing Drawer (matches Reference Screen 2 bottom panel) */}
      <div className="shrink-0 bg-[#FAF7F0] text-[#263746] rounded-t-3xl border-t border-[#E3DDD0] px-4 pt-3.5 pb-5 shadow-[0_-8px_30px_rgba(0,0,0,0.22)]">
        <div className="max-w-lg mx-auto space-y-3">
          {/* 6 Editing Tool Icons Row: Trim | Crop | Filters | Adjust | Text | Sticker */}
          <div className="grid grid-cols-6 gap-1">
            {(
              [
                { id: 'trim', label: 'Trim', icon: Scissors, disabled: current.kind === 'image' },
                { id: 'crop', label: 'Crop', icon: Crop, disabled: current.kind !== 'image' },
                { id: 'filters', label: 'Filters', icon: Sparkles, disabled: !isVisual },
                { id: 'adjust', label: 'Adjust', icon: Sliders, disabled: !isVisual },
                { id: 'text', label: 'Text', icon: Type, disabled: current.kind !== 'image' },
                { id: 'stickers', label: 'Sticker', icon: Smile, disabled: current.kind !== 'image' },
              ] as Array<{ id: EditorToolTab; label: string; icon: any; disabled: boolean }>
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTool === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  disabled={tab.disabled}
                  data-testid={`editor-tool-${tab.id}`}
                  onClick={() => setActiveTool(tab.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                    active ? 'text-[#174F4B]' : 'text-[#48565C] hover:text-[#263746]'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4px]' : 'stroke-[1.9px]'}`} />
                  <span>{tab.label}</span>
                  <span
                    className={`h-0.5 w-6 rounded-full transition-opacity ${
                      active ? 'bg-[#174F4B] opacity-100' : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Active Tool Panel / Filter Thumbnails */}
          <div className="min-h-[84px] flex items-center">
            {activeTool === 'trim' && (
              <div className="w-full space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#263746]">
                  <span>Trim Playback Range</span>
                  <span className="text-[#174F4B] tabular-nums">
                    {edit.trimStartSec.toFixed(1)}s – {(edit.trimEndSec || edit.durationSec).toFixed(1)}s
                  </span>
                </div>
                {edit.durationSec > 0 ? (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-[11px] font-semibold text-[#48565C]">
                      Start ({edit.trimStartSec.toFixed(1)}s)
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.5, (edit.trimEndSec || edit.durationSec) - 0.5)}
                        step={0.1}
                        value={edit.trimStartSec}
                        onChange={(e) =>
                          onUpdateItemEdit(current.id, { trimStartSec: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#174F4B]"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#48565C]">
                      End ({(edit.trimEndSec || edit.durationSec).toFixed(1)}s)
                      <input
                        type="range"
                        min={Math.min(edit.durationSec, edit.trimStartSec + 0.5)}
                        max={edit.durationSec}
                        step={0.1}
                        value={edit.trimEndSec || edit.durationSec}
                        onChange={(e) =>
                          onUpdateItemEdit(current.id, { trimEndSec: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#174F4B]"
                      />
                    </label>
                  </div>
                ) : (
                  <p className="text-xs text-[#48565C]">
                    Press play on the preview above to detect duration and trim start/end points.
                  </p>
                )}
              </div>
            )}

            {activeTool === 'crop' && current.kind === 'image' && (
              <div className="w-full space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateItemEdit(current.id, { aspect: opt.id })}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                        edit.aspect === opt.id
                          ? 'bg-[#174F4B] border-[#174F4B] text-[#FAF7F0]'
                          : 'bg-[#F5F0E6] border-[#E3DDD0] text-[#263746]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateItemEdit(current.id, {
                        aspect: 'original',
                        zoom: 1,
                        offsetX: 0,
                        offsetY: 0,
                      })
                    }
                    className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-[#174F4B] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                </div>
                <label className="block text-[11px] font-semibold text-[#48565C]">
                  Zoom ({edit.zoom.toFixed(1)}x) · Drag preview to pan
                  <input
                    type="range"
                    min={1}
                    max={2.5}
                    step={0.05}
                    value={edit.zoom}
                    onChange={(e) => onUpdateItemEdit(current.id, { zoom: parseFloat(e.target.value) })}
                    className="w-full accent-[#174F4B]"
                  />
                </label>
              </div>
            )}

            {activeTool === 'filters' && isVisual && (
              <div className="w-full flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
                {POST_FILTER_PRESETS.map((preset) => {
                  const selected = edit.filterId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`post-filter-${preset.id}`}
                      onClick={() => onUpdateItemEdit(current.id, { filterId: preset.id })}
                      className="flex flex-col items-center gap-1.5 flex-1 min-w-[58px] cursor-pointer"
                    >
                      <div
                        className={`h-14 w-14 rounded-2xl overflow-hidden bg-[#DCE7DF] border-2 transition ${
                          selected ? 'border-[#174F4B] scale-105 shadow-sm' : 'border-transparent'
                        }`}
                      >
                        {current.kind === 'image' ? (
                          <img
                            src={current.originalPreviewUrl}
                            alt={preset.label}
                            style={{ filter: preset.cssFilter }}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div
                            className="h-full w-full"
                            style={{ backgroundColor: preset.swatchColor }}
                          />
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-bold ${
                          selected ? 'text-[#174F4B]' : 'text-[#48565C]'
                        }`}
                      >
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTool === 'adjust' && isVisual && (
              <div className="w-full grid grid-cols-3 gap-3">
                <label className="text-[11px] font-bold text-[#263746]">
                  Brightness {edit.brightness}%
                  <input
                    type="range"
                    min={70}
                    max={130}
                    value={edit.brightness}
                    onChange={(e) =>
                      onUpdateItemEdit(current.id, { brightness: Number(e.target.value) })
                    }
                    className="w-full accent-[#174F4B]"
                  />
                </label>
                <label className="text-[11px] font-bold text-[#263746]">
                  Contrast {edit.contrast}%
                  <input
                    type="range"
                    min={70}
                    max={130}
                    value={edit.contrast}
                    onChange={(e) =>
                      onUpdateItemEdit(current.id, { contrast: Number(e.target.value) })
                    }
                    className="w-full accent-[#174F4B]"
                  />
                </label>
                <label className="text-[11px] font-bold text-[#263746]">
                  Saturation {edit.saturation}%
                  <input
                    type="range"
                    min={40}
                    max={160}
                    value={edit.saturation}
                    onChange={(e) =>
                      onUpdateItemEdit(current.id, { saturation: Number(e.target.value) })
                    }
                    className="w-full accent-[#174F4B]"
                  />
                </label>
              </div>
            )}

            {activeTool === 'text' && current.kind === 'image' && (
              <div className="w-full space-y-2">
                <input
                  type="text"
                  value={edit.overlayText}
                  maxLength={60}
                  onChange={(e) => onUpdateItemEdit(current.id, { overlayText: e.target.value })}
                  placeholder="Add overlay text on photo..."
                  data-testid="post-editor-text-input"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] text-xs text-[#263746] placeholder-[#48565C] focus:outline-none focus:ring-1 focus:ring-[#174F4B]"
                />
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {POST_TEXT_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUpdateItemEdit(current.id, { overlayColor: c })}
                        style={{ backgroundColor: c }}
                        className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                          edit.overlayColor === c ? 'border-[#174F4B] scale-110' : 'border-[#E3DDD0]'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    {(['top', 'center', 'bottom'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => onUpdateItemEdit(current.id, { overlayPositionY: pos })}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold capitalize cursor-pointer ${
                          edit.overlayPositionY === pos
                            ? 'bg-[#174F4B] text-[#FAF7F0]'
                            : 'bg-[#F5F0E6] text-[#48565C] border border-[#E3DDD0]'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTool === 'stickers' && current.kind === 'image' && (
              <div className="w-full space-y-2">
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  {POST_STICKERS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() =>
                        onUpdateItemEdit(current.id, { sticker: edit.sticker === s ? '' : s })
                      }
                      className={`h-9 w-9 rounded-xl border text-lg flex items-center justify-center transition cursor-pointer ${
                        edit.sticker === s
                          ? 'bg-[#174F4B] border-[#174F4B]'
                          : 'bg-[#F5F0E6] border-[#E3DDD0] hover:bg-[#DCE7DF]/60'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                {edit.sticker && (
                  <div className="flex items-center gap-2 text-[10px] font-bold text-[#48565C] flex-wrap">
                    <span>Position:</span>
                    {[
                      { label: 'Top Right', x: 0.82, y: 0.18 },
                      { label: 'Top Left', x: 0.18, y: 0.18 },
                      { label: 'Center', x: 0.5, y: 0.5 },
                      { label: 'Bottom Right', x: 0.82, y: 0.82 },
                    ].map((pos) => (
                      <button
                        key={pos.label}
                        type="button"
                        onClick={() =>
                          onUpdateItemEdit(current.id, { stickerX: pos.x, stickerY: pos.y })
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#F5F0E6] border border-[#E3DDD0] text-[#263746] cursor-pointer"
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
