'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Plus,
  MapPin,
  Sparkles,
  CheckCircle2,
  UploadCloud,
  Users,
  Crop,
  Image as ImageIcon,
  Video as VideoIcon,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { socialService, Post, FeedNoteItem } from '../../services/socialService';
import { habitService } from '../../services/habitService';
import { Habit } from '../../types';
import { ImageCropperModal } from '../common/ImageCropperModal';

export type CreatePostType = 'photo' | 'video' | 'note';

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated: (newPost: Post) => void;
  initialPostType?: CreatePostType;
  existingNote?: FeedNoteItem | null;
  onNoteSaved?: (note: FeedNoteItem) => void;
  onNoteDeleted?: (noteId: string) => void;
}

const NOTE_MOOD_OPTIONS = ['', '🔥', '💪', '🎯', '✨', '📚', '🧘', '🚀'];

interface MediaEntry {
  file: File;
  previewUrl: string;
  isVideo: boolean;
}

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  onPostCreated,
  initialPostType = 'photo',
  existingNote = null,
  onNoteSaved,
  onNoteDeleted,
}) => {
  const [postType, setPostType] = useState<CreatePostType>(initialPostType);
  const [mediaEntries, setMediaEntries] = useState<MediaEntry[]>([]);
  const [caption, setCaption] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteMood, setNoteMood] = useState('');
  const [deletingNote, setDeletingNote] = useState(false);
  const [location, setLocation] = useState('');
  const [selectedHabitId, setSelectedHabitId] = useState<string>('');
  const [userHabits, setUserHabits] = useState<Habit[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Image Cropper queue & state
  const [cropTarget, setCropTarget] = useState<{
    src: string;
    fileName: string;
    replaceIndex: number | null;
  } | null>(null);
  const [pendingCropFiles, setPendingCropFiles] = useState<File[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPostType(initialPostType);
      setNoteText(existingNote?.text || '');
      setNoteMood(existingNote?.mood || '');
      setError(null);
      habitService
        .getMyHabits()
        .then((res: any) => {
          if (res.success && res.data) {
            setUserHabits(res.data.habits || []);
          }
        })
        .catch(() => {});
    }
  }, [isOpen, initialPostType, existingNote]);

  // Open cropper automatically for queued newly selected images
  useEffect(() => {
    if (!cropTarget && pendingCropFiles.length > 0) {
      const next = pendingCropFiles[0];
      setPendingCropFiles((prev) => prev.slice(1));
      const objectUrl = URL.createObjectURL(next);
      setCropTarget({
        src: objectUrl,
        fileName: next.name,
        replaceIndex: null,
      });
    }
  }, [cropTarget, pendingCropFiles]);

  if (!isOpen) return null;

  const handleSelectPostType = (nextType: CreatePostType) => {
    if (nextType === postType) return;
    if (nextType !== 'note') {
      mediaEntries.forEach((entry) => {
        if (entry.previewUrl.startsWith('blob:')) URL.revokeObjectURL(entry.previewUrl);
      });
      setMediaEntries([]);
      setPendingCropFiles([]);
      setCropTarget(null);
    }
    setError(null);
    setPostType(nextType);
  };

  const handleDeleteExistingNote = async () => {
    if (!existingNote) return;
    try {
      setDeletingNote(true);
      setError(null);
      await socialService.deleteNote(existingNote._id);
      onNoteDeleted?.(existingNote._id);
      handleClose();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to delete note');
    } finally {
      setDeletingNote(false);
    }
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const selectedArr = Array.from(e.target.files);
    const remainingSlots = Math.max(0, 10 - mediaEntries.length);
    const limited = selectedArr.slice(0, remainingSlots);

    const videoItems: MediaEntry[] = [];
    const imageFilesToCrop: File[] = [];

    for (const f of limited) {
      if (f.type.startsWith('video/')) {
        videoItems.push({
          file: f,
          previewUrl: URL.createObjectURL(f),
          isVideo: true,
        });
      } else if (f.type.startsWith('image/')) {
        imageFilesToCrop.push(f);
      }
    }

    if (videoItems.length > 0) {
      setMediaEntries((prev) => [...prev, ...videoItems]);
    }
    if (imageFilesToCrop.length > 0) {
      setPendingCropFiles((prev) => [...prev, ...imageFilesToCrop]);
    }
    setError(null);
    e.target.value = '';
  };

  const handleCropComplete = (croppedFile: File, previewUrl: string) => {
    if (!cropTarget) return;
    const replaceIdx = cropTarget.replaceIndex;
    if (cropTarget.src.startsWith('blob:') && replaceIdx === null) {
      URL.revokeObjectURL(cropTarget.src);
    }

    if (replaceIdx !== null) {
      setMediaEntries((prev) =>
        prev.map((item, idx) => {
          if (idx === replaceIdx) {
            if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
            return { file: croppedFile, previewUrl, isVideo: false };
          }
          return item;
        })
      );
    } else {
      setMediaEntries((prev) =>
        [...prev, { file: croppedFile, previewUrl, isVideo: false }].slice(0, 10)
      );
    }
    setCropTarget(null);
  };

  const handleCropCancel = () => {
    if (cropTarget && cropTarget.replaceIndex === null && cropTarget.src.startsWith('blob:')) {
      URL.revokeObjectURL(cropTarget.src);
    }
    setCropTarget(null);
  };

  const handleRemoveFile = (index: number) => {
    setMediaEntries((prev) => {
      const target = prev[index];
      if (target?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (postType === 'note') {
      const trimmed = noteText.trim();
      if (!trimmed) {
        setError('Please write a note before posting.');
        return;
      }
      try {
        setIsSubmitting(true);
        setError(null);
        const res = await socialService.createNote(trimmed, noteMood);
        if (res.success && res.data?.note) {
          onNoteSaved?.(res.data.note);
          handleClose();
        }
      } catch (err: any) {
        setError(err.response?.data?.message || err.message || 'Failed to post note');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const hasMedia = mediaEntries.length > 0;
    const hasCaption = caption.trim().length > 0;

    if (!hasMedia && !hasCaption) {
      setError(
        postType === 'video'
          ? 'Please upload a video or write a caption to publish your post.'
          : 'Please upload a photo or write a caption to publish your post.'
      );
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const formData = new FormData();
      formData.append('postType', postType);
      mediaEntries.forEach((entry) => {
        formData.append('media', entry.file);
      });
      formData.append('caption', caption.trim());
      if (location) formData.append('location', location.trim());
      if (selectedHabitId) formData.append('habitRef', selectedHabitId);

      const res = await socialService.createPost(formData);
      if (res.success && res.data?.post) {
        onPostCreated(res.data.post);
        handleClose();
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to publish post');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    mediaEntries.forEach((entry) => {
      if (entry.previewUrl.startsWith('blob:')) URL.revokeObjectURL(entry.previewUrl);
    });
    setMediaEntries([]);
    setPendingCropFiles([]);
    setCropTarget(null);
    setCaption('');
    setNoteText('');
    setNoteMood('');
    setLocation('');
    setSelectedHabitId('');
    setPostType('photo');
    setError(null);
    onClose();
  };

  const canSubmit =
    postType === 'note'
      ? !isSubmitting && noteText.trim().length > 0
      : !isSubmitting && (mediaEntries.length > 0 || caption.trim().length > 0);

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
        <div className="w-full max-w-lg bg-[#141416] border border-[#2C2D31] rounded-3xl p-5 sm:p-6 shadow-2xl text-white transition-colors my-auto">
          {/* Modal Header */}
          <div className="flex items-center justify-between pb-4 border-b border-[#2C2D31]">
            <div className="flex items-center space-x-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1A1A1D] text-[#A63D46] border border-[#2C2D31]">
                <Sparkles className="h-4 w-4" />
              </div>
              <h2 className="text-base font-extrabold text-white">Create Post</h2>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="h-8 w-8 rounded-full hover:bg-[#1A1A1D] text-[#8A8D93] hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Post Type Selector: Photo | Video | Note */}
          <div className="mt-4 grid grid-cols-3 gap-2" role="tablist" aria-label="Post Type">
            <button
              type="button"
              role="tab"
              aria-selected={postType === 'photo'}
              data-testid="post-type-photo"
              onClick={() => handleSelectPostType('photo')}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition cursor-pointer ${
                postType === 'photo'
                  ? 'bg-[#A63D46] border-[#A63D46] text-white'
                  : 'bg-[#0B0B0C] border-[#2C2D31] text-[#8A8D93] hover:text-white hover:border-[#A63D46]/50'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Photo</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={postType === 'video'}
              data-testid="post-type-video"
              onClick={() => handleSelectPostType('video')}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition cursor-pointer ${
                postType === 'video'
                  ? 'bg-[#A63D46] border-[#A63D46] text-white'
                  : 'bg-[#0B0B0C] border-[#2C2D31] text-[#8A8D93] hover:text-white hover:border-[#A63D46]/50'
              }`}
            >
              <VideoIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Video</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={postType === 'note'}
              data-testid="post-type-note"
              onClick={() => handleSelectPostType('note')}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition cursor-pointer ${
                postType === 'note'
                  ? 'bg-[#A63D46] border-[#A63D46] text-white'
                  : 'bg-[#0B0B0C] border-[#2C2D31] text-[#8A8D93] hover:text-white hover:border-[#A63D46]/50'
              }`}
            >
              <StickyNote className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Note</span>
            </button>
          </div>

          {error && (
            <div className="mt-3 p-3 bg-[#A63D46]/10 border border-[#A63D46]/40 rounded-xl text-xs text-[#E5A3A9]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {postType === 'note' ? (
              <>
                {/* Note Editor (appears in Social Feed Notes section for 24h, friends only, never in Profile gallery) */}
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">
                    Share a 24-hour Note with your friends
                  </label>
                  <textarea
                    rows={4}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    data-testid="create-note-textarea"
                    placeholder="Write a quick thought, habit check-in, or status update for your friends..."
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] text-sm text-white placeholder-[#8A8D93] focus:outline-none focus:ring-1 focus:ring-[#A63D46] focus:border-[#A63D46]"
                    maxLength={120}
                  />
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#8A8D93]">
                    <span>Appears in the Social Feed Notes section (expires in 24h)</span>
                    <span className="font-mono">{noteText.length}/120</span>
                  </div>
                </div>

                {/* Optional Mood Picker */}
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">
                    Mood (optional)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {NOTE_MOOD_OPTIONS.map((emoji) => (
                      <button
                        key={emoji || 'none'}
                        type="button"
                        onClick={() => setNoteMood(emoji)}
                        className={`px-2.5 py-1 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          noteMood === emoji
                            ? 'bg-[#A63D46] border-[#A63D46] text-white'
                            : 'bg-[#0B0B0C] border-[#2C2D31] text-[#8A8D93] hover:text-white'
                        }`}
                      >
                        {emoji || 'None'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Friends-only informational note */}
                <div className="flex items-center gap-2 rounded-xl bg-[#0B0B0C] border border-[#2C2D31] px-3 py-2 text-[11px] text-[#8A8D93]">
                  <Users className="h-3.5 w-3.5 text-[#A63D46] shrink-0" />
                  <span>Notes are visible to accepted friends only and never appear in your Profile media gallery.</span>
                </div>

                {/* Note Footer Actions */}
                <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#2C2D31]">
                  {existingNote ? (
                    <button
                      type="button"
                      onClick={handleDeleteExistingNote}
                      disabled={deletingNote || isSubmitting}
                      data-testid="delete-note-btn"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] hover:border-[#A63D46] text-xs font-semibold text-[#E5A3A9] transition cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{deletingNote ? 'Deleting...' : 'Delete Note'}</span>
                    </button>
                  ) : (
                    <div />
                  )}
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="px-4 py-2 text-xs font-bold text-[#8A8D93] hover:text-white transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!canSubmit}
                      data-testid="publish-post-btn"
                      className="px-5 py-2.5 bg-[#A63D46] hover:bg-[#8F333B] text-white text-xs font-bold rounded-xl disabled:opacity-50 transition flex items-center space-x-1.5 cursor-pointer"
                    >
                      {isSubmitting ? (
                        <>
                          <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                          <span>Posting...</span>
                        </>
                      ) : (
                        <span>Post</span>
                      )}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
            {/* Caption */}
            <div>
              <textarea
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share a habit accomplishment or daily milestone... #consistency"
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] text-xs text-white placeholder-[#8A8D93] focus:outline-none focus:ring-1 focus:ring-[#A63D46] focus:border-[#A63D46]"
                maxLength={2200}
              />
            </div>

            {/* Media Preview / Upload Area */}
            <div>
              {mediaEntries.length > 0 ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2 max-h-52 overflow-y-auto p-1">
                    {mediaEntries.map((entry, i) => (
                      <div
                        key={i}
                        className="relative h-24 rounded-xl overflow-hidden group border border-[#2C2D31] bg-black"
                      >
                        {entry.isVideo ? (
                          <video
                            src={entry.previewUrl}
                            className="h-full w-full object-cover"
                            muted
                          />
                        ) : (
                          <img
                            src={entry.previewUrl}
                            alt="Cropped post preview"
                            className="h-full w-full object-cover"
                          />
                        )}
                        {!entry.isVideo && (
                          <button
                            type="button"
                            onClick={() =>
                              setCropTarget({
                                src: entry.previewUrl,
                                fileName: entry.file.name,
                                replaceIndex: i,
                              })
                            }
                            title="Re-crop image"
                            className="absolute bottom-1 left-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white flex items-center gap-1 hover:bg-[#A63D46] transition"
                          >
                            <Crop className="h-2.5 w-2.5" />
                            <span>Crop</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(i)}
                          className="absolute top-1 right-1 h-5 w-5 rounded-full bg-black/80 text-white flex items-center justify-center opacity-90 hover:bg-[#A63D46] transition"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    {mediaEntries.length < 10 && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-24 border-2 border-dashed border-[#2C2D31] rounded-xl flex flex-col items-center justify-center text-[#8A8D93] hover:border-[#A63D46] hover:text-white transition cursor-pointer"
                      >
                        <Plus className="h-5 w-5" />
                        <span className="text-[10px] font-bold mt-1">Add more</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-[#2C2D31] hover:border-[#A63D46] rounded-2xl p-4 sm:p-5 text-center cursor-pointer transition flex flex-col items-center justify-center bg-[#0B0B0C]/60"
                >
                  <div className="h-10 w-10 rounded-full bg-[#1A1A1D] border border-[#2C2D31] flex items-center justify-center text-[#A63D46] mb-1.5">
                    <UploadCloud className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-bold text-white">
                    {postType === 'video' ? 'Upload a video' : 'Upload photos or images'}
                  </p>
                  <p className="text-[10px] text-[#8A8D93] mt-0.5">
                    {postType === 'video'
                      ? 'MP4, WebM, or MOV video files (up to 10 files)'
                      : 'Photos open in the crop editor before uploading (up to 10 files)'}
                  </p>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={postType === 'video' ? 'video/*' : 'image/*'}
                onChange={handleFilesSelected}
                data-testid="create-post-file-input"
                className="hidden"
              />
            </div>

            {/* Habit Milestone Link (Optional) */}
            {userHabits.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-white mb-1 flex items-center space-x-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#A63D46]" />
                  <span>Tag a Habit Milestone (optional)</span>
                </label>
                <select
                  value={selectedHabitId}
                  onChange={(e) => setSelectedHabitId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#A63D46]"
                >
                  <option value="">No habit tag</option>
                  {userHabits.map((h) => (
                    <option key={h._id} value={h._id}>
                      {h.name} ({h.currentStreak}d streak)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Location */}
            <div className="flex items-center space-x-2">
              <MapPin className="h-4 w-4 text-[#8A8D93] shrink-0" />
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Add location (optional)"
                className="flex-1 px-3 py-2 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs text-white placeholder-[#8A8D93] focus:outline-none focus:ring-1 focus:ring-[#A63D46]"
              />
            </div>

            {/* Friends-only informational note */}
            <div className="flex items-center gap-2 rounded-xl bg-[#0B0B0C] border border-[#2C2D31] px-3 py-2 text-[11px] text-[#8A8D93]">
              <Users className="h-3.5 w-3.5 text-[#A63D46] shrink-0" />
              <span>Automatically visible to your accepted friends only.</span>
            </div>

            {/* Footer Actions */}
            <div className="pt-2 flex items-center justify-end space-x-2 border-t border-[#2C2D31]">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-xs font-bold text-[#8A8D93] hover:text-white transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                data-testid="publish-post-btn"
                className="px-5 py-2.5 bg-[#A63D46] hover:bg-[#8F333B] text-white text-xs font-bold rounded-xl disabled:opacity-50 transition flex items-center space-x-1.5 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Posting...</span>
                  </>
                ) : (
                  <span>Post</span>
                )}
              </button>
            </div>
              </>
            )}
          </form>
        </div>
      </div>

      {/* Post Image Cropper */}
      <ImageCropperModal
        isOpen={!!cropTarget}
        imageSrc={cropTarget?.src || ''}
        fileName={cropTarget?.fileName}
        title="Crop Post Photo"
        circular={false}
        defaultAspect={1}
        outputWidth={1080}
        onCancel={handleCropCancel}
        onCropComplete={handleCropComplete}
      />
    </>
  );
};
