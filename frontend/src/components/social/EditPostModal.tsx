'use client';

import React, { useState, useEffect } from 'react';
import { X, Sparkles, MapPin, Users, Lock } from 'lucide-react';
import { socialService, Post } from '../../services/socialService';

interface EditPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  post: Post | null;
  onPostUpdated: (updatedPost: Post) => void;
}

export const EditPostModal: React.FC<EditPostModalProps> = ({
  isOpen,
  onClose,
  post,
  onPostUpdated,
}) => {
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [visibility, setVisibility] = useState<'friends' | 'private'>('friends');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (post && isOpen) {
      setCaption(post.caption || '');
      setLocation(post.location || '');
      const resolved = post.visibility === 'private' || post.isPublic === false ? 'private' : 'friends';
      setVisibility(resolved);
      setError(null);
    }
  }, [post, isOpen]);

  if (!isOpen || !post) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      setError(null);

      const res = await socialService.updatePost(post._id, {
        caption: caption.trim(),
        location: location.trim(),
      });

      if (res.success && res.data?.post) {
        onPostUpdated(res.data.post);
        onClose();
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to update post');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl p-5 sm:p-6 shadow-2xl text-[#263746]">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#E3DDD0]">
          <div className="flex items-center space-x-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#DCE7DF]/55 text-[#174F4B] border border-[#E3DDD0]">
              <Sparkles className="h-4 w-4" />
            </div>
            <h2 className="text-base font-extrabold text-[#263746]">Edit Post</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-full hover:bg-[#DCE7DF]/55 text-[#48565C] hover:text-[#263746] flex items-center justify-center transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mt-3 p-3 bg-[#174F4B]/10 border border-[#174F4B]/40 rounded-xl text-xs text-[#174F4B]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#263746] mb-1">Caption</label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Edit your milestone caption..."
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] text-xs text-[#263746] focus:outline-none focus:ring-1 focus:ring-[#174F4B]"
              maxLength={2200}
            />
          </div>

          <div className="flex items-center space-x-2">
            <MapPin className="h-4 w-4 text-[#48565C] shrink-0" />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Add location"
              className="flex-1 px-3 py-2 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] text-xs text-[#263746]"
            />
          </div>

          {/* Friends-only informational note (no Public/Private selector) */}
          <div className="flex items-center gap-2 rounded-xl bg-[#F5F0E6] border border-[#E3DDD0] px-3 py-2 text-[11px] text-[#48565C]">
            <Users className="h-3.5 w-3.5 text-[#174F4B] shrink-0" />
            <span>Automatically visible to your accepted friends only.</span>
          </div>

          <div className="pt-2 flex items-center justify-end space-x-2 border-t border-[#E3DDD0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-[#48565C] hover:text-[#263746] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-[#174F4B] hover:bg-[#1F635D] text-white text-xs font-bold rounded-xl disabled:opacity-50 transition flex items-center space-x-1.5 cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
