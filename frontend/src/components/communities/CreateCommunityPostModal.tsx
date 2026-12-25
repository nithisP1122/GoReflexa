'use client';

import React, { useState, useRef } from 'react';
import { X, MessageSquare, Image, UploadCloud } from 'lucide-react';
import { communityService } from '../../services/communityService';

interface CreateCommunityPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  communityId: string;
  onPostCreated: () => void;
}

export const CreateCommunityPostModal: React.FC<CreateCommunityPostModalProps> = ({
  isOpen,
  onClose,
  communityId,
  onPostCreated,
}) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const f = e.target.files[0];
      setFile(f);
      setPreview(URL.createObjectURL(f));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    try {
      setIsSubmitting(true);
      setError(null);

      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('content', content.trim());
      if (file) formData.append('media', file);

      await communityService.createCommunityPost(communityId, formData);
      onPostCreated();
      handleClose();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to publish post');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setTitle('');
    setContent('');
    setFile(null);
    setPreview(null);
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-white dark:bg-[#FAF7F0] border border-[#E3DDD0] dark:border-[#E3DDD0] rounded-3xl p-6 shadow-2xl transition-colors">
        <div className="flex items-center justify-between pb-3 border-b border-[#E3DDD0] dark:border-[#E3DDD0]">
          <h3 className="text-base font-extrabold text-[#263746] dark:text-[#263746]">Start Community Discussion</h3>
          <button onClick={handleClose} className="p-1 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-[#FAF7F0]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-3 p-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-[#263746] dark:text-[#263746] mb-1">
              Topic / Question Title
            </label>
            <input
              type="text"
              placeholder="e.g. Best morning hydration tips or routine tweaks?"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F7] dark:border-[#E3DDD0] bg-white dark:bg-[#FAF7F0]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#263746] dark:text-[#263746] mb-1">
              Discussion Content
            </label>
            <textarea
              rows={4}
              placeholder="Share insights, ask questions, or encourage other group members..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE7F7] dark:border-[#E3DDD0] bg-white dark:bg-[#FAF7F0]"
              required
            />
          </div>

          {/* Media upload */}
          <div>
            {preview ? (
              <div className="relative h-32 rounded-xl overflow-hidden border">
                <img src={preview} alt="Upload preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    setPreview(null);
                  }}
                  className="absolute top-1 right-1 p-1 bg-black/60 text-white rounded-full"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-3 border-2 border-dashed border-[#DCE7F7] dark:border-[#E3DDD0] rounded-xl flex items-center justify-center space-x-2 text-xs text-[#48565C] hover:border-[#174F4B]"
              >
                <Image className="h-4 w-4" />
                <span>Attach photo to discussion</span>
              </button>
            )}
            <input ref={fileInputRef} type="file" accept="image/*,video/*" onChange={handleFileChange} className="hidden" />
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t border-[#E3DDD0] dark:border-[#E3DDD0]">
            <button type="button" onClick={handleClose} className="px-4 py-2 text-xs text-[#48565C]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !title.trim() || !content.trim()}
              className="px-5 py-2.5 bg-[#174F4B] dark:bg-[#174F4B] text-white dark:text-white text-xs font-bold rounded-xl shadow-xs"
            >
              {isSubmitting ? 'Publishing...' : 'Publish Discussion'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
