'use client';

import React, { useState, useRef } from 'react';
import { X, Clock, Lock, UploadCloud } from 'lucide-react';
import { storyService } from '../../services/storyService';

interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStoryCreated: () => void;
}

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  isOpen,
  onClose,
  onStoryCreated,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      // Max 25MB check
      if (selected.size > 25 * 1024 * 1024) {
        setError('Media file must be less than 25 MB');
        return;
      }
      setFile(selected);
      setPreviewUrl(URL.createObjectURL(selected));
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a photo or video for your story');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const formData = new FormData();
      formData.append('media', file);
      formData.append('caption', caption.trim());
      formData.append('privacy', 'friends');

      await storyService.createStory(formData);

      // Trigger update event
      window.dispatchEvent(new Event('goreflexa_story_created'));

      onStoryCreated();
      handleClose();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to create story');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setPreviewUrl(null);
    setCaption('');
    setError(null);
    onClose();
  };

  const isVideo = file?.type.startsWith('video/');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-white dark:bg-[#FAF7F0] border border-[#E3DDD0] dark:border-[#E3DDD0] rounded-3xl p-6 shadow-2xl transition-colors">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#E3DDD0] dark:border-[#E3DDD0]">
          <div className="flex items-center space-x-2">
            <div className="h-8 w-8 rounded-full bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#174F4B] dark:text-[#174F4B] flex items-center justify-center font-bold">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#263746] dark:text-[#263746]">Create 24h Story</h2>
              <p className="text-[11px] text-[#48565C] dark:text-[#48565C]">Expires automatically after 24 hours</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="h-8 w-8 rounded-full hover:bg-gray-100 dark:hover:bg-[#FAF7F0] text-gray-500 flex items-center justify-center transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mt-3 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Media Upload Area */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="relative border-2 border-dashed border-[#DCE7F7] dark:border-[#E3DDD0] hover:border-[#174F4B] dark:hover:border-[#174F4B] rounded-2xl p-4 text-center cursor-pointer transition min-h-[220px] flex flex-col items-center justify-center bg-[#FAF7F0] dark:bg-[#FAF7F0]/50 overflow-hidden"
          >
            {previewUrl ? (
              isVideo ? (
                <video src={previewUrl} className="max-h-60 rounded-xl object-contain" autoPlay muted loop />
              ) : (
                <img src={previewUrl} alt="Preview" className="max-h-60 rounded-xl object-contain" />
              )
            ) : (
              <div className="flex flex-col items-center space-y-2 text-[#48565C] dark:text-[#48565C]">
                <div className="h-12 w-12 rounded-full bg-[#FAF7F0] dark:bg-[#FAF7F0] flex items-center justify-center text-[#174F4B] dark:text-[#174F4B]">
                  <UploadCloud className="h-6 w-6" />
                </div>
                <p className="text-xs font-bold text-[#263746] dark:text-[#263746]">Tap to upload photo or video</p>
                <p className="text-[10px]">JPG, PNG, MP4, WebM (up to 25MB)</p>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {/* Caption Input */}
          <div>
            <label className="block text-xs font-bold text-[#263746] dark:text-[#263746] mb-1">
              Add Caption (optional)
            </label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="What's happening right now?"
              maxLength={200}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7F7] dark:border-[#E3DDD0] bg-white dark:bg-[#FAF7F0] text-xs text-[#263746] dark:text-[#263746] focus:outline-hidden focus:ring-2 focus:ring-[#174F4B]"
            />
          </div>

          {/* Audience Notice (Strictly Friends Only — Public removed) */}
          <div className="flex items-center space-x-2 pt-1 text-xs text-[#48565C]">
            <Lock className="h-3.5 w-3.5 text-[#174F4B]" />
            <span>Visible to your accepted friends only (expires in 24 hours).</span>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-bold text-[#48565C] hover:text-[#263746] dark:text-[#48565C] transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !file}
              className="px-5 py-2.5 bg-[#174F4B] dark:bg-[#174F4B] text-white dark:text-white text-xs font-bold rounded-xl shadow-xs hover:opacity-95 disabled:opacity-50 transition flex items-center space-x-1.5"
            >
              {isSubmitting ? (
                <>
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white dark:border-[#FAF7F0] border-t-transparent" />
                  <span>Sharing Story...</span>
                </>
              ) : (
                <span>Share to Story</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
